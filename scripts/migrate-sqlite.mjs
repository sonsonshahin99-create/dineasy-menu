import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { connectPostgres } from '../postgres.mjs';

if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL before importing.');
const source = new DatabaseSync(process.argv[2] || 'data/dineeasy.sqlite', {readOnly: true});
const tables = ['reservations', 'orders', 'order_items', 'order_requests', 'customized_order_lines'];
const schema = await readFile(new URL('../schema.postgres.sql', import.meta.url), 'utf8');
const target = await connectPostgres(process.env.DATABASE_URL, schema);
try {
    source.exec('BEGIN');
    const counts = await target.transaction(async database => {
        const totals = {};
        for (const table of tables) {
            if ((await database.query('SELECT 1 FROM ' + table + ' LIMIT 1')).length) {
                throw new Error('The target database already contains DineEasy records.');
            }
            const rows = source.prepare('SELECT * FROM ' + table + ' ORDER BY rowid');
            const columns = rows.columns().map(column => column.name);
            const placeholders = columns.map(() => '?').join(', ');
            const statement = 'INSERT INTO ' + table + ' (' + columns.join(', ') + ') VALUES (' + placeholders + ')';
            totals[table] = 0;
            for (const row of rows.iterate()) {
                await database.query(statement, ...columns.map(column => row[column]));
                totals[table]++;
            }
        }
        return totals;
    });
    console.log('Imported records:', counts);
} finally {
    source.close();
    await target.close();
}
