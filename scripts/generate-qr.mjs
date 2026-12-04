import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import QRCode from 'qrcode';

const publicUrl = new URL(process.argv[2] || '');
if (publicUrl.protocol !== 'https:' || publicUrl.username || publicUrl.password ||
    publicUrl.pathname !== '/' || publicUrl.search || publicUrl.hash) {
    throw new Error('Supply the public HTTPS homepage URL, for example https://your-service.onrender.com/.');
}
const url = publicUrl.href;
const health = await fetch(new URL('/api/status', url), {signal: AbortSignal.timeout(120_000)});
if (!health.ok || (await health.json()).dineeasy !== true) {
    throw new Error('The public DineEasy API is unavailable.');
}
const date = new Date().toISOString().slice(0, 10);
const availability = await fetch(new URL('/api/availability?date=' + date, url), {signal: AbortSignal.timeout(15_000)});
if (!availability.ok || !Array.isArray((await availability.json()).reservations)) {
    throw new Error('The public reservation availability endpoint is unavailable.');
}

const browser = await chromium.launch({executablePath: process.env.DINEEASY_CHROMIUM_PATH});
try {
    for (const viewport of [{width: 1440, height: 900}, {width: 390, height: 844}]) {
        const page = await browser.newPage({viewport, isMobile: viewport.width === 390, hasTouch: viewport.width === 390});
        const brokenAssets = [];
        page.on('response', response => {
            if (response.status() >= 400 && ['stylesheet', 'script', 'image'].includes(response.request().resourceType())) {
                brokenAssets.push(response.url());
            }
        });
        const homepage = await page.goto(url, {timeout: 120_000});
        if (!homepage?.ok() || await page.locator('html').getAttribute('data-backend') !== 'enabled') {
            throw new Error('The live DineEasy homepage failed to load.');
        }
        const dishPhoto = page.locator('.menu-card img').first();
        await dishPhoto.scrollIntoViewIfNeeded();
        await dishPhoto.evaluate(image => image.decode());
        const roomPhoto = page.locator('#reservations img');
        await roomPhoto.scrollIntoViewIfNeeded();
        await roomPhoto.evaluate(image => image.decode());
        if (brokenAssets.length || await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) {
            throw new Error('Broken assets or horizontal overflow at viewport width ' + viewport.width);
        }
        await page.close();
    }

    await mkdir('qr', {recursive: true});
    const png = 'qr/dineeasy-qr.png';
    const svg = 'qr/dineeasy-qr.svg';
    const options = {errorCorrectionLevel: 'M', margin: 4, width: 2048};
    await QRCode.toFile(png, url, options);
    await QRCode.toFile(svg, url, options);

    const page = await browser.newPage({viewport: {width: 512, height: 512}});
    const svgSource = (await readFile(svg)).toString('base64');
    await page.setContent('<img width="512" height="512" src="data:image/svg+xml;base64,' + svgSource + '">');
    const renderedSvg = await page.locator('img').screenshot();
    for (const [filename, raster] of [[png, await readFile(png)], [svg, renderedSvg]]) {
        const {data, width, height} = PNG.sync.read(raster);
        const decoded = jsQR(Uint8ClampedArray.from(data), width, height);
        if (decoded?.data !== url) throw new Error('QR verification failed for ' + filename);
        console.log('Verified ' + filename + ' opens ' + url);
    }
} finally {
    await browser.close();
}
