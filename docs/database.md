# SQLite database structure

This document describes the existing `schema.sql` and database initialization in `server.mjs`. It documents the current implementation; it does not change the schema.

## Storage and initialization

The server uses `DatabaseSync` from `node:sqlite`. `DINEEASY_DB_PATH` can override the database path; otherwise the filename is `dineeasy.sqlite` under the configured data directory. At startup, the server executes `schema.sql`. Tables and the index use `IF NOT EXISTS`; this creates missing objects but does not migrate existing table definitions.

## Tables and columns

### reservations

| Column | Type | Constraint / purpose |
| --- | --- | --- |
| id | TEXT | Primary key; reservation identifier |
| cancel_token | TEXT | NOT NULL; cancellation token |
| name | TEXT | NOT NULL; customer name |
| email | TEXT | NOT NULL, COLLATE NOCASE; email |
| phone | TEXT | NOT NULL; contact number |
| notes | TEXT | NOT NULL; reservation notes |
| date | TEXT | NOT NULL; booking date |
| time | TEXT | NOT NULL; booking time |
| start_minute | INTEGER | NOT NULL; numeric booking start |
| guests | INTEGER | NOT NULL; party size |
| table_number | INTEGER | NOT NULL; assigned table |

`UNIQUE(email, date, time)` prevents duplicate email/date/time combinations. Email comparisons use SQLite NOCASE collation. The `reservations_by_date` index covers `(date, table_number, start_minute)` for date and table availability queries. Reservations have no declared foreign-key relationship to orders.

### orders

| Column | Type | Constraint / purpose |
| --- | --- | --- |
| reference | TEXT | Primary key; order identifier |
| created_at | TEXT | NOT NULL; creation timestamp |
| name | TEXT | NOT NULL; customer name |
| type | TEXT | NOT NULL; order type |
| notes | TEXT | NOT NULL; order notes |
| total_cents | INTEGER | NOT NULL; order total in cents |

### order_items

| Column | Type | Constraint / purpose |
| --- | --- | --- |
| order_reference | TEXT | NOT NULL; references orders(reference) |
| dish | TEXT | NOT NULL; dish identifier/name |
| quantity | INTEGER | NOT NULL; quantity ordered |
| unit_cents | INTEGER | NOT NULL; unit price in cents |

The composite primary key `(order_reference, dish)` allows one row per dish per order. An order can have many item rows. Prices use integer cents rather than floating-point amounts.

### order_requests

| Column | Type | Constraint / purpose |
| --- | --- | --- |
| request_id | TEXT | Primary key; request identifier |
| reference | TEXT | NOT NULL; references orders(reference) |

Maps request identifiers to orders. The schema permits several request IDs to reference the same order because `reference` is not unique.

### customized_order_lines

| Column | Type | Constraint / purpose |
| --- | --- | --- |
| order_reference | TEXT | Primary key; references orders(reference) |
| lines | TEXT | NOT NULL; serialized customization lines |

An order can have at most one customization row for a given non-null reference. The database stores `lines` as text and does not validate its internal format.

## Relationships

- `orders.reference` -> `order_items.order_reference`: one to many.
- `orders.reference` -> `order_requests.reference`: one to many.
- `orders.reference` -> `customized_order_lines.order_reference`: one to zero or one for non-null references.
- `reservations` is independent of these order tables.

## Review findings and limits

- Foreign keys are declared in the schema. Node.js 24 enables foreign-key enforcement by default on `DatabaseSync` connections. Query `PRAGMA foreign_keys` to confirm the setting for other SQLite clients.
- No cascading delete/update actions are declared. With foreign-key enforcement enabled, dependent rows can prevent deletion of a referenced order.
- There are no CHECK constraints for positive quantities, nonnegative prices, guest limits, allowed order types, or date/time formats. These rules must be enforced by application validation or a future schema migration.
- `NOT NULL` does not prevent empty strings.
- TEXT primary keys in ordinary SQLite tables are not an explicit NOT NULL declaration. A future migration can add explicit NOT NULL constraints if required.
- The schema does not enforce that `total_cents` equals the sum of item totals.
- This is a static documentation review. No additional tests or coverage runs were performed.

## Hosted database

The Render deployment uses Neon PostgreSQL via [the PostgreSQL schema](../schema.postgres.sql) when the `DATABASE_URL` environment variable is set. See the [final verification report](../FINAL_VERIFICATION.md) for the live database and concurrency checks.
