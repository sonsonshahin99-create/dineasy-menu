# DineEasy backend

The Node.js 24+ server uses `server.mjs` to serve the site and its same-origin JSON API. Run `npm ci` and `npm start` from the repository root. The start script loads `.env` if present and defaults to `http://127.0.0.1:3000`. Set `HOST` or `PORT` to override the listener.

The server initializes SQLite at `data/dineeasy.sqlite` by default. Set `DINEEASY_DB_PATH` to override the SQLite path or `DATABASE_URL` to use PostgreSQL. Render requires `DATABASE_URL`. See the [database documentation](database.md) for storage details.

## API endpoints

| Method and path | Request | Success |
| --- | --- | --- |
| `GET /api/status` | None | `200` with `{"dineeasy":true}` |
| `GET /api/availability?date=YYYY-MM-DD` | A valid calendar date | `200` with `{"reservations":[...]}`. Each entry contains `date`, `time`, and the numeric `table`. |
| `POST /api/reservations` | Booking details | `201` with `id`, cancellation `token`, and boolean `emailSent` |
| `DELETE /api/reservations` | JSON object with string `id` and `token` | `200` with `{}`, including when the pair matches no reservation |
| `POST /api/orders` | Order details and items | `201` with the order receipt, including for a valid retry |
| `POST /api/feedback` | Feedback details | `200` with `{}` after the mail transport accepts the message |

POST and DELETE requests require an `application/json` content type and a JSON object of at most 32,768 bytes. API responses use `Cache-Control: no-store`. Errors have the form `{"error":"message"}`.

| Status | Meaning |
| --- | --- |
| `400` | Invalid content type, JSON body, query parameter, or field |
| `404` | Unknown API method and path combination |
| `409` | Duplicate reservation, overlapping booking, or duplicate feedback |
| `413` | Body exceeds the size limit |
| `429` | Submission rate limit exceeded |
| `500` | Unexpected server error |
| `503` | Feedback email could not be sent |

## Reservations

- Send `name`, `email`, `date`, `time`, `guests`, `table`, and `consent: true`. The server trims and truncates name and email to 80 and 120 characters, then checks that the name is present and the email has a valid format. Optional `phone` and `notes` are trimmed and truncated to 30 and 500 characters.
- Bookings use Europe/Budapest time. Choose a real `YYYY-MM-DD` date from today through 90 days ahead, inclusive. Seatings start every 30 minutes from `12:00` through `21:00`. Same-day seatings must be later than the current local minute. The availability endpoint accepts any valid calendar date and returns booked slots without guest details.
- Tables 1 through 6 seat 2, 2, 4, 4, 6, and 8 guests respectively. Parties of 1–2, 3–4, 5–6, and 7–8 must use the corresponding capacity. Both `guests` and `table` accept integers or single-digit strings.
- The server checks conflicts and inserts the booking in one transaction. A case-insensitive email match at the same date and time is a duplicate. On the same date and table, start times less than 60 minutes apart overlap.
- Save the returned `id` and `token` for cancellation. The delete operation removes only the reservation matching both values.

## Orders

- Send a nonblank `name`, a `type` of `Dine in` or `Takeaway`, and a nonempty `items` array with at most as many lines as there are menu dishes. Name and optional `notes` are trimmed and truncated to 80 and 300 characters.
- Each item needs an exact menu `name` and an integer `quantity` from 1 through 99. An optional `selection` object accepts dish-specific `choices` keyed by option label, with omitted choices filled from the dish defaults. It also accepts `extras` and `remove` arrays and `instructions` of up to 200 characters. The legacy format uses `portion` in place of `choices`, with `Large` available for appetizers, main courses, and pizza.
- The server rejects unknown or incompatible customization choices, duplicate extras or removals, and repeated lines with the same dish and normalized selection. Different selections for the same dish can appear on separate lines. Prices come from [the menu](../menu.js) and [the customization rules](../customization.js).
- The receipt contains `reference`, UTC `createdAt`, `name`, `type`, `notes`, `lines`, and `totalCents`. Each line contains `name`, `quantity`, `unitCents`, and `lineCents`, with `selection` when applicable. Amounts are integer euro cents. The server multiplies each unit price by its quantity and sums the line totals.
- To retry without creating another order, reuse the optional `requestId` of 12–64 ASCII letters, digits, or hyphens. The server validates the retry body, then returns the original saved receipt when the ID already exists. Order data and the ID mapping are saved in one transaction.

## Email and feedback

The mailer uses the Gmail API when `GMAIL_USER`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, and `GMAIL_REFRESH_TOKEN` are all set. Otherwise, `GMAIL_USER` and `GMAIL_APP_PASSWORD` enable Gmail SMTP over TLS on port 465. With neither configuration complete, mail sends report failure.

Reservation email goes to the guest with the restaurant inbox as the reply-to address. It includes the booking reference, seating details, and cancellation instructions. The booking is committed before the mail attempt, so a failed send still returns `201` with `emailSent: false`. Order and cancellation endpoints send no email.

Feedback requires a nonblank `name` and `message`, with limits of 80 and 1,500 characters, and a valid `email` of at most 120 characters. Optional `rating` accepts an empty string or a string from `"1"` through `"5"`. The `website` field must be omitted or empty. Feedback is emailed as plain text to the restaurant inbox with the submitter's email as reply-to.

Identical feedback is blocked while sending and for ten minutes after a successful send. Duplicate checks use trimmed content and a case-insensitive email address. A failed send clears that entry so the feedback can be retried. Feedback goes through the mailer without a database write.

Rate limits are held in memory per client IP and route for one-minute windows. Feedback allows six attempts, counted before body validation. Reservations allow 20 requests that pass field and conflict checks. The feedback duplicate cache is also held in memory.
