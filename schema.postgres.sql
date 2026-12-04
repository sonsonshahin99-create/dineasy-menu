CREATE TABLE IF NOT EXISTS reservations (
    id TEXT PRIMARY KEY, cancel_token TEXT NOT NULL, name TEXT NOT NULL,
    email TEXT NOT NULL, phone TEXT NOT NULL, notes TEXT NOT NULL,
    date TEXT NOT NULL, time TEXT NOT NULL, start_minute INTEGER NOT NULL,
    guests INTEGER NOT NULL, table_number INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS reservations_by_email_slot ON reservations (LOWER(email), date, time);
CREATE INDEX IF NOT EXISTS reservations_by_date ON reservations (date, table_number, start_minute);

CREATE TABLE IF NOT EXISTS orders (
    reference TEXT PRIMARY KEY, created_at TEXT NOT NULL, name TEXT NOT NULL,
    type TEXT NOT NULL, notes TEXT NOT NULL, total_cents INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS order_items (
    order_reference TEXT NOT NULL REFERENCES orders(reference),
    dish TEXT NOT NULL, quantity INTEGER NOT NULL, unit_cents INTEGER NOT NULL,
    rowid BIGINT GENERATED ALWAYS AS IDENTITY,
    PRIMARY KEY (order_reference, dish)
);
CREATE TABLE IF NOT EXISTS order_requests (
    request_id TEXT PRIMARY KEY,
    reference TEXT NOT NULL REFERENCES orders(reference)
);
CREATE TABLE IF NOT EXISTS customized_order_lines (
    order_reference TEXT PRIMARY KEY REFERENCES orders(reference),
    lines TEXT NOT NULL
);
