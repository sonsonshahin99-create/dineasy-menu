let revealObserver = null;
if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.documentElement.classList.add('motion-ready');
    revealObserver = new IntersectionObserver(entries => {
        entries.forEach(entry => entry.target.classList.toggle('is-visible', entry.isIntersecting));
    }, { rootMargin: '-24px 0px -24px 0px' });
}
function watchReveals(root = document) {
    if (revealObserver) root.querySelectorAll('.reveal').forEach(element => revealObserver.observe(element));
}

const categories = {
    'Appetizers': 'Small plates made for sharing.',
    'Main Courses': 'Classic pasta, risotto, seafood and grilled mains.',
    'Pizza': 'Italian-style pizzas with thoughtfully paired toppings.',
    'Desserts': 'A sweet ending to your meal.',
    'Drinks': 'Italian coffee, refreshing juices and alcohol-free coolers.'
};
const menuItems = document.getElementById('menuItems');
const searchInput = document.getElementById('searchInput');
const categoryButtons = document.getElementById('categoryButtons');
const resultCount = document.getElementById('resultCount');
const noResults = document.getElementById('noResults');
const dietFilter = document.getElementById('dietFilter');
let selectedCategory = 'All';
for (const category of ['All', ...Object.keys(categories)]) {
    const button = document.createElement('button');
    button.className = 'btn category-btn';
    button.type = 'button';
    button.dataset.category = category;
    button.textContent = category === 'All' ? 'All dishes' : category;
    button.addEventListener('click', () => selectCategory(category));
    categoryButtons.appendChild(button);
}
function makeCard(item) {
    const column = document.createElement('div');
    column.className = 'col-12 col-sm-6 col-lg-4 reveal';
    column.innerHTML = `<article class="card menu-card h-100"><div class="food-photo menu-photo"><img class="card-img-top" loading="lazy" width="640" height="440" alt=""></div><div class="card-body d-flex flex-column"><p class="menu-category mb-2"></p><h4 class="card-title"></h4><p class="card-text"></p><div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-auto"><p class="price mb-0"></p><button class="btn btn-sm btn-outline-dark add-to-cart" type="button">Add to cart</button></div></div></article>`;
    const photo = column.querySelector('.menu-photo');
    const image = photo.querySelector('img');
    if (item.image) {
        image.alt = item.name;
        image.addEventListener('error', () => photo.remove(), { once: true });
        image.src = item.image;
    } else {
        photo.remove();
    }
    column.querySelector('.menu-category').textContent = item.category;
    column.querySelector('.card-title').textContent = item.name;
    column.querySelector('.card-text').textContent = item.description;
    const labels = document.createElement('p');
    labels.className = 'dish-diets small mb-2';
    labels.textContent = item.dietary.join(' · ');
    labels.hidden = !item.dietary.length;
    column.querySelector('.price').textContent = '€' + item.price.toFixed(2);
    const addButton = column.querySelector('.add-to-cart');
    addButton.setAttribute('aria-label', 'Add ' + item.name + ' to cart');
    addButton.addEventListener('click', () => {
        if (changeCart(item.name, 1)) animateCartAddition(addButton, column.querySelector('img'));
    });
    const customizeButton = document.createElement('button');
    customizeButton.type = 'button';
    customizeButton.className = 'btn btn-sm btn-outline-secondary customize-dish';
    customizeButton.textContent = 'Customize';
    customizeButton.setAttribute('aria-label', 'Customize ' + item.name);
    customizeButton.addEventListener('click', () => openDish(item, customizeButton, column.querySelector('img')));
    addButton.before(customizeButton);
    column.querySelector('.card-text').after(labels);
    return column;
}

function displayMenu(items) {
    if (revealObserver) menuItems.querySelectorAll('.reveal').forEach(element => revealObserver.unobserve(element));
    menuItems.replaceChildren();
    for (const [category, description] of Object.entries(categories)) {
        const groupItems = items.filter(item => item.category === category);
        if (!groupItems.length) continue;
        const group = document.createElement('section');
        group.className = 'menu-group';
        const heading = document.createElement('div');
        heading.className = 'category-heading reveal';
        heading.innerHTML = '<h3></h3><p></p>';
        heading.querySelector('h3').textContent = category;
        heading.querySelector('p').textContent = description;
        const grid = document.createElement('div');
        grid.className = 'row g-4';
        groupItems.forEach(item => grid.appendChild(makeCard(item)));
        group.append(heading, grid);
        menuItems.appendChild(group);
    }
    resultCount.textContent = items.length + (items.length === 1 ? ' dish' : ' dishes') + ' found';
    noResults.classList.toggle('d-none', items.length !== 0);
    watchReveals(menuItems);
}
function searchableText(text) {
    return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

function filterMenu() {
    const search = searchableText(searchInput.value.trim());
    displayMenu(menu.filter(item => (selectedCategory === 'All' || item.category === selectedCategory) &&
        (!dietFilter.value || item.dietary?.includes(dietFilter.value)) &&
        searchableText(item.name + ' ' + item.category + ' ' + item.description).includes(search)));
}
function selectCategory(category) {
    selectedCategory = category;
    categoryButtons.querySelectorAll('button').forEach(button => {
        const active = button.dataset.category === category;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
    });
    filterMenu();
}
searchInput.addEventListener('input', filterMenu);
dietFilter.addEventListener('change', filterMenu);
document.getElementById('resetButton').addEventListener('click', () => {
    searchInput.value = dietFilter.value = '';
    selectCategory('All');
});
selectCategory('All');
watchReveals();

async function callApi(path, method = 'GET', data) {
    const options = {method};
    if (data !== undefined) {
        options.headers = {'Content-Type': 'application/json'};
        options.body = JSON.stringify(data);
    }
    const response = await fetch('/api/' + path, options);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'The server could not save your request.');
    return result;
}

const backendEnabled = document.documentElement.dataset.backend === 'enabled';
let remoteReservations = null;
let availabilityRequest = 0;
async function refreshAvailability(suggestTable = false) {
    if (!backendEnabled || !bookingDate.value) return;
    const request = ++availabilityRequest;
    const date = bookingDate.value;
    try {
        const result = await callApi('availability?date=' + encodeURIComponent(date));
        if (request !== availabilityRequest || date !== bookingDate.value) return;
        remoteReservations = result.reservations;
        updateFloorPlan(suggestTable);
    } catch {
        if (request === availabilityRequest) floorPlanStatus.textContent = 'Shared table availability is temporarily unavailable.';
    }
}

const RESERVATION_KEY = 'dineeasy.reservations.v2';
const CONTACT_KEY = 'dineeasy.contact.v2';
const reservationForm = document.getElementById('reservationForm');
const reservationStatus = document.getElementById('reservationStatus');
const bookingDate = document.getElementById('bookingDate');
const bookingTime = document.getElementById('bookingTime');
const partySize = document.getElementById('partySize');
const reservationList = document.getElementById('reservationList');
const restaurantClock = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});
function addCalendarDays(date, days) {
    return new Date(Date.parse(date + 'T00:00:00Z') + days * 86_400_000).toISOString().slice(0, 10);
}
function setDateBounds() {
    const [today] = restaurantClock.format(new Date()).split(' ');
    bookingDate.min = today;
    bookingDate.max = addCalendarDays(today, 90);
}
setDateBounds();
for (let hour=12; hour<=21; hour++) {
    for (const minute of [0,30]) {
        if (hour===21 && minute===30) continue;
        const value = String(hour).padStart(2,'0') + ':' + String(minute).padStart(2,'0');
        bookingTime.add(new Option(value,value));
    }
}
for (let i=1;i<=8;i++) partySize.add(new Option(i + (i===1?' guest':' guests'),String(i)));
function readStorage(key, fallback) {
    try { const value = localStorage.getItem(key); return value === null ? fallback : JSON.parse(value); }
    catch (error) { return fallback; }
}
function saveStorage(key, value) { localStorage.setItem(key,JSON.stringify(value)); }
function getReservations() { const data = readStorage(RESERVATION_KEY,[]); return Array.isArray(data) ? data.filter(r => r && typeof r.id === 'string' && typeof r.email === 'string') : []; }
function status(element,message,success) { element.textContent=message; element.className='mb-0 small '+(success?'text-success':'text-danger'); }
const tableCapacities = [2, 2, 4, 4, 6, 8];
const seatingMinutes = 60;

function timeInMinutes(time) {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
}

function tableStates(request, requests) {
    const start = timeInMinutes(request.time);
    const busyTables = requests.filter(saved =>
        saved.date === request.date && typeof saved.time === 'string' &&
        Math.abs(timeInMinutes(saved.time) - start) < seatingMinutes
    ).map(saved => saved.table);
    const requiredSeats = Math.ceil(Number(request.guests) / 2) * 2;
    return tableCapacities.map((capacity, index) => {
        if (busyTables.includes(index + 1)) return 'Booked';
        if (capacity < requiredSeats) return 'Too small';
        if (capacity > requiredSeats) return 'Too large';
        return 'Available';
    });
}

const floorTables = document.getElementById('floorTables');
const floorPlanStatus = document.getElementById('floorPlanStatus');
let selectedTable = 0;

const tableButtons = tableCapacities.map((capacity, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'floor-table seats-' + capacity;
    const chairs = '<span class="floor-chair"></span>'.repeat(capacity / 2);
    button.innerHTML = `
        <span class="floor-chairs" aria-hidden="true">${chairs}</span>
        <span class="table-surface">
            <span class="table-number visually-hidden"></span>
            <span class="table-capacity"></span>
        </span>
        <span class="floor-chairs" aria-hidden="true">${chairs}</span>
        <span class="table-state"></span>`;
    button.querySelector('.table-number').textContent = 'Table ' + (index + 1);
    button.querySelector('.table-capacity').textContent = capacity + ' seats';
    button.addEventListener('click', () => {
        selectedTable = index + 1;
        updateFloorPlan();
    });
    floorTables.appendChild(button);
    return button;
});

function updateFloorPlan(suggestTable = false) {
    const request = {date: bookingDate.value, time: bookingTime.value, guests: partySize.value};
    const hasDetails = Boolean(request.date && request.time && request.guests);
    const validSlot = hasDetails && bookingDate.validity.valid &&
        request.date + ' ' + request.time > restaurantClock.format(new Date());
    const states = validSlot ? tableStates(request, remoteReservations ?? getReservations()) : tableCapacities.map(() => '');
    if (states[selectedTable - 1] !== 'Available') selectedTable = 0;
    const firstAvailable = states.indexOf('Available') + 1;
    if (suggestTable && !selectedTable) selectedTable = firstAvailable;

    for (const [index, button] of tableButtons.entries()) {
        const selected = index + 1 === selectedTable;
        const state = states[index];
        button.disabled = state !== 'Available';
        button.setAttribute('aria-pressed', String(selected));
        button.querySelector('.table-state').textContent = selected ? 'Selected' : state;
    }

    let message = 'Choose a date, time and party size to see available tables.';
    if (hasDetails && !validSlot) message = 'Choose a future time within the next 90 days.';
    if (validSlot) {
        message = firstAvailable ? 'Select an available table on the floor plan.' : 'No tables fit your group at this time. Try a different slot.';
        if (selectedTable) message = 'Table ' + selectedTable + ' selected.';
    }
    floorPlanStatus.textContent = message;
}

for (const field of [bookingDate, bookingTime, partySize]) {
    field.addEventListener('change', () => {
        updateFloorPlan(true);
        if (field === bookingDate) refreshAvailability(true);
    });
}

function showReservations() {
    updateFloorPlan();
    reservationList.replaceChildren();
    const requests=getReservations();
    if (!requests.length) { const p=document.createElement('p'); p.className='small text-secondary mb-0'; p.textContent='No saved requests yet.'; reservationList.appendChild(p); return; }
    for (const request of requests) {
        const row=document.createElement('div'); row.className='request-row d-flex flex-wrap gap-2 justify-content-between align-items-center';
        const detail=document.createElement('div');
        const title=document.createElement('strong'); title.className='small'; title.textContent=request.date+' · '+request.time+' · '+request.guests+' guest(s)';
        const sub=document.createElement('div'); sub.className='small text-secondary'; sub.textContent=request.name + ' · ' + request.id + (request.table ? ' · Table ' + request.table : ' · Saved request');
        detail.append(title,sub);
        const remove=document.createElement('button'); remove.type='button'; remove.className='btn btn-sm btn-outline-danger'; remove.textContent='Remove';
        remove.addEventListener('click', async () => {
            remove.disabled = true;
            try {
                if (request.token) await callApi('reservations', 'DELETE', {id: request.id, token: request.token});
                saveStorage(RESERVATION_KEY, getReservations().filter(saved => saved.id !== request.id));
                await refreshAvailability();
                showReservations();
                status(reservationStatus, 'Reservation removed.', true);
            } catch {
                remove.disabled = false;
                status(reservationStatus, 'Unable to remove the reservation. Try again.', false);
            }
        });
        row.append(detail,remove); reservationList.appendChild(row);
    }
}
let savingReservation = false;
reservationForm.addEventListener('submit', async event => {
    event.preventDefault(); setDateBounds();
    if (savingReservation) return;
    if (!reservationForm.reportValidity()) return;
    const request=Object.fromEntries(new FormData(reservationForm));
    request.name=request.name.trim();
    if (!request.name) { status(reservationStatus,'Enter your full name.',false); return; }
    if (!request.date || !request.time || request.date + ' ' + request.time <= restaurantClock.format(new Date()) ||
        request.date > bookingDate.max) { status(reservationStatus,'Choose a future date and time within the next 90 days.',false); return; }
    const requests=getReservations();
    if (requests.some(r=>r.email.toLowerCase()===request.email.toLowerCase() && r.date===request.date && r.time===request.time)) { status(reservationStatus,'You already saved a request for this time with this email.',false); return; }
    request.table = selectedTable;
    if (!request.table) {
        status(reservationStatus, 'Choose an available table on the floor plan.', false);
        return;
    }
    if (tableStates(request, remoteReservations ?? requests)[request.table - 1] !== 'Available') {
        updateFloorPlan();
        status(reservationStatus, 'That table is no longer available. Choose another table or time.', false);
        return;
    }
    savingReservation = true;
    const submit = reservationForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    let connected = false;
    let emailNotice = '';
    try {
        connected = backendEnabled;
        if (connected) {
            const result = await callApi('reservations', 'POST', {...request, consent: true});
            request.id = result.id;
            request.token = result.token;
            if (result.emailSent === false) emailNotice = ' The confirmation email could not be sent.';
        } else {
            request.id = 'DE-' + (window.crypto?.randomUUID?.().slice(0, 8) ?? Date.now().toString(36)).toUpperCase();
        }
        try {
            saveStorage(RESERVATION_KEY, [request, ...getReservations()]);
        } catch (error) {
            if (!connected) throw error;
            await refreshAvailability();
            status(reservationStatus, 'Table reserved. Save reference ' + request.id + ' now, because this browser could not store it.' + emailNotice, true);
            return;
        }
    } catch (error) {
        await refreshAvailability();
        status(reservationStatus, connected ? error.message : 'Browser storage is unavailable or full. Your request was not saved.', false);
        return;
    } finally {
        savingReservation = false;
        submit.disabled = false;
    }
    reservationForm.reset();
    bookingDate.value = request.date;
    bookingTime.value = request.time;
    partySize.value = request.guests;
    showReservations();
    refreshAvailability();
    const message = connected ? 'Table reserved. Reference ' : 'Table saved on this device. Reference ';
    status(reservationStatus, message + request.id + '.' + emailNotice, true);
});
if (!bookingDate.value) bookingDate.value = addCalendarDays(bookingDate.min, 1);
if (!bookingTime.value) bookingTime.value = '19:00';
if (!partySize.value) partySize.value = '2';
updateFloorPlan(true);
showReservations();
refreshAvailability(true);

window.addEventListener('storage', event => {
    if (event.key === RESERVATION_KEY) showReservations();
});

const contactForm=document.getElementById('contactForm');
const contactStatus=document.getElementById('contactStatus');
const draft=readStorage(CONTACT_KEY,null);
if (draft && typeof draft==='object') for(const field of ['name','email','subject','message']) if(typeof draft[field]==='string') contactForm.elements[field].value=draft[field];
contactForm.addEventListener('submit',event=>{
    event.preventDefault(); if(!contactForm.reportValidity()) return;
    const message=Object.fromEntries(new FormData(contactForm));
    if(!message.name.trim() || !message.message.trim()) { status(contactStatus,'Enter your name and message.',false); return; }
    try { saveStorage(CONTACT_KEY,message); status(contactStatus,'Draft saved on this device. No message was sent.',true); }
    catch { status(contactStatus,'Browser storage unavailable. Your draft was not saved.',false); }
});
document.getElementById('clearContact').addEventListener('click',()=>{
    try { localStorage.removeItem(CONTACT_KEY); contactForm.reset(); status(contactStatus,'Saved draft cleared.',true); }
    catch { status(contactStatus,'Unable to clear the saved draft.',false); }
});
const feedbackForm = document.getElementById('feedbackForm');
const feedbackStatus = document.getElementById('feedbackStatus');
const feedbackSubmit = feedbackForm.querySelector('button');
const feedbackSpinner = document.getElementById('feedbackSpinner');
feedbackForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (feedbackSubmit.disabled || !feedbackForm.reportValidity()) return;
    if (!backendEnabled) {
        status(feedbackStatus, 'Open DineEasy through its server to send feedback.', false);
        return;
    }
    const feedback = Object.fromEntries(new FormData(feedbackForm));
    feedbackSubmit.disabled = true;
    feedbackSpinner.classList.remove('d-none');
    status(feedbackStatus, 'Sending feedback…', true);
    try {
        await callApi('feedback', 'POST', feedback);
        feedbackForm.reset();
        status(feedbackStatus, 'Thank you. Your feedback email was accepted for delivery.', true);
    } catch (error) {
        status(feedbackStatus, 'Unable to send feedback. ' + (error instanceof TypeError ? 'Check your connection and try again.' : error.message), false);
    } finally {
        feedbackSpinner.classList.add('d-none');
        feedbackSubmit.disabled = false;
    }
});
document.querySelectorAll('#navigation a').forEach(link=>link.addEventListener('click',()=>{
    const nav=document.getElementById('navigation'); if(nav.classList.contains('show') && window.bootstrap) bootstrap.Collapse.getOrCreateInstance(nav,{toggle:false}).hide();
}));

const CART_KEY = 'dineeasy.cart.v1';
const cart = new Map();
const dishesByName = new Map(menu.map(dish => [dish.name, dish]));
const dishDialog = document.getElementById('dishDialog');
const dishForm = document.getElementById('dishForm');
const dishPhoto = document.getElementById('dishDialogPhoto');
const dishChoices = document.getElementById('dishChoices');
const dishInstructions = document.getElementById('dishInstructions');
const dishStatus = document.getElementById('dishStatus');
const dishLess = document.getElementById('dishLess');
const dishMore = document.getElementById('dishMore');
const saveDish = document.getElementById('saveDish');
let dishEditor;

function optionGroup(title, name, values, required, selected) {
    const fieldset = document.createElement('fieldset');
    fieldset.className = 'dish-option-group';
    const legend = document.createElement('legend');
    legend.textContent = title;
    const hint = document.createElement('small');
    hint.textContent = required ? 'Choose one' : 'Optional';
    legend.append(hint);
    fieldset.append(legend);
    const grid = document.createElement('div');
    grid.className = 'dish-option-grid';
    for (const [value, cents] of values) {
        const label = document.createElement('label');
        label.className = 'dish-option';
        const input = document.createElement('input');
        Object.assign(input, {name, value, type: required ? 'radio' : 'checkbox', checked: selected.includes(value), required});
        label.append(input, document.createTextNode(value));
        if (cents) {
            const surcharge = document.createElement('small');
            surcharge.textContent = (cents > 0 ? '+' : '−') + formatPrice(Math.abs(cents));
            label.append(surcharge);
        }
        grid.append(label);
    }
    fieldset.append(grid);
    return fieldset;
}

function renderDishOptions(selection) {
    const {catalog} = dishEditor;
    dishChoices.replaceChildren();
    for (const {label, values} of catalog.groups) {
        const oldSize = label === 'Size' || label === 'Portion';
        const previous = selection?.choices?.[label] ?? (oldSize ? selection?.portion : undefined);
        const selected = values.some(([value]) => value === previous) ? previous : values[0][0];
        dishChoices.append(optionGroup(label, label, values, true, [selected]));
    }
    const extras = Object.entries(catalog.extras);
    if (extras.length) dishChoices.append(optionGroup('Add extras', 'extras', extras, false, selection?.extras ?? []));
    if (catalog.remove.length) dishChoices.append(optionGroup('Leave out', 'remove', catalog.remove.map(value => [value, 0]), false, selection?.remove ?? []));
    dishInstructions.value = selection?.instructions ?? '';
    updateDishPrice();
}

function updateDishPrice() {
    const {dish, catalog, quantity} = dishEditor;
    const fields = new FormData(dishForm);
    const choices = Object.fromEntries(catalog.groups.map(({label}) => [label, fields.get(label)]));
    const selection = catalog.legacy ? {portion: choices.Portion} : {choices};
    const priced = customization.price(dish, {...selection, extras: fields.getAll('extras'), remove: fields.getAll('remove'), instructions: dishInstructions.value});
    document.getElementById('dishQuantity').textContent = quantity;
    document.getElementById('dishPrice').textContent = priced ? formatPrice(priced.unitCents * quantity) : '';
    dishLess.disabled = quantity <= 1;
    dishMore.disabled = quantity >= 99;
    saveDish.disabled = !priced;
    dishStatus.textContent = priced ? '' : 'Some of these options cannot be combined. Review your selections.';
    document.getElementById('dishDiet').textContent = customization.dietaryFor(dish, priced?.selection).join(' · ');
    return priced;
}

function openDish(dish, trigger, image, item) {
    if (placingOrder) return;
    dishEditor = {dish, trigger, image, catalog: customization.catalog(dish, item?.selection), quantity: item?.quantity ?? 1, original: item};
    document.getElementById('dishDialogTitle').textContent = dish.name;
    document.getElementById('dishDialogDescription').textContent = dish.description;
    document.getElementById('dishBasePrice').textContent = 'Base price ' + formatPrice(Math.round(dish.price * 100));
    document.getElementById('saveDishLabel').textContent = item ? 'Save changes' : 'Add to Order';
    dishPhoto.alt = dish.name;
    dishPhoto.src = dish.image || 'assets/food-placeholder.svg';
    const cartDrawer = document.getElementById('menuCart');
    (item && cartDrawer.classList.contains('show') ? cartDrawer : document.body).append(dishDialog);
    renderDishOptions(item?.selection);
    dishDialog.showModal();
    dishDialog.querySelector('.dish-scroll').scrollTop = 0;
}

dishPhoto.addEventListener('error', () => {
    if (dishPhoto.getAttribute('src') !== 'assets/food-placeholder.svg') dishPhoto.src = 'assets/food-placeholder.svg';
});
dishForm.addEventListener('input', updateDishPrice);
dishLess.addEventListener('click', () => { dishEditor.quantity--; updateDishPrice(); });
dishMore.addEventListener('click', () => { dishEditor.quantity++; updateDishPrice(); });
document.getElementById('resetDish').addEventListener('click', () => {
    dishEditor.quantity = 1;
    dishEditor.catalog = customization.catalog(dishEditor.dish);
    renderDishOptions();
});
document.getElementById('closeDish').addEventListener('click', () => dishDialog.close());
dishDialog.addEventListener('keydown', event => { if (event.key === 'Escape') event.stopPropagation(); });
dishDialog.addEventListener('close', () => {
    const trigger = dishEditor?.trigger;
    (trigger?.isConnected ? trigger : cartItems.querySelector('.edit-dish'))?.focus();
});
dishForm.addEventListener('submit', event => {
    event.preventDefault();
    if (placingOrder) return;
    const priced = updateDishPrice();
    if (!priced) return;
    const {dish, trigger, image, quantity, original} = dishEditor;
    const key = cartKey(dish.name, priced.selection);
    const originalKey = original && cartKey(original.name, original.selection);
    const existing = cart.get(key);
    const count = quantity + (key === originalKey ? 0 : existing?.quantity ?? 0);
    if (count > 99 || (!original && !existing && cart.size >= menu.length)) {
        dishStatus.textContent = count > 99 ? 'You can order up to 99 portions for these choices.' : 'Your cart has the maximum number of distinct items.';
        return;
    }
    if (original) cart.delete(originalKey);
    cart.set(key, {name: dish.name, quantity: count, ...priced});
    dishDialog.close();
    orderStatus.classList.add('d-none');
    updateCart(dish.name + (original ? ' updated.' : ' added to your order.'));
    if (!original) animateCartAddition(trigger, image);
});
const cartItems = document.getElementById('cartItems');
const cartToggle = document.querySelector('[data-bs-target="#menuCart"]');
const cartStatus = document.getElementById('cartStatus');
const clearCart = document.getElementById('clearCart');
const orderStatus = document.getElementById('orderStatus');
const orderForm = document.getElementById('orderForm');
const orderReceipt = document.getElementById('orderReceipt');
const receiptToggle = document.getElementById('receiptToggle');
const receiptItems = document.getElementById('receiptItems');
const receiptDateFormat = new Intl.DateTimeFormat('en', {dateStyle: 'medium', timeStyle: 'short'});
let latestReceipt = null;

function loadCart() {
    const savedState = readStorage(CART_KEY, {});
    const quantities = savedState?.quantities ?? savedState;
    cart.clear();
    for (const item of menu) {
        const quantity = quantities?.[item.name];
        if (Number.isSafeInteger(quantity) && quantity > 0 && quantity <= 99) {
            cart.set(item.name, {name: item.name, quantity, ...customization.price(item)});
        }
    }
    if (Array.isArray(savedState?.customItems)) {
        for (const item of savedState.customItems) {
            const dish = dishesByName.get(item?.name);
            if (!dish || !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 99 || cart.size >= menu.length) continue;
            const priced = customization.price(dish, item.selection);
            if (priced?.selection) cart.set(cartKey(dish.name, priced.selection), {name: dish.name, quantity: item.quantity, ...priced});
        }
    }
    const receipt = savedState?.receipt;
    latestReceipt = receipt?.reference && Array.isArray(receipt.lines) ? receipt : null;
}

function formatPrice(cents) {
    return '€' + (cents / 100).toFixed(2);
}

function cartLines() {
    return Array.from(cart.values(), item => ({...item, lineCents: item.unitCents * item.quantity}));
}

function cartKey(name, selection) {
    return selection ? JSON.stringify([name, selection]) : name;
}

function updateCart(message) {
    try {
        const quantities = {};
        const customItems = [];
        for (const {name, quantity, selection} of cart.values()) {
            if (selection) customItems.push({name, quantity, selection});
            else quantities[name] = quantity;
        }
        saveStorage(CART_KEY, {quantities, customItems, receipt: latestReceipt});
    } catch {
        message += ' Cart changes are available until you close or reload this page.';
    }
    renderCart();
    cartStatus.textContent = message;
}

function changeCart(name, difference, selection) {
    if (placingOrder) return;
    orderStatus.classList.add('d-none');
    const key = cartKey(name, selection);
    const current = cart.get(key);
    if (!current && cart.size >= menu.length) {
        cartStatus.textContent = 'Your cart has the maximum number of distinct items.';
        return;
    }
    const quantity = (current?.quantity || 0) + difference;
    if (quantity > 99) {
        cartStatus.textContent = 'The maximum is 99 portions per dish.';
        return;
    }
    if (quantity > 0) cart.set(key, {name, quantity, ...customization.price(dishesByName.get(name), selection)});
    else cart.delete(key);
    updateCart(quantity > 0 ? name + ' quantity: ' + quantity + '.' : name + ' removed from your cart.');
    return true;
}

function animateCartAddition(button, image) {
    const start = button.getBoundingClientRect();
    const end = cartToggle.getBoundingClientRect();
    const x = start.left + start.width / 2;
    const y = start.top + start.height / 2;
    const flyer = document.createElement('span');
    flyer.className = 'cart-flight';
    flyer.setAttribute('aria-hidden', 'true');
    flyer.style.left = x + 'px';
    flyer.style.top = y + 'px';
    flyer.style.setProperty('--flight-x', end.left + end.width / 2 - x + 'px');
    flyer.style.setProperty('--flight-y', end.top + end.height / 2 - y + 'px');
    if (image) flyer.appendChild(image.cloneNode());
    else flyer.textContent = '+1';
    flyer.addEventListener('animationend', () => flyer.remove(), {once: true});
    document.body.appendChild(flyer);
}

function renderCart() {
    const focused = document.activeElement;
    const activeDish = focused.dataset?.dish;
    const activeAction = focused.dataset?.action;
    const wasClear = focused === clearCart;
    cartItems.replaceChildren();
    let count = 0;
    let totalCents = 0;
    for (const item of cartLines()) {
        const {quantity, lineCents} = item;
        totalCents += lineCents;
        count += quantity;

        const row = document.createElement('li');
        row.className = 'list-group-item px-0 py-3';
        row.innerHTML = '<div class="d-flex justify-content-between gap-3"><strong></strong><span class="line-total text-nowrap"></span></div><div class="d-flex align-items-center gap-2 mt-2"><button type="button" class="btn btn-sm btn-outline-secondary" data-action="decrease">−</button><span class="quantity"></span><button type="button" class="btn btn-sm btn-outline-secondary" data-action="increase">+</button><button type="button" class="btn btn-sm btn-link ms-auto" data-action="remove">Remove</button></div>';
        row.querySelector('strong').textContent = item.name;
        if (item.selection) {
            const summary = document.createElement('small');
            summary.className = 'd-block text-secondary';
            summary.textContent = customization.describe(item.selection);
            row.firstElementChild.after(summary);
        }
        row.querySelector('.line-total').textContent = formatPrice(lineCents);
        row.querySelector('.quantity').textContent = quantity;
        const [decrease, increase, remove] = row.querySelectorAll('button');
        decrease.dataset.dish = increase.dataset.dish = remove.dataset.dish = cartKey(item.name, item.selection);
        decrease.setAttribute('aria-label', 'Decrease quantity of ' + item.name);
        increase.setAttribute('aria-label', 'Increase quantity of ' + item.name);
        remove.setAttribute('aria-label', 'Remove ' + item.name);
        decrease.addEventListener('click', () => changeCart(item.name, -1, item.selection));
        increase.addEventListener('click', () => changeCart(item.name, 1, item.selection));
        remove.addEventListener('click', () => changeCart(item.name, -quantity, item.selection));
        const edit = document.createElement('button');
        edit.type = 'button';
        edit.className = 'btn btn-sm btn-outline-secondary edit-dish';
        edit.textContent = 'Edit';
        edit.setAttribute('aria-label', 'Edit ' + item.name);
        edit.dataset.dish = cartKey(item.name, item.selection);
        edit.dataset.action = 'edit';
        edit.addEventListener('click', () => openDish(dishesByName.get(item.name), edit, null, item));
        remove.before(edit);
        cartItems.appendChild(row);
    }
    document.getElementById('cartCount').textContent = count;
    cartToggle.setAttribute('aria-label', 'Cart, ' + count + (count === 1 ? ' item' : ' items'));
    document.getElementById('cartTotal').textContent = formatPrice(totalCents);
    document.getElementById('cartEmpty').classList.toggle('d-none', count > 0);
    document.getElementById('cartSummary').classList.toggle('d-none', count === 0);
    if (activeDish || wasClear) {
        const replacement = Array.from(cartItems.querySelectorAll('button')).find(button =>
            button.dataset.dish === activeDish && button.dataset.action === activeAction
        );
        (replacement || cartItems.querySelector('button') || document.querySelector('#menuCart .btn-close')).focus();
    }
}

clearCart.addEventListener('click', () => {
    if (placingOrder) return;
    cart.clear();
    orderStatus.classList.add('d-none');
    updateCart('Cart cleared.');
});
function showReceipt(receipt) {
    orderReceipt.classList.toggle('d-none', !receipt);
    const message = document.getElementById('receiptMessage');
    message.classList.toggle('d-none', !receipt);
    if (!receipt) return;
    message.textContent = receipt.type === 'Takeaway'
        ? 'Your order has been placed! Please proceed to reception to complete your payment and collect your order when it is ready.'
        : 'Your order has been placed! Please remain at your table. Your food will be served shortly.';
    document.getElementById('receiptReference').textContent = receipt.reference;
    const date = new Date(receipt.createdAt);
    document.getElementById('receiptDate').textContent = Number.isFinite(date.getTime()) ? receiptDateFormat.format(date) : '';
    document.getElementById('receiptName').textContent = receipt.name;
    document.getElementById('receiptType').textContent = receipt.type;
    document.getElementById('receiptNotes').textContent = receipt.notes;
    document.getElementById('receiptNotesRow').classList.toggle('d-none', !receipt.notes);
    document.getElementById('receiptTotal').textContent = formatPrice(receipt.totalCents);
    receiptItems.replaceChildren();
    for (const line of receipt.lines) {
        const row = document.createElement('tr');
        const itemCell = row.insertCell();
        const unitPrice = document.createElement('small');
        unitPrice.textContent = formatPrice(line.unitCents) + ' each';
        itemCell.append(line.name, unitPrice);
        if (line.selection) {
            const summary = document.createElement('small');
            summary.textContent = customization.describe(line.selection);
            itemCell.append(summary);
        }
        row.insertCell().textContent = line.quantity;
        row.insertCell().textContent = formatPrice(line.lineCents);
        receiptItems.appendChild(row);
    }
}

let placingOrder = false;
let pendingOrder = null;
orderForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (placingOrder || !cart.size || !orderForm.reportValidity()) return;
    const name = orderForm.elements.name.value.trim();
    if (!name) {
        status(orderStatus, 'Enter a name for the order.', false);
        orderForm.elements.name.focus();
        return;
    }
    const lines = cartLines();
    const reference = window.crypto?.randomUUID?.().slice(0, 8) ?? Date.now().toString(36);
    let receipt = {
        reference: 'DE-' + reference.toUpperCase(),
        createdAt: new Date().toISOString(),
        name,
        type: orderForm.elements.type.value,
        notes: orderForm.elements.notes.value.trim(),
        lines,
        totalCents: lines.reduce((total, line) => total + line.lineCents, 0)
    };
    placingOrder = true;
    const submit = document.getElementById('placeOrder');
    submit.disabled = true;
    let connected = false;
    let storedLocally = true;
    try {
        connected = backendEnabled;
        if (connected) {
            const order = {
                name, type: receipt.type, notes: receipt.notes,
                items: lines.map(({name, quantity, selection}) => ({name, quantity, selection}))
            };
            const contents = JSON.stringify(order);
            if (pendingOrder?.contents !== contents) {
                const requestId = window.crypto?.randomUUID?.() ??
                    Date.now().toString(36) + Math.random().toString(36).slice(2);
                pendingOrder = {contents, requestId};
            }
            receipt = await callApi('orders', 'POST', {...order, requestId: pendingOrder.requestId});
        }
        try {
            saveStorage(CART_KEY, {quantities: {}, receipt});
        } catch (error) {
            if (!connected) throw error;
            storedLocally = false;
        }
    } catch (error) {
        status(orderStatus, connected ? error.message : 'Your order could not be saved. Your cart is still available.', false);
        orderStatus.focus();
        return;
    } finally {
        placingOrder = false;
        submit.disabled = false;
    }
    pendingOrder = null;
    latestReceipt = receipt;
    cart.clear();
    orderForm.reset();
    renderCart();
    showReceipt(latestReceipt);
    orderReceipt.open = true;
    receiptToggle.focus();
    const destination = connected ? ' saved to the order database.' : ' saved on this device.';
    const storageNote = storedLocally ? '' : ' This browser could not retain a copy of the receipt.';
    status(orderStatus, 'Order ' + receipt.reference + destination + storageNote, true);
});

loadCart();
renderCart();
showReceipt(latestReceipt);

window.addEventListener('storage', event => {
    if (event.key !== CART_KEY) return;
    loadCart();
    renderCart();
    showReceipt(latestReceipt);
});

const backToTop = document.getElementById('backToTop');
const sectionLinks = [...document.querySelectorAll('#navigation a[href^="#"]')];
const pageSections = [...document.querySelectorAll('main section[id]')];
const siteHeader = document.querySelector('.site-header');

function updateScrollState() {
    backToTop.hidden = window.scrollY < 400;
    const marker = Math.max(siteHeader.getBoundingClientRect().bottom + 24, window.innerHeight / 4);
    const section = pageSections.findLast(item => item.getBoundingClientRect().top <= marker);
    const activeLink = '#' + (section?.id ?? 'home');
    for (const link of sectionLinks) {
        if (link.hash === activeLink) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
    }
}
window.addEventListener('scroll', updateScrollState, {passive: true});
window.addEventListener('pageshow', updateScrollState);
window.addEventListener('resize', updateScrollState);
updateScrollState();
