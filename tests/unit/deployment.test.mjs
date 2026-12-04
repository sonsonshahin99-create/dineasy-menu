/** @vitest-environment node */
import { once } from 'node:events';
import { afterEach, expect, test, vi } from 'vitest';
import { createMailer } from '../../mail.mjs';
import { connectPostgres } from '../../postgres.mjs';

const pg = vi.hoisted(() => {
    const client = {query: vi.fn(), release: vi.fn()};
    const pool = {connect: vi.fn(async () => client), query: vi.fn(), on: vi.fn(), end: vi.fn()};
    return {client, pool};
});
vi.mock('pg', () => ({Pool: vi.fn(function () { return pg.pool; })}));

afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

test('Gmail API receives encoded mail with the existing sender and Reply-To', async () => {
    const send = createMailer({
        GMAIL_USER: 'sender@example.org', GMAIL_CLIENT_ID: 'test-client',
        GMAIL_CLIENT_SECRET: 'test-secret', GMAIL_REFRESH_TOKEN: 'test-refresh'
    });
    const fetch = vi.fn()
        .mockResolvedValueOnce(Response.json({access_token: 'test-access'}))
        .mockResolvedValueOnce(Response.json({id: 'accepted'}))
        .mockResolvedValueOnce(new Response(null, {status: 401}))
        .mockResolvedValueOnce(Response.json({access_token: 'test-access'}))
        .mockResolvedValueOnce(new Response(null, {status: 403}));
    vi.stubGlobal('fetch', fetch);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const message = {to: 'guest@example.org', replyTo: 'reply@example.org', subject: 'Test', text: 'Confirmed'};
    expect(await send(message)).toBe(true);
    expect(fetch.mock.calls[0][1].body.get('grant_type')).toBe('refresh_token');
    expect(fetch.mock.calls[1][1].headers.Authorization).toBe('Bearer test-access');
    const {raw} = JSON.parse(fetch.mock.calls[1][1].body);
    expect(Buffer.from(raw, 'base64url').toString()).toContain('Reply-To: reply@example.org');
    expect(await send(message)).toBe(false);
    expect(await send(message)).toBe(false);
});

test('PostgreSQL transactions commit, roll back and discard a failed connection', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    pg.client.query.mockResolvedValue({rows: []});
    pg.pool.query.mockResolvedValue({rows: [{answer: 42}]});
    const database = await connectPostgres('postgresql://localhost/test', 'SELECT 1');
    expect(await database.query('SELECT ? AS answer', 42)).toEqual([{answer: 42}]);
    expect(pg.pool.query).toHaveBeenCalledWith('SELECT $1 AS answer', [42]);
    pg.pool.on.mock.lastCall[1]();
    expect(log).toHaveBeenCalled();

    await expect(database.transaction(() => { throw new Error('conflict'); })).rejects.toThrow('conflict');
    expect(pg.client.query).toHaveBeenCalledWith('ROLLBACK');
    expect(pg.client.release).toHaveBeenLastCalledWith(false);
    pg.client.query.mockRejectedValue(new Error('disconnected'));
    await expect(database.transaction(() => {})).rejects.toThrow('disconnected');
    expect(pg.client.release).toHaveBeenLastCalledWith(true);
    await database.close();
    await expect(connectPostgres('postgresql://localhost/test', 'SELECT 1')).rejects.toThrow('disconnected');
    expect(pg.pool.end).toHaveBeenCalled();
});

test('Render requires a database and uses the proxy address when limiting email', async () => {
    vi.resetModules();
    vi.stubEnv('RENDER', 'true');
    vi.stubEnv('DATABASE_URL', '');
    await expect(import('../../server.mjs')).rejects.toThrow('Set DATABASE_URL');

    vi.resetModules();
    vi.stubEnv('PORT', '0');
    vi.stubEnv('HOST', '0.0.0.0');
    vi.stubEnv('DATABASE_URL', 'postgresql://localhost/test');
    pg.client.query.mockResolvedValue({rows: []});
    const {server} = await import('../../server.mjs');
    if (!server.listening) await once(server, 'listening');
    try {
        expect(server.address().address).toBe('0.0.0.0');
        const url = 'http://127.0.0.1:' + server.address().port + '/api/feedback';
        const post = headers => fetch(url, {
            method: 'POST', headers: {'Content-Type': 'application/json', ...headers}, body: '{}'
        });
        for (let count = 0; count < 6; count++) {
            expect((await post({'X-Forwarded-For': '192.0.2.1, 198.51.100.1'})).status).toBe(400);
        }
        expect((await post({'X-Forwarded-For': '192.0.2.2, 198.51.100.1'})).status).toBe(429);
        expect((await post({'X-Forwarded-For': '198.51.100.2'})).status).toBe(400);
        expect((await post({})).status).toBe(400);
    } finally {
        await new Promise(resolve => server.close(resolve));
    }
});
