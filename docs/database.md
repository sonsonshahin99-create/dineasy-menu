# SQLite and Neon PostgreSQL

The [backend](backend.md) stores reservations and orders in SQLite locally or Neon PostgreSQL on Render. Both databases use the same core tables.

## Storage and initialization

- **SQLite.** With no `DATABASE_URL`, the server opens `data/dineeasy.sqlite` using `DatabaseSync` from `node:sqlite`. Set `DINEEASY_DB_PATH` to use another file. Startup runs [the SQLite schema](../schema.sql).
- **Neon PostgreSQL.** Set `DATABASE_URL` to the PostgreSQL connection string. The server requires it when `RENDER=true`. Startup uses the `pg` connection pool and runs [the PostgreSQL schema](../schema.postgres.sql).

Both schema files use `IF NOT EXISTS` to create missing tables and indexes. Changes to existing definitions require a separate migration.

## Tables and columns

### reservations

| Column | Type | Constraint / purpose |
| --- | --- | --- |
| id | TEXT | Primary key; reservation identifier |
| cancel_token | TEXT | NOT NULL; cancellation token |
| name | TEXT | NOT NULL; customer name |
| email | TEXT | NOT NULL, with SQLite's `NOCASE` collation |
| phone | TEXT | NOT NULL; contact number |
| notes | TEXT | NOT NULL; reservation notes |
| date | TEXT | NOT NULL; booking date |
| time | TEXT | NOT NULL; booking time |
| start_minute | INTEGER | NOT NULL; numeric booking start |
| guests | INTEGER | NOT NULL; party size |
| table_number | INTEGER | NOT NULL; assigned table |

SQLite uses `UNIQUE(email, date, time)` with the email column's `NOCASE` collation. PostgreSQL uses a unique index on `(LOWER(email), date, time)`. Both define `reservations_by_date` on `(date, table_number, start_minute)` for availability and overlap checks. Reservations are independent of orders.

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

The composite primary key `(order_reference, dish)` allows one row per dish per order in this table. PostgreSQL adds a generated `BIGINT` identity column named `rowid` to match the ordering supplied by SQLite's implicit `rowid` when reading receipts. Prices are stored as integer cents.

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

When an order contains a customized line, the server stores the full receipt line list as JSON text in this table. It also writes uncustomized lines to `order_items`. Receipt lookup uses the JSON list when present and falls back to `order_items`.

## Relationships

- `orders.reference` -> `order_items.order_reference`: one to many.
- `orders.reference` -> `order_requests.reference`: one to many.
- `orders.reference` -> `customized_order_lines.order_reference`: one to zero or one for non-null references.
- `reservations` is independent of these order tables.

## Review findings and limits

- PostgreSQL enforces foreign keys, and Node.js 24 enables them by default for the SQLite connection. Foreign keys use the default behavior without cascading updates or deletes. PostgreSQL primary keys imply `NOT NULL`. In these SQLite tables, text primary keys can store `NULL` unless the column explicitly disallows it.
- The server validates booking dates, table capacity, order quantities, and order types. It calculates prices and totals before writing an order. The schemas define no `CHECK` constraints for these rules.
- Reservation conflict checks and inserts run in one transaction. Order writes and their request ID mappings also run in one transaction. SQLite queues writes and starts each transaction with `BEGIN IMMEDIATE`. PostgreSQL acquires a transaction-scoped advisory lock to serialize these operations across server instances.

## Importing SQLite records into PostgreSQL

The [import script](../scripts/migrate-sqlite.mjs) reads the SQLite file in read-only mode. Set `DATABASE_URL` to the target, then run `node scripts/migrate-sqlite.mjs` from the repository root. Pass a SQLite filename as the first argument to override `data/dineeasy.sqlite`. The script initializes the target schema and copies all five tables in one transaction. If any target table already contains DineEasy records, the copy rolls back.
