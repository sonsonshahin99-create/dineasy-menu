# DineEasy v2 final verification

- Audit date: 4 December 2026
- Public website: [dineeasy-v2.onrender.com](https://dineeasy-v2.onrender.com/)
- Privacy policy: [dineeasy-v2.onrender.com/privacy.html](https://dineeasy-v2.onrender.com/privacy.html)
- Production image: `docker.io/khaledgebril/dineeasy-v2:1.0.3`
- Image digest: `sha256:9e237d09b2a0d9aae559cd23d875f3b4de04ed41221d3137102e7701048bd6a7`

## Test results

| Suite | Passed | Failed | Result |
| --- | ---: | ---: | --- |
| Vitest | 109 | 0 | All five test files passed with V8 coverage |
| Playwright | 39 | 0 | Installed Chrome, 13 tests each on desktop, tablet and mobile |

The suites exercised menu filtering, dietary labels, navigation, customization, cart and price calculation, order and receipt handling, reservation validation and cancellation, enquiry drafts, feedback, and recovery from failed requests. Local browser tests used in-memory SQLite and mocked email. Production email was checked separately through the deployed Gmail API integration.

A clean extraction of the credential-free source backup installed from the lock file and passed all 109 unit tests again on Linux with Node.js 24.23.0, the deployed runtime version.

## Application JavaScript coverage

Counts are covered items over modeled items. A dash means the V8 report produced no items for that metric in the file.

| File | Statements | Branches | Functions | Lines |
| --- | ---: | ---: | ---: | ---: |
| `customization.js` | 111/111 | 97/97 | 21/21 | 80/80 |
| `mail.mjs` | 38/38 | 21/21 | 10/10 | 32/32 |
| `menu.js` | 18/18 | 16/16 | — | 13/13 |
| `postgres.mjs` | 28/28 | — | 8/8 | 24/24 |
| `script.js` | 753/753 | 338/338 | 88/88 | 633/633 |
| `server.mjs` | 228/228 | 149/149 | 34/34 | 200/200 |
| **Total** | **100% (1,176/1,176)** | **100% (621/621)** | **100% (161/161)** | **100% (982/982)** |

The existing per-file thresholds and coverage scope remained in effect. The measured files are the runtime JavaScript. Playwright and the production checks separately exercised HTML, CSS and assets.

## Fixes and cleanup

- Booking dates, time comparisons and the booking window now use the Budapest clock in the browser, matching the API. A regression test covers the date rollover when Budapest has entered the next day and UTC has not.
- The reservation API accepts integer seating values and decimal form values. It rejects booleans, arrays and hexadecimal strings that previously passed numeric coercion.
- The Playwright configuration accepts an installed Chrome executable and a separate test port. Its local test server explicitly uses SQLite and mock email even when production variables are available in the shell.
- The README now describes the live Docker deployment, privacy links, QR verification and Chrome fallback. A generated debug log was removed.

## Security and dependencies

- npm reported zero known advisories in the production and full locked dependency trees. The vendored Bootstrap version was checked separately against the project's published advisories.
- The initial image scan found high-severity advisories in inherited packages. The release image uses a separate non-root Node 24 runtime with Debian security updates, including the system OpenSSL 3.5.10 package. The build-stage package manager stays out of the runtime. Docker Scout reported zero high or critical findings for the packages it indexed.
- No matching credential values or credential patterns were detected in the source, assets, configuration or test files scanned. Real environment files are ignored by Git. The Docker context uses an allowlist, and inspection of the production image found no credential files, credential environment variables, private database files or logs.
- Production returned HTTP 404 for credential files, Git metadata, the local SQLite path, server source, logs and an encoded path attempt. The audit reviewed parameterized database statements, text rendering and email-template escaping. A mismatched cancellation token left the live reservation intact.

## Database and production checks

- Confirmed the live Neon schema has five expected tables and primary keys, three order foreign keys, case-insensitive reservation uniqueness and the reservation date, table and time index.
- Two simultaneous overlapping reservations produced one acceptance and one conflict. A case-insensitive duplicate was rejected. Two simultaneous order retries returned the same reference, and the server calculated the price from the menu.
- The reservation and order remained available after the Docker redeploy. Direct Neon queries confirmed both records. Cancellation removed the reservation and reopened the slot. Cleanup removed the synthetic order and used only audit identifiers. No existing records were deleted.
- The SQLite importer copied synthetic records to an isolated local PostgreSQL instance and refused a repeat import. The initial records remained intact.
- The existing Render service is Free in Frankfurt, serves the original hostname and reports healthy at `/api/status`. Deploy `dep-dc9etcou01pc7382iea0` verified persistence across instance replacement. Final deploy `dep-dc9f5rl9fdbs7383rdmg` reached Live and passed fresh homepage, privacy policy, health, availability, booking, checkout, cancellation, Neon and Gmail checks. No paid resources were created and no GitHub changes were made.
- Desktop, tablet and mobile live Chrome checks each decoded 52 images, found no broken page anchors or horizontal overflow, followed the privacy link and recorded no browser errors. The external OpenStreetMap link returned HTTP 200.
- After 16 minutes without audit requests, the existing service returned healthy in 0.45 seconds. The immediate repeat took 0.06 seconds. This confirmed post-idle availability. A natural spin-down and cold wake were not observed in that window. The redeploy separately verified startup on a replacement instance. [Render Free idle behavior](https://render.com/docs/free#spinning-down-on-idle)

## Gmail and QR verification

- Gmail accepted the live reservation confirmation and feedback test messages. Mailbox receipt requires a check in the DineEasy Gmail account.
- The live homepage links to the privacy policy, which documents reservations, orders, browser storage, hosting and the send-only Gmail permission.
- Google OAuth stays in Testing mode for the university presentation. The existing token expires seven days after issuance. If it expires, reservation and order storage remain available, while confirmation and feedback email require a fresh authorized token. [Google refresh token expiration](https://developers.google.com/identity/protocols/oauth2#expiration)
- The existing 2048 × 2048 PNG and scalable SVG each decoded to the original public URL. The PNG was opened for a physical phone scan. Physical scan confirmation is pending.

## Reproduce the reports

Run `npm run test:all` after installing Chromium or setting `DINEEASY_CHROMIUM_PATH` as described in the [README](README.md). Vitest writes the HTML and raw V8 reports under `coverage/`. Playwright writes its HTML report under `playwright-report/` and the run status under `test-results/`.

The verified QR files are available as [PNG](qr/dineeasy-qr.png) and [SVG](qr/dineeasy-qr.svg).
