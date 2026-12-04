/** @vitest-environment node */
import { once } from 'node:events';
import { readFile, writeFile, unlink } from 'node:fs/promises';
import { beforeAll, afterAll, expect, test, vi } from 'vitest';
import nodemailer from 'nodemailer';

const sendMail = vi.hoisted(() => vi.fn(async () => ({accepted: ['mock-recipient']})));
vi.mock('nodemailer', () => ({default: {createTransport: vi.fn(() => ({sendMail}))}}));

let server;
let serverSettings;
let base;
const date = '2027-01-03';
const reservation = { date, time: '19:00', name: 'Alex', email: 'alex@example.org', guests: 2, table: 1, consent: true };
const order = { name: 'Alex', type: 'Takeaway', items: [{name: 'Tomato Bruschetta', quantity: 2}] };

test('validates dish-specific choices and prices the new catalog on the server', async () => {
    const item = {name:'Margherita', quantity:2, unitCents:1, selection:{
        choices:{Size:'Small', Crust:'Thick'}, extras:['Olives','Mushrooms'], remove:['Basil'], instructions:'Crisp base'
    }};
    const input = {...order, requestId:'dish-catalog-order-1234', items:[item]};
    const result = await request('/api/orders', 'POST', input);
    expect(result.status).toBe(201);
    const receipt = await result.json();
    expect(receipt.lines[0]).toMatchObject({selection:{choices:{Size:'Small', Crust:'Thick'}, extras:['Mushrooms','Olives'], remove:['Basil']}});
    const base = (await request('/api/orders', 'POST', {...order, items:[{name:item.name, quantity:1}]}).then(r => r.json())).totalCents;
    expect(receipt.totalCents).toBe(2 * (base + 100));
    expect(await request('/api/orders', 'POST', input).then(r => r.json())).toEqual(receipt);
    await expectError(await request('/api/orders', 'POST', {...order, items:[{...item, name:'Lemon Herb Chicken'}]}), 400, /customization/);
    await expectError(await request('/api/orders', 'POST', {...order, items:[{...item, name:'Marinara', selection:{choices:{}, extras:['Mozzarella']}}]}), 400, /customization/);
});

test('prices customized variants on the server and returns the same itemized receipt on retry', async () => {
    const name = 'Margherita';
    const selection = {portion:'Large', extras:['Olives','Mushrooms'], remove:['Basil'], instructions:'  Well done  '};
    const input = {
        ...order, requestId:'customized-order-12345',
        items:[{name, quantity:1}, {name, quantity:2, selection, unitCents:1}]
    };
    const result = await request('/api/orders', 'POST', input);
    expect(result.status).toBe(201);
    const receipt = await result.json();
    expect(receipt.lines).toHaveLength(2);
    const [regular, custom] = receipt.lines;
    expect(custom.selection).toEqual({portion:'Large', extras:['Mushrooms','Olives'], remove:['Basil'], instructions:'Well done'});
    expect(custom.unitCents).toBe(Math.round(regular.unitCents * 1.3) + 200);
    expect(receipt.totalCents).toBe(regular.unitCents + 2 * custom.unitCents);
    expect(await request('/api/orders', 'POST', input).then(response => response.json())).toEqual(receipt);
    const duplicate = {...order, items: [input.items[1], {...input.items[1], selection: {...selection, extras: [...selection.extras].reverse()}}]};
    await expectError(await request('/api/orders', 'POST', duplicate), 400, /quantities/);
});

test.each([
    ['Margherita', null],
    ['Margherita', 'Large'],
    ['Margherita', []],
    ['Margherita', {portion:'Small'}],
    ['Espresso', {portion:'Large'}],
    ['Margherita', {extras:'Olives'}],
    ['Margherita', {extras:['Olives','Olives']}],
    ['Margherita', {extras:['Ham']}],
    ['Margherita', {remove:['Ham']}],
    ['Margherita', {extras:['Mozzarella'], remove:['Mozzarella']}],
    ['Margherita', {instructions:5}],
    ['Margherita', {instructions:'x'.repeat(201)}]
])('rejects invalid customization for %s (%j)', async (name, selection) => {
    await expectError(await request('/api/orders', 'POST', {...order, items:[{name, quantity:1, selection}]}), 400, /customization/);
});

beforeAll(async () => {
    vi.stubEnv('PORT', '0');
    vi.stubEnv('DINEEASY_DB_PATH', ':memory:');
    vi.stubEnv('GMAIL_USER', 'sender@example.org');
    vi.stubEnv('GMAIL_APP_PASSWORD', 'test-only');
    vi.useFakeTimers({toFake: ['Date']});
    vi.setSystemTime(new Date('2027-01-02T18:00:00Z'));
    ({server, serverSettings} = await import('../../server.mjs'));
    if (!server.listening) await once(server, 'listening');
    base = 'http://127.0.0.1:' + server.address().port;
});
afterAll(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    vi.useRealTimers();
    vi.unstubAllEnvs();
});

function request(path, method = 'GET', body, raw = false) {
    return fetch(base + path, { method, headers: body === undefined ? undefined : {'Content-Type': 'application/json'}, body: raw ? body : JSON.stringify(body) });
}
async function expectError(response, status, message) {
    expect(response.status).toBe(status);
    expect((await response.json()).error).toMatch(message);
}

test('sends fixed-recipient feedback with Reply-To and deduplicates concurrent and accepted sends', async () => {
    const feedback = {name: ' Alex ', email: 'alex@example.org', rating: '5', message: 'Lovely dinner', to: 'ignored@example.org'};
    let accept;
    let started;
    const sending = new Promise(resolve => { started = resolve; });
    sendMail.mockImplementationOnce(() => {
        started();
        return new Promise(resolve => { accept = resolve; });
    });
    const first = request('/api/feedback', 'POST', feedback);
    await sending;
    await expectError(await request('/api/feedback', 'POST', feedback), 409, /already/);
    accept({accepted: ['mock-recipient']});
    expect((await first).status).toBe(200);
    expect(sendMail.mock.lastCall[0]).toMatchObject({
        from: {address: 'sender@example.org'}, to: 'feedback.dineeasy@gmail.com', replyTo: feedback.email,
        text: expect.stringMatching(/Name: Alex\nEmail: alex@example.org\nRating: 5\nSubmitted \(UTC\): 2027-01-02T18:00:00.000Z\n\nLovely dinner/)
    });
    await expectError(await request('/api/feedback', 'POST', feedback), 409, /already/);
    vi.setSystemTime(new Date('2027-01-02T18:11:00Z'));
    expect((await request('/api/feedback', 'POST', feedback)).status).toBe(200);
    vi.setSystemTime(new Date('2027-01-02T18:00:00Z'));
});

test('rejects invalid feedback and rate limits further submissions', async () => {
    const feedback = {name: 'Alex', email: 'alex@example.org', message: 'Lovely dinner'};
    const invalid = [{website: 'bot'}, {name: ' '}, {email: 'a@example.org,b@example.org'}, {message: ' '}, {rating: '6'}, {rating: [5]}];
    vi.setSystemTime(new Date('2027-01-02T18:12:00Z'));
    for (const fields of invalid) {
        expect((await request('/api/feedback', 'POST', {...feedback, ...fields})).status).toBe(400);
    }
    await expectError(await request('/api/feedback', 'POST', feedback), 429, /Too many/);
    vi.setSystemTime(new Date('2027-01-02T18:00:00Z'));
});

test('reports rejected feedback without exposing SMTP errors and allows a retry', async () => {
    vi.setSystemTime(new Date('2027-01-02T18:13:00Z'));
    const feedback = {name: 'Alex', email: 'alex@example.org', message: 'Delivery retry'};
    sendMail.mockResolvedValueOnce({accepted: []});
    await expectError(await request('/api/feedback', 'POST', feedback), 503, /could not be sent/);
    expect(sendMail.mock.lastCall[0].text).toContain('Rating: Not provided');
    expect((await request('/api/feedback', 'POST', feedback)).status).toBe(200);
    vi.setSystemTime(new Date('2027-01-02T18:00:00Z'));
});

test('emails a confirmed booking and preserves it when SMTP fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
        const booking = {...reservation, date: '2027-01-10', name: "<Alex & \"Pat\">'", phone: '+361234567', notes: 'Window please'};
        sendMail.mockRejectedValueOnce(new Error('private SMTP details'));
        const reply = await request('/api/reservations', 'POST', booking);
        expect(reply.status).toBe(201);
        const result = await reply.json();
        expect(result.emailSent).toBe(false);
        const mail = sendMail.mock.lastCall[0];
        expect(mail.to).toBe(booking.email);
        expect(mail.replyTo).toBe('feedback.dineeasy@gmail.com');
        expect(mail.html).toContain('mailto:feedback.dineeasy@gmail.com');
        expect(mail.text).toContain('Status: Confirmed');
        expect(mail.text).toContain(result.id);
        expect(mail.text).toContain(booking.phone);
        expect(mail.text).toContain('Window please');
        expect(mail.html).toContain('&lt;Alex &amp; &quot;Pat&quot;&gt;&#39;');
        expect(mail.html).toContain('To cancel');
        expect(log).toHaveBeenCalledWith('DineEasy email delivery failed.');
        const count = sendMail.mock.calls.length;
        await expectError(await request('/api/reservations', 'POST', booking), 409, /already/);
        expect(sendMail).toHaveBeenCalledTimes(count);
        expect(await request('/api/availability?date='+booking.date).then(r => r.json())).toEqual({reservations:[{date:booking.date,time:booking.time,table:booking.table}]});
    } finally {
        log.mockRestore();
    }
});

test('does not send when Gmail credentials are missing', async () => {
    const {createMailer} = await import('../../mail.mjs');
    const count = sendMail.mock.calls.length;
    expect(await createMailer({})({})).toBe(false);
    expect(await createMailer({GMAIL_USER: 'sender@example.org'})({})).toBe(false);
    expect(sendMail).toHaveBeenCalledTimes(count);
    expect(nodemailer.createTransport).toHaveBeenCalledWith(expect.objectContaining({host: 'smtp.gmail.com', secure: true}));
});

test('serves the real website and assets, including HEAD, and protects internal files', async () => {
    const home = await request('/');
    expect(await home.text()).toContain('<html data-backend="enabled"');
    for (const file of ['/index.html', '/style.css', '/menu.js', '/script.js', '/assets/candlelit-table.jpg']) {
        const response = await request(file, 'HEAD');
        expect(response.status).toBe(200);
        expect(Number(response.headers.get('content-length'))).toBeGreaterThan(0);
        expect(await response.text()).toBe('');
    }
    const script = await request('/script.js');
    expect(await script.text()).toBe(await readFile(new URL('../../script.js', import.meta.url), 'utf8'));
    await expectError(await request('/', 'POST'), 405, /Method/);
    await expectError(await request('/schema.sql'), 404, /Page/);
    await expectError(await request('/assets/missing.jpg'), 404, /File/);
    await expectError(await request('/assets/vendor/'), 404, /File/);
    const file = new URL('../../assets/vitest-transfer.bin', import.meta.url);
    await writeFile(file, 'asset bytes', {flag: 'wx'});
    try {
        const response = await request('/assets/vitest-transfer.bin');
        expect(response.headers.get('content-type')).toBe('application/octet-stream');
        expect(await response.text()).toBe('asset bytes');
    } finally {
        await unlink(file);
    }
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
        await expectError(await request('/assets/%zz'), 500, /Something went wrong/);
        expect(log).toHaveBeenCalledOnce();
    } finally { log.mockRestore(); }
});

test('exposes health and validates routes and request bodies', async () => {
    expect(await request('/api/status').then(r => r.json())).toEqual({dineeasy: true});
    await expectError(await request('/api/missing'), 404, /route/);
    await expectError(await request('/api/orders', 'POST'), 400, /JSON body/);
    for (const value of ['{', 'null', 'true', '[]']) {
        await expectError(await request('/api/orders', 'POST', value, true), 400, /JSON object/);
    }
    await expectError(await request('/api/orders', 'POST', {notes: 'x'.repeat(33_000)}), 413, /too large/);
    for (const value of ['', 'tomorrow', '2027-02-30', '2027-99-99']) {
        await expectError(await request('/api/availability?date='+value), 400, /valid date/);
    }
    await expectError(await request('/api/availability'), 400, /valid date/);
});

test('creates shared reservations, rejects overlap and duplicates, and cancels with the matching token', async () => {
    const response = await request('/api/reservations','POST',reservation);
    expect(response.status).toBe(201);
    const reference = await response.json();
    expect(reference.id).toMatch(/^DE-/);
    expect(reference.token).toMatch(/^[a-f0-9-]+$/);
    for (const attempted of [
        {...reservation, email: 'ALEX@example.org', table: 2},
        {...reservation, email: 'other@example.org', time:'19:30'}
    ]) await expectError(await request('/api/reservations','POST',attempted),409,/already|available/);
    expect(await request('/api/availability?date='+date).then(r=>r.json())).toEqual({reservations:[{date,time:'19:00',table:1}]});
    for (const value of [{id:1,token:'token'}, {id:reference.id,token:1}]) {
        await expectError(await request('/api/reservations','DELETE',value),400,/cancellation token/);
    }
    await request('/api/reservations','DELETE',{...reference, token:'wrong'});
    expect((await request('/api/availability?date='+date).then(r=>r.json())).reservations).toHaveLength(1);
    expect((await request('/api/reservations','DELETE',reference)).status).toBe(200);
    expect((await request('/api/reservations','DELETE',reference)).status).toBe(200);
    expect((await request('/api/availability?date='+date).then(r=>r.json())).reservations).toEqual([]);
});

test.each([
    [{date:'not-a-date'}, /90 days/],
    [{date:'2027-01-01'}, /90 days/],
    [{date:'2028-01-01'}, /90 days/],
    [{time:19}, /future seating/],
    [{time:'21:30'}, /future seating/],
    [{date:'2027-01-02',time:'19:00'}, /future seating/],
    [{name:' '}, /valid email/],
    [{email:'broken'}, /valid email/],
    [{consent:false}, /details/],
    [{guests:1.5}, /fits/],
    [{guests:0}, /fits/],
    [{guests:true}, /fits/],
    [{guests:[2]}, /fits/],
    [{guests:'0x2'}, /fits/],
    [{table:1.5}, /fits/],
    [{table:true}, /fits/],
    [{table:[1]}, /fits/],
    [{guests:8}, /fits/]
])('rejects invalid reservation values %j', async (value, message) => {
    await expectError(await request('/api/reservations','POST',{...reservation,...value}),400,message);
});

test('accepts a later same-day booking and string form values', async () => {
    const response = await request('/api/reservations','POST',{...reservation,date:'2027-01-02',time:'21:00',guests:'2',table:'1',phone:' 012 ',notes:' Window '});
    expect(response.status).toBe(201);
    await request('/api/reservations','DELETE',await response.json());
});

test('prices orders on the server and returns the same receipt on retry', async () => {
    const input = {...order, requestId:'browser-request-12345', notes:' No cutlery ', items:[{...order.items[0], unitCents:1}]};
    const first = await request('/api/orders','POST',input);
    expect(first.status).toBe(201);
    const receipt = await first.json();
    expect(receipt).toMatchObject({name:'Alex',type:'Takeaway',notes:'No cutlery',totalCents:1300,lines:[{name:'Tomato Bruschetta',quantity:2,unitCents:650,lineCents:1300}]});
    expect(await request('/api/orders','POST',input).then(r=>r.json())).toEqual(receipt);
    expect((await request('/api/orders','POST',order).then(r=>r.json())).reference).not.toBe(receipt.reference);
});

test.each([
    [{requestId:1}, /reference/], [{requestId:'bad'}, /reference/],
    [{name:''}, /order type/], [{type:'Delivery'}, /order type/],
    [{items:null}, /at least one/], [{items:[]}, /at least one/], [{items:Array(51).fill({})}, /at least one/],
    [{items:[null]}, /quantities/], [{items:[{name:'Missing',quantity:1}]}, /quantities/],
    [{items:[order.items[0],order.items[0]]}, /quantities/],
    [{items:[{...order.items[0],quantity:1.2}]}, /quantities/],
    [{items:[{...order.items[0],quantity:0}]}, /quantities/],
    [{items:[{...order.items[0],quantity:100}]}, /quantities/]
])('rejects invalid order values %j', async (value, message) => {
    await expectError(await request('/api/orders','POST',{...order,...value}),400,message);
});
test('uses the project database and port 3000 unless settings override them', () => {
    expect(serverSettings({})).toMatchObject({port:3000,databasePath:expect.stringMatching(/[\\/]data[\\/]dineeasy\.sqlite$/)});
    expect(serverSettings({PORT:'3101',DINEEASY_DB_PATH:':memory:'})).toEqual({port:3101,databasePath:':memory:'});
});
test.each([
    [1,1],[2,1],[3,3],[4,3],[5,5],[6,5],[7,6],[8,6]
])('reserves the matching table size for %i guests and rejects oversized tables', async (guests, table) => {
    const input = {...reservation,guests,table};
    const created = await request('/api/reservations','POST',input);
    expect(created.status).toBe(201);
    await request('/api/reservations','DELETE',await created.json());
    const oversized = {1:3,3:5,5:6}[table];
    if (oversized) await expectError(await request('/api/reservations','POST',{...input,table:oversized}),400,/fits/);
});
