import nodemailer from 'nodemailer';

const contact = 'feedback.dineeasy@gmail.com';
const entities = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, character => entities[character]);
}

function createGmailApiMailer(user, clientId, clientSecret, refreshToken) {
    const composer = nodemailer.createTransport({streamTransport: true, buffer: true});
    return async function send(message) {
        try {
            const token = await fetch('https://oauth2.googleapis.com/token', {
                method: 'POST',
                body: new URLSearchParams({
                    client_id: clientId, client_secret: clientSecret,
                    refresh_token: refreshToken, grant_type: 'refresh_token'
                }),
                signal: AbortSignal.timeout(8000)
            });
            if (!token.ok) throw new Error('Gmail authorization failed.');
            const {access_token: accessToken} = await token.json();
            const {message: mime} = await composer.sendMail({...message, from: {name: 'DineEasy', address: user}});
            const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
                method: 'POST',
                headers: {Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json'},
                body: JSON.stringify({raw: mime.toString('base64url')}),
                signal: AbortSignal.timeout(8000)
            });
            if (!response.ok) throw new Error('Gmail rejected the message.');
            return true;
        } catch {
            console.error('DineEasy Gmail API email delivery failed.');
            return false;
        }
    };
}

export function createMailer({
    GMAIL_USER: user, GMAIL_APP_PASSWORD: pass,
    GMAIL_CLIENT_ID: clientId, GMAIL_CLIENT_SECRET: clientSecret, GMAIL_REFRESH_TOKEN: refreshToken
}) {
    if (user && clientId && clientSecret && refreshToken) {
        return createGmailApiMailer(user, clientId, clientSecret, refreshToken);
    }
    const transport = user && pass && nodemailer.createTransport({
        host: 'smtp.gmail.com', port: 465, secure: true,
        auth: {user, pass}, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000
    });

    return async function send(message) {
        if (!transport) return false;
        try {
            const result = await transport.sendMail({...message, from: {name: 'DineEasy', address: user}});
            return result.accepted.length > 0;
        } catch {
            console.error('DineEasy email delivery failed.');
            return false;
        }
    };
}

export function feedbackEmail({name, email, rating, message}) {
    return {
        to: contact,
        replyTo: email,
        subject: 'DineEasy website feedback',
        text: [
            'Name: ' + name, 'Email: ' + email, 'Rating: ' + (rating || 'Not provided'),
            'Submitted (UTC): ' + new Date().toISOString(), '', message
        ].join('\n')
    };
}

export function reservationEmail({name, email, id, date, time, guests, phone, notes}) {
    const fields = [
        ['Name', name], ['Reference', id], ['Status', 'Confirmed'],
        ['Date', date], ['Time (Budapest)', time], ['Guests', guests],
        ['Special requests', notes || 'None']
    ];
    if (phone) fields.push(['Phone', phone]);
    const cancellation = 'To cancel, choose Remove beside the reservation on the device used to book, or email us with your reference.';
    const rows = fields.map(([label, value]) => `<tr><th scope="row" style="text-align:left;padding:8px 16px 8px 0;border-bottom:1px solid #e8dfd1">${label}</th><td style="padding:8px 0;border-bottom:1px solid #e8dfd1">${escapeHtml(value)}</td></tr>`).join('');
    return {
        to: email,
        replyTo: contact,
        subject: 'DineEasy reservation confirmed',
        text: ['Your table is reserved at DineEasy.', ...fields.map(([label, value]) => label + ': ' + value),
            '', cancellation, 'DineEasy · Debrecen, Hungary · ' + contact].join('\n'),
        html: `<!doctype html><html lang="en"><body style="margin:0;background:#f8f4eb;color:#23211d;font:16px Arial,sans-serif">
<main style="max-width:560px;margin:24px auto;background:#fff;border:1px solid #e8dfd1">
<header style="padding:24px;background:#141210;color:#f4ead9;font:32px Georgia,serif">Dine<span style="color:#dfb873">Easy</span></header>
<div style="padding:24px"><h1 style="font:28px Georgia,serif;margin:0 0 16px">Your table is reserved</h1>
<table style="width:100%;border-collapse:collapse">${rows}</table>
<p>${cancellation}</p><p>DineEasy · Debrecen, Hungary<br><a style="color:#80521f" href="mailto:${contact}">${contact}</a></p></div></main></body></html>`
    };
}
