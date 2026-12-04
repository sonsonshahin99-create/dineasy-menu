import { Pool } from 'pg';

export async function connectPostgres(connectionString, schema) {
    const pool = new Pool({connectionString, max: 5, connectionTimeoutMillis: 10_000});
    pool.on('error', () => console.error('DineEasy lost an idle PostgreSQL connection.'));

    function access(client) {
        return {
            async query(sql, ...parameters) {
                let position = 0;
                const statement = sql.replaceAll('?', () => '$' + ++position);
                return (await client.query(statement, parameters)).rows;
            }
        };
    }

    async function transaction(work) {
        const client = await pool.connect();
        let discard = false;
        try {
            await client.query('BEGIN');
            // Serialize availability checks and idempotent writes across deploy instances.
            await client.query('SELECT pg_advisory_xact_lock(832416002)');
            const result = await work(access(client));
            await client.query('COMMIT');
            return result;
        } catch (error) {
            try {
                await client.query('ROLLBACK');
            } catch {
                discard = true;
            }
            throw error;
        } finally {
            client.release(discard);
        }
    }

    try {
        await transaction(database => database.query(schema));
    } catch (error) {
        await pool.end();
        throw error;
    }
    return {...access(pool), transaction, close: () => pool.end()};
}
