import { expect, test } from '@playwright/test';

test.beforeEach(async ({page}) => {
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto('/');
});

test('responsive menu and navigation render without overflow', async ({page}, testInfo) => {
    const nav = page.getByRole('navigation', {name:'Main navigation'});
    const toggle = nav.locator('.navbar-toggler');
    if (testInfo.project.name === 'desktop') {
        await expect(toggle).toBeHidden();
    } else {
        await expect(toggle).toBeVisible();
        await toggle.click();
    }
    await nav.getByRole('link',{name:'Menu',exact:true}).click();
    await expect(page).toHaveURL(/#menu$/);
    if (testInfo.project.name !== 'desktop') await expect(nav.locator('#navigation')).not.toHaveClass(/show/);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const cards = page.locator('.menu-card');
    await expect(cards).toHaveCount(50);
    const [a,b] = await Promise.all([cards.nth(0).boundingBox(),cards.nth(1).boundingBox()]);
    if (testInfo.project.name === 'mobile') expect(b.y).toBeGreaterThan(a.y);
    else expect(b.x).toBeGreaterThan(a.x);
    for(const category of ['Appetizers','Main Courses','Pizza','Desserts','Drinks']) {
        await page.getByRole('button',{name:category,exact:true}).click();
        await expect(cards).toHaveCount(10);
    }
    await page.locator('#searchInput').fill('caffe');
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText('Latte');
    await page.locator('#searchInput').fill('unmatched dish');
    await expect(page.locator('#noResults')).toBeVisible();
    await page.locator('#resetButton').click();
    await expect(cards).toHaveCount(50);
    await expect(page.locator('#backToTop')).toBeVisible();
    await page.locator('#backToTop').click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page.locator('#backToTop')).toBeHidden();
});

test('filters dishes and checks out with a priced meal customization', async ({page}) => {
    await page.locator('#dietFilter').selectOption('Spicy');
    await expect(page.locator('.menu-card .card-title')).toHaveText(['Penne Arrabbiata', 'Diavola']);
    await page.locator('#dietFilter').selectOption('Vegan');
    await expect(page.getByRole('heading', {name:'Marinara', exact:true})).toBeVisible();
    await page.locator('#dietFilter').selectOption('');
    const dish = page.locator('.menu-card').filter({has: page.getByRole('heading', {name:'Margherita', exact:true})});
    const regular = Number((await dish.locator('.price').innerText()).slice(1));
    await dish.getByRole('button', {name:'Customize Margherita'}).click();
    const editor = page.locator('#dishDialog');
    await expect(editor.getByRole('img', {name:'Margherita'})).toBeVisible();
    await editor.locator('[name="Size"][value="Large"]').check();
    await editor.locator('[name="extras"][value="Olives"]').check();
    await editor.locator('[name="remove"][value="Basil"]').check();
    await editor.getByLabel('Special preparation instructions').fill('Well done');
    const price = '€' + (regular + 4).toFixed(2);
    await expect(editor.locator('#dishPrice')).toHaveText(price);
    await editor.getByRole('button', {name:/Add to Order/}).click();
    await page.reload();
    await page.getByRole('button', {name:'Cart, 1 item'}).click();
    await expect(page.locator('#cartTotal')).toHaveText(price);
    await page.getByRole('button', {name:'Edit Margherita'}).click();
    await expect(editor.locator('[name="extras"][value="Olives"]')).toBeChecked();
    await expect(editor.getByLabel('Special preparation instructions')).toHaveValue('Well done');
    await editor.getByRole('button', {name:'Increase dish quantity'}).click();
    await editor.getByRole('button', {name:/Save changes/}).click();
    const total = '€' + ((regular + 4) * 2).toFixed(2);
    await page.locator('#orderName').fill('Alex');
    await page.getByRole('button', {name:'Place order'}).click();
    await expect(page.locator('#receiptItems')).toContainText('Size: Large · Crust: Traditional · Extra: Olives · Without: Basil · Well done');
    await expect(page.locator('#receiptTotal')).toHaveText(total);
});

test('keeps the editor total visible while scrolling and resets dietary substitutions', async ({page}) => {
    const filter = page.getByLabel('Dietary preference');
    await filter.selectOption('Halal');
    await expect(page.getByRole('heading', {name:'Chicken Piccata',exact:true})).toBeVisible();
    await expect(page.getByRole('heading', {name:'Prosciutto & Melon',exact:true})).toHaveCount(0);
    await filter.selectOption('Vegetarian');
    await expect(page.getByRole('heading', {name:'Chicken Piccata',exact:true})).toHaveCount(0);
    const open = page.getByRole('button', {name:'Customize Cappuccino',exact:true});
    await open.click();

    const editor = page.getByRole('dialog', {name:'Cappuccino',exact:true});
    const total = editor.locator('#dishPrice');
    const base = Number((await total.innerText()).slice(1));
    const milk = editor.getByRole('group', {name:/Milk/});
    await expect(milk.getByRole('radio', {name:'Whole'})).toBeChecked();
    await milk.getByRole('radio', {name:/Oat/}).check();
    await expect(milk.getByRole('radio', {name:'Whole'})).not.toBeChecked();
    await expect(editor.locator('#dishDiet')).toContainText('Vegan');
    await editor.getByRole('checkbox', {name:/Espresso shot/}).check();
    await editor.getByRole('checkbox', {name:/Cocoa dusting/}).check();
    await editor.getByRole('button', {name:'Increase dish quantity'}).click();
    await expect(total).toHaveText('€' + ((base + 1.6) * 2).toFixed(2));
    await editor.locator('.dish-scroll').evaluate(element => { element.scrollTop = element.scrollHeight; });
    await expect(total).toBeInViewport();

    await editor.getByLabel('Special preparation instructions').fill('Warm cup');
    await editor.getByRole('button', {name:'Reset customization'}).click();
    await expect(total).toHaveText('€' + base.toFixed(2));
    await expect(milk.getByRole('radio', {name:'Whole'})).toBeChecked();
    await expect(editor.locator('#dishDiet')).not.toContainText('Vegan');
    await expect(editor.getByRole('checkbox', {name:/Espresso shot/})).not.toBeChecked();
    await expect(editor.getByLabel('Special preparation instructions')).toHaveValue('');
    await page.keyboard.press('Escape');
    await expect(editor).toBeHidden();
    await expect(open).toBeFocused();
});

test('menu photographs load and a failed image leaves the dish usable', async ({page}) => {
    const urls = await page.locator('.menu-card img').evaluateAll(images => images.map(img=>img.src));
    expect(new Set(urls).size).toBe(50);
    for (const url of urls) {
        const response = await page.request.get(url);
        expect(response.status(), url).toBe(200);
        expect(response.headers()['content-type'], url).toBe('image/jpeg');
    }
    const card = page.locator('.menu-card').first();
    await card.scrollIntoViewIfNeeded();
    await expect.poll(() => card.locator('img').evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
    await page.route(urls[0], route=>route.abort());
    await page.reload();
    await card.scrollIntoViewIfNeeded();
    await expect(card.locator('img')).toHaveCount(0);
    await card.getByRole('button',{name:/add.*to cart/i}).click();
    await expect(page.locator('#cartCount')).toHaveText('1');
});

test('the reveal effect reverses when content leaves and reenters the viewport', async ({page}) => {
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.reload();
    const hero = page.locator('.hero-copy');
    await expect(hero).toHaveClass(/is-visible/);
    await page.locator('footer').scrollIntoViewIfNeeded();
    await expect(hero).not.toHaveClass(/is-visible/);
    await page.locator('#backToTop').click();
    await expect(hero).toHaveClass(/is-visible/);
});

test('reserves and cancels a real backend booking and rejects a duplicate', async ({page}, testInfo) => {
    await page.locator('#reservations').scrollIntoViewIfNeeded();
    const form = page.locator('#reservationForm');
    const slots = page.locator('.floor-table');
    await expect(slots).toHaveCount(6);
    await expect(page.locator('#floorPlanStatus')).toContainText('selected');
    const email = testInfo.project.name+'@example.org';
    const offset = {desktop: 2, tablet: 4, mobile: 6}[testInfo.project.name];
    const bookingDate = new Date(Date.now() + offset * 86_400_000).toISOString().slice(0,10);
    await page.locator('#bookingDate').fill(bookingDate);
    const fill = async () => {
        await page.locator('#guestName').fill('Alex');
        await page.locator('#guestEmail').fill(email);
        await page.locator('#reservationConsent').check();
    };
    await fill();
    await page.locator('#partySize').selectOption('8');
    await expect(slots.first()).toBeDisabled();
    await expect(slots.last()).toHaveAttribute('aria-pressed','true');
    await page.locator('#partySize').selectOption('2');
    await expect(slots.last()).toBeDisabled();
    await expect(slots.last()).toContainText('Too large');
    await slots.first().click();
    const confirmation = page.waitForResponse(response => response.url().endsWith('/api/reservations') && response.request().method() === 'POST');
    await form.getByRole('button',{name:'Save reservation'}).click();
    expect(await (await confirmation).json()).toMatchObject({emailSent: true});
    await expect(page.locator('#reservationStatus')).toContainText('Table reserved');
    await expect(slots.first()).toBeDisabled();
    await expect(page.locator('#reservationList')).toContainText('Alex');
    await slots.nth(1).click();
    await fill();
    await form.getByRole('button',{name:'Save reservation'}).click();
    await expect(page.locator('#reservationStatus')).toContainText('already saved');
    await page.reload();
    await expect(page.locator('#reservationList')).toContainText('Alex');
    await page.locator('#bookingDate').fill(bookingDate);
    await expect(slots.first()).toBeDisabled();
    await page.locator('#reservationList').getByRole('button',{name:'Remove'}).click();
    await expect(page.locator('#reservationList')).toContainText('No saved requests');
    await expect(slots.first()).toBeEnabled();
});

test('checks out through the server and restores an itemized receipt on reload', async ({page}) => {
    const dish = page.locator('.menu-card').first();
    await dish.scrollIntoViewIfNeeded();
    await dish.getByRole('button',{name:/add.*to cart/i}).click();
    await page.getByRole('button',{name:'Cart, 1 item'}).click();
    await expect(page.locator('#menuCart')).toBeVisible();
    await page.getByRole('button',{name:/increase quantity/i}).click();
    await expect(page.locator('#cartTotal')).toHaveText('€13.00');
    await page.locator('#orderName').fill('Alex');
    await page.locator('#orderType').selectOption('Takeaway');
    await page.locator('#orderNotes').fill('No cutlery');
    await page.getByRole('button',{name:'Place order'}).click();
    await expect(page.locator('#orderStatus')).toContainText('order database');
    await expect(page.locator('#receiptItems')).toContainText('Tomato Bruschetta');
    await expect(page.locator('#receiptType')).toHaveText('Takeaway');
    await expect(page.locator('#receiptMessage')).toHaveText('Your order has been placed! Please proceed to reception to complete your payment and collect your order when it is ready.');
    await expect(page.locator('#receiptTotal')).toHaveText('€13.00');
    await expect(page.locator('#cartCount')).toHaveText('0');
    await page.reload();
    await page.getByRole('button',{name:'Cart, 0 items'}).click();
    await page.getByText('Latest receipt',{exact:true}).click();
    await expect(page.locator('#receiptTotal')).toHaveText('€13.00');
    await expect(page.locator('#receiptNotes')).toHaveText('No cutlery');
    await expect(page.locator('#receiptMessage')).toContainText('Please proceed to reception');
    await page.getByRole('button',{name:'Close cart'}).click();
    await expect(page.locator('#menuCart')).not.toHaveClass(/show/);
});

test('shows table service instructions for a dine-in order', async ({page}) => {
    await page.locator('.add-to-cart').first().click();
    await page.getByRole('button',{name:'Cart, 1 item'}).click();
    await page.locator('#orderName').fill('Alex');
    await page.getByRole('button',{name:'Place order'}).click();
    await expect(page.locator('#receiptMessage')).toHaveText('Your order has been placed! Please remain at your table. Your food will be served shortly.');
});

test('sends feedback through the backend and clears the form after acceptance', async ({page}, testInfo) => {
    await page.locator('#feedbackName').fill('Alex');
    await page.locator('#feedbackEmail').fill(testInfo.project.name + '@example.org');
    await page.locator('#feedbackRating').selectOption('5');
    await page.locator('#feedbackMessage').fill('Lovely dinner');
    await page.getByRole('button',{name:'Send feedback'}).click();
    await expect(page.locator('#feedbackStatus')).toContainText('accepted for delivery');
    await expect(page.locator('#feedbackMessage')).toHaveValue('');
});

test('keeps feedback after a network or email failure', async ({page}) => {
    await page.locator('#feedbackName').fill('Alex');
    await page.locator('#feedbackEmail').fill('alex@example.org');
    await page.locator('#feedbackMessage').fill('Simulate email failure');
    const send = page.getByRole('button',{name:'Send feedback'});
    await page.route('**/api/feedback', route => route.abort(), {times: 1});
    await send.click();
    await expect(page.locator('#feedbackStatus')).toContainText('Check your connection');
    await send.click();
    await expect(page.locator('#feedbackStatus')).toContainText('Feedback could not be sent');
    await expect(page.locator('#feedbackMessage')).toHaveValue('Simulate email failure');
    await expect(send).toBeEnabled();
});

test('retains and clears enquiry drafts and operates the FAQ', async ({page}) => {
    await page.locator('#contactName').fill('Alex');
    await page.locator('#contactEmail').fill('alex@example.org');
    await page.locator('#contactSubject').selectOption({index:1});
    await page.locator('#contactMessage').fill('Does the menu offer a vegetarian pizza?');
    await page.getByRole('button',{name:'Save message draft',exact:true}).click();
    await expect(page.locator('#contactStatus')).toContainText('Draft saved');
    await page.reload();
    await expect(page.locator('#contactName')).toHaveValue('Alex');
    await expect(page.locator('#contactMessage')).toHaveValue(/vegetarian/);
    await page.getByRole('button',{name:/clear.*draft/i}).click();
    await expect(page.locator('#contactName')).toHaveValue('');
    await expect(page.locator('#contactStatus')).toContainText('cleared');
    const faq = page.locator('#faq').getByRole('button',{name:/vegetarian/i});
    await faq.click();
    await expect(faq).toHaveAttribute('aria-expanded','true');
    await expect(page.locator('#faq2')).toBeVisible();
    await faq.click();
    await expect(page.locator('#faq2')).toBeHidden();
    await expect(page.locator('#reviews figure')).toHaveCount(3);
});
test('highlights the current section in gold in the top navigation', async ({page}) => {
    const active = page.locator('#navigation [aria-current="location"]');
    await expect(active).toHaveAttribute('href','#home');
    await page.locator('#reviews').evaluate(section=>section.scrollIntoView());
    await expect(active).toHaveAttribute('href','#reviews');
    await expect(active).toHaveCSS('color','rgb(223, 184, 115)');
    await page.locator('#reservations').evaluate(section=>section.scrollIntoView());
    await expect(active).toHaveAttribute('href','#reservations');
    await expect(active).toHaveCSS('background-color','rgb(223, 184, 115)');
    await page.locator('#backToTop').click();
    await expect(active).toHaveAttribute('href','#home');
});

test('animates the dish toward the cart and gives stationary feedback for reduced motion', async ({page}) => {
    await page.emulateMedia({reducedMotion:'no-preference'});
    const add = page.locator('.add-to-cart').first();
    await add.click();
    const flyer = page.locator('.cart-flight');
    await expect(flyer.locator('img')).toHaveAttribute('alt','Tomato Bruschetta');
    const animated = await flyer.evaluate(element => {
        const animation = element.getAnimations()[0];
        animation.pause();
        animation.currentTime = 0;
        const start = element.getBoundingClientRect();
        animation.currentTime = 480;
        const end = element.getBoundingClientRect();
        animation.finish();
        return end.top < start.top;
    });
    expect(animated).toBe(true);
    await expect(flyer).toHaveCount(0);
    await page.emulateMedia({reducedMotion:'reduce'});
    await add.click();
    const animationName = await flyer.evaluate(element=>getComputedStyle(element).animationName);
    expect(animationName).toBe('cart-added');
    await expect(flyer).toHaveCount(0);
    await expect(page.locator('#cartCount')).toHaveText('2');
});
