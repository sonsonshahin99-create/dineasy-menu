import http from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { extname, join, relative, resolve, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import menu from './menu.js';
import customization from './customization.js';
import { createMailer, feedbackEmail, reservationEmail } from './mail.mjs';

const root = import.meta.dirname;
const dataDirectory = join(root, 'data');

export function serverSettings(env) {
    return {
        databasePath: env.DINEEASY_DB_PATH || join(dataDirectory, 'dineeasy.sqlite'),
        port: Number(env.PORT || 3000)
    };
}

const settings = serverSettings(process.env);
const sendMail = createMailer(process.env);
const emailWindows = new Map();
const feedbackSubmissions = new Map();
const minute = 60_000;
const emailAddress = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
await mkdir(dataDirectory, { recursive: true });
const database = new DatabaseSync(settings.databasePath);
database.exec(await readFile(join(root, 'schema.sql'), 'utf8'));

const capacities = [2, 2, 4, 4, 6, 8];
const menuByName = new Map(menu.map(dish => [dish.name, dish]));
const reservationSlots = database.prepare('SELECT time, table_number AS "table" FROM reservations WHERE date = ?');
const collision = database.prepare('SELECT 1 FROM reservations WHERE date = ? AND table_number = ? AND ABS(start_minute - ?) < 60');
const duplicate = database.prepare('SELECT 1 FROM reservations WHERE email = ? AND date = ? AND time = ?');
const insertReservation = database.prepare('INSERT INTO reservations VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
const cancelReservation = database.prepare('DELETE FROM reservations WHERE id = ? AND cancel_token = ?');
const insertOrder = database.prepare('INSERT INTO orders VALUES (?, ?, ?, ?, ?, ?)');
const insertItem = database.prepare('INSERT INTO order_items VALUES (?, ?, ?, ?)');
const findOrder = database.prepare(`
    SELECT orders.reference, created_at AS createdAt, name, type, notes, total_cents AS totalCents
    FROM order_requests JOIN orders USING (reference) WHERE request_id = ?
`);
const findLines = database.prepare(`
    SELECT dish AS name, quantity, unit_cents AS unitCents, quantity * unit_cents AS lineCents
    FROM order_items WHERE order_reference = ? ORDER BY rowid
`);
const insertOrderRequest = database.prepare('INSERT INTO order_requests VALUES (?, ?)');
const insertCustomizedLines = database.prepare('INSERT INTO customized_order_lines VALUES (?, ?)');
const findCustomizedLines = database.prepare('SELECT lines FROM customized_order_lines WHERE order_reference = ?');

function transaction(work) {
    database.exec('BEGIN IMMEDIATE');
    try {
        const result = work();
        database.exec('COMMIT');
        return result;
    } catch (error) {
        database.exec('ROLLBACK');
        throw error;
    }
}

class RequestError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}
function requireValue(valid, message) {
    if (!valid) throw new RequestError(400, message);
}
function cleanText(value, length) {
    return typeof value === 'string' ? value.trim().slice(0, length) : '';
}

function limitEmail(request, route, limit) {
    const now = Date.now();
    for (const [key, window] of emailWindows) {
        if (window.expires <= now) emailWindows.delete(key);
    }
    const key = route + ':' + request.socket.remoteAddress;
    const window = emailWindows.get(key) ?? {count: 0, expires: now + minute};
    if (window.count >= limit) throw new RequestError(429, 'Too many submissions. Please try again in a minute.');
    window.count++;
    emailWindows.set(key, window);
}

async function submitFeedback(input) {
    const {name, email, message, rating = ''} = input;
    requireValue(input.website === undefined || input.website === '', 'Invalid feedback submission.');
    requireValue(typeof name === 'string' && name.trim() && name.length <= 80, 'Enter a name of up to 80 characters.');
    requireValue(typeof email === 'string' && email.length <= 120 && emailAddress.test(email.trim()), 'Enter a valid email address.');
    requireValue(typeof message === 'string' && message.trim() && message.length <= 1500, 'Enter feedback of up to 1,500 characters.');
    requireValue(rating === '' || (typeof rating === 'string' && /^[1-5]$/.test(rating)), 'Choose a rating from 1 to 5.');
    const details = {name: name.trim(), email: email.trim(), message: message.trim(), rating};
    const key = createHash('sha256').update(JSON.stringify({...details, email: details.email.toLowerCase()})).digest('hex');
    const now = Date.now();
    for (const [hash, expires] of feedbackSubmissions) {
        if (expires <= now) feedbackSubmissions.delete(hash);
    }
    if (feedbackSubmissions.has(key)) throw new RequestError(409, 'This feedback has already been submitted.');
    feedbackSubmissions.set(key, Infinity);
    if (!await sendMail(feedbackEmail(details))) {
        feedbackSubmissions.delete(key);
        throw new RequestError(503, 'Feedback could not be sent. Please try again.');
    }
    feedbackSubmissions.set(key, Date.now() + 10 * minute);
}

async function body(request) {
    requireValue(request.headers['content-type']?.split(';')[0] === 'application/json', 'Send a JSON body.');
    let size = 0;
    const chunks = [];
    for await (const chunk of request) {
        size += chunk.length;
        if (size > 32_768) {
            request.resume();
            throw new RequestError(413, 'Request is too large.');
        }
        chunks.push(chunk);
    }
    try {
        const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (value && typeof value === 'object' && !Array.isArray(value)) return value;
    } catch {
    }
    throw new RequestError(400, 'Send a valid JSON object.');
}

function dateNumber(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date.getTime() : NaN;
}
const restaurantClock = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});

function book(input, checkLimit) {
    const {date, time} = input;
    const name = cleanText(input.name, 80);
    const email = cleanText(input.email, 120);
    const guests = Number(input.guests);
    const table = Number(input.table);
    const [today, now] = restaurantClock.format(new Date()).split(' ');
    const day = dateNumber(date);
    requireValue(Number.isFinite(day) && day >= dateNumber(today) && day <= dateNumber(today) + 90 * 86_400_000, 'Choose a date within the next 90 days.');
    requireValue(typeof time === 'string' && /^(?:(?:1[2-9]|20):(?:00|30)|21:00)$/.test(time) && (date !== today || time > now), 'Choose a future seating between 12:00 and 21:00.');
    requireValue(name && emailAddress.test(email), 'Enter a name and a valid email address.');
    requireValue(input.consent === true, 'Confirm that your details can be saved.');
    requireValue(Number.isInteger(guests) && guests >= 1 && Number.isInteger(table) && capacities[table - 1] === Math.ceil(guests / 2) * 2, 'Choose a table that fits your group.');
    const [hour, minute] = time.split(':').map(Number);
    const start = hour * 60 + minute;
    return transaction(() => {
        if (duplicate.get(email, date, time)) throw new RequestError(409, 'This email already has a reservation at that time.');
        if (collision.get(date, table, start)) throw new RequestError(409, 'That table is no longer available. Choose another table or time.');
        checkLimit();
        const id = 'DE-' + randomUUID().slice(0, 12).toUpperCase();
        const token = randomUUID();
        const phone = cleanText(input.phone, 30);
        const notes = cleanText(input.notes, 500);
        insertReservation.run(id, token, name, email, phone, notes, date, time, start, guests, table);
        return {id, token, name, email, phone, notes, date, time, guests};
    });
}

function placeOrder(input) {
    const name = cleanText(input.name, 80);
    const {type, requestId} = input;
    requireValue(requestId === undefined || (typeof requestId === 'string' && /^[a-z0-9-]{12,64}$/i.test(requestId)), 'Invalid order request reference.');
    requireValue(name && ['Dine in', 'Takeaway'].includes(type), 'Enter a name and choose an order type.');
    requireValue(Array.isArray(input.items) && input.items.length > 0 && input.items.length <= menu.length, 'Add at least one dish to your order.');
    const seen = new Set();
    const lines = input.items.map(item => {
        const dish = menuByName.get(item?.name);
        const quantity = item?.quantity;
        requireValue(dish && Number.isInteger(quantity) && quantity > 0 && quantity <= 99, 'Check the dishes and quantities in your order.');
        const priced = customization.price(dish, item.selection);
        requireValue(priced, 'Choose valid meal customization options.');
        const key = JSON.stringify([dish.name, priced.selection]);
        requireValue(!seen.has(key), 'Check the dishes and quantities in your order.');
        seen.add(key);
        return {name: dish.name, quantity, ...priced, lineCents: priced.unitCents * quantity};
    });
    const receipt = {
        reference: 'DE-' + randomUUID().slice(0, 12).toUpperCase(),
        createdAt: new Date().toISOString(), name, type, notes: cleanText(input.notes, 300),
        lines, totalCents: lines.reduce((total, item) => total + item.lineCents, 0)
    };
    return transaction(() => {
        const existing = requestId && findOrder.get(requestId);
        if (existing) {
            const customized = findCustomizedLines.get(existing.reference);
            return {...existing, lines: customized ? JSON.parse(customized.lines) : findLines.all(existing.reference)};
        }
        insertOrder.run(receipt.reference, receipt.createdAt, name, type, receipt.notes, receipt.totalCents);
        for (const line of lines) {
            if (!line.selection) insertItem.run(receipt.reference, line.name, line.quantity, line.unitCents);
        }
        if (lines.some(line => line.selection)) insertCustomizedLines.run(receipt.reference, JSON.stringify(lines));
        if (requestId) insertOrderRequest.run(requestId, receipt.reference);
        return receipt;
    });
}

function json(response, status, value) {
    response.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'});
    response.end(JSON.stringify(value));
}

async function routeApi(request, response, url) {
    const route = request.method + ' ' + url.pathname;
    if (route === 'GET /api/status') return json(response, 200, {dineeasy: true});
    if (route === 'GET /api/availability') {
        const date = url.searchParams.get('date');
        requireValue(Number.isFinite(dateNumber(date)), 'Enter a valid date.');
        return json(response, 200, {reservations: reservationSlots.all(date).map(slot => ({...slot, date}))});
    }
    if (route === 'POST /api/feedback') {
        limitEmail(request, route, 6);
        await submitFeedback(await body(request));
        return json(response, 200, {});
    }
    if (route === 'POST /api/reservations') {
        const booking = book(await body(request), () => limitEmail(request, route, 20));
        const emailSent = await sendMail(reservationEmail(booking));
        return json(response, 201, {id: booking.id, token: booking.token, emailSent});
    }
    if (route === 'POST /api/orders') return json(response, 201, placeOrder(await body(request)));
    if (route === 'DELETE /api/reservations') {
        const {id, token} = await body(request);
        requireValue(typeof id === 'string' && typeof token === 'string', 'Reservation reference and cancellation token are required.');
        cancelReservation.run(id, token);
        return json(response, 200, {});
    }
    throw new RequestError(404, 'API route not found.');
}

const publicFiles = new Set(['/index.html', '/style.css', '/menu.js', '/customization.js', '/script.js']);
const types = {
    '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
    '.png': 'image/png', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8'
};

async function serveFile(request, response, url) {
    if (request.method !== 'GET' && request.method !== 'HEAD') throw new RequestError(405, 'Method not allowed.');
    const pathname = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
    const filename = resolve(root, '.' + pathname);
    const publicPath = relative(root, filename);
    if (!publicFiles.has(pathname) && !publicPath.startsWith('assets' + sep)) throw new RequestError(404, 'Page not found.');
    const info = await stat(filename).catch(() => null);
    if (!info?.isFile()) throw new RequestError(404, 'File not found.');
    if (pathname === '/index.html') {
        const html = (await readFile(filename, 'utf8')).replace('<html ', '<html data-backend="enabled" ');
        response.writeHead(200, {
            'Content-Type': types['.html'],
            'Content-Length': Buffer.byteLength(html),
            'Cache-Control': 'no-cache'
        });
        return response.end(request.method === 'HEAD' ? undefined : html);
    }
    response.writeHead(200, {
        'Content-Type': types[extname(filename)] || 'application/octet-stream',
        'Content-Length': info.size
    });
    if (request.method === 'HEAD') return response.end();
    createReadStream(filename).pipe(response);
}

export const server = http.createServer(async (request, response) => {
    try {
        const url = new URL(request.url, 'http://localhost');
        if (url.pathname.startsWith('/api/')) await routeApi(request, response, url);
        else await serveFile(request, response, url);
    } catch (error) {
        if (!error.status) console.error(error);
        json(response, error.status || 500, {error: error.status ? error.message : 'Something went wrong on the server.'});
    }
}).listen(settings.port, '127.0.0.1', function () {
    console.log('DineEasy running at http://127.0.0.1:' + this.address().port);
});
