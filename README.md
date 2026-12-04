# DineEasy v2

DineEasy v2 is a university software development project built around a fictional Italian–Mediterranean restaurant. [Open the live website](https://dineeasy-v2.onrender.com/).

[![Scan to open DineEasy](qr/dineeasy-qr.png)](https://dineeasy-v2.onrender.com/)

[PNG QR code](qr/dineeasy-qr.png) · [SVG QR code](qr/dineeasy-qr.svg)

## Features

- Browse and search dishes by category and dietary label, with photos and dish-specific options.
- Customize dishes, manage the cart, and complete dine-in or takeaway checkout with an itemized receipt.
- Book or cancel a table, see shared availability, and receive a confirmation email when delivery is available.
- Save enquiry drafts on the device or send feedback to the team. The site supports desktop, tablet and mobile layouts.

## Technologies

The frontend uses HTML, CSS, Bootstrap and JavaScript. The backend runs on Node.js and uses SQLite locally, Neon PostgreSQL on Render, and the Gmail API for hosted email. The live site is deployed from Docker on Render Free in Frankfurt. See the [database documentation](docs/database.md) and [privacy policy](https://dineeasy-v2.onrender.com/privacy.html).

## Run locally

Install Node.js 24 or newer, then run these commands from the repository root.

```sh
npm ci
npm start
```

Open [localhost:3000](http://127.0.0.1:3000). The server creates a local SQLite database on first run. You can browse, order and book locally without Gmail credentials. Sending email requires private configuration. The hosted demo uses a Google OAuth Testing refresh token, which expires seven days after issuance.

## Test and verify

```sh
npm test
npx playwright install chromium
npm run test:all
```

If Chromium cannot be downloaded, set `DINEEASY_CHROMIUM_PATH` to the path of an installed Chrome executable. Set `DINEEASY_TEST_PORT` to a free port if port 3100 is in use. The full command generates V8 and Playwright HTML reports locally.

The final audit recorded **148 passing tests**, including 109 Vitest and 39 Playwright tests, with **100% V8 coverage** of statements, branches, functions and lines in application JavaScript. See the [final verification report](FINAL_VERIFICATION.md) for the per-file breakdown and live checks.

## Team responsibilities

| Team member | Responsibility |
| --- | --- |
| Khaled Gebril | Frontend |
| Adham Jamal | Backend |
| Yassin Shahin | Database and QR code |

[Photo credits](assets/menu/PHOTO-CREDITS.md)
