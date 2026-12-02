# Team handoff — 2 December 2026

The supplied local application is the starting baseline. Commit authors should reflect the person actually importing, reviewing or changing the code; current task ownership does not establish historical authorship.

## Yassin Shahin — database, QR code and presentation

1. Review `schema.sql` and the database paths in `server.mjs`; verify foreign keys, duplicate booking prevention and saved records using a temporary database. Add a database review or meaningful test/fix with the actual results.
2. Add the QR artifact he created, verify the target URL, and document whether local network access is required. Do not include an image that embeds credentials or personal data.
3. Add the actual presentation (or an approved export) and a short database explanation. Do not include private customer records or screenshots with secrets.

## Adham Jamal — backend review

1. Review `server.mjs`, `mail.mjs`, `menu.js`, `customization.js` and the related server tests. Check server-side prices, validation, duplicate handling, and safe email error handling.
2. Run the relevant tests and commit genuine fixes/tests or a review document with actual results and outstanding issues. Verify live email only using private local credentials and addresses authorized for testing.
3. Confirm `npm ci` / `npm start` and review CI configuration. Record the results; do not claim new coverage without measuring it.

## Final review

Use distinct branches from the integrated baseline, submit pull requests and review each other's changes. Link the relevant Jira tickets. No invented past meeting dates, commits or authors. Keep `.env`, databases and generated reports out of Git.
