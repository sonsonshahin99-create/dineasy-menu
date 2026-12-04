import { readFileSync } from 'node:fs';
import { Script, createContext } from 'node:vm';
import { URL as FileURL } from 'node:url';
import { afterEach, expect, test, vi } from 'vitest';

const menuFile = new FileURL('../../menu.js', import.meta.url);
const menuContext = createContext({});
new Script(readFileSync(menuFile, 'utf8'), {filename:menuFile.href}).runInContext(menuContext);
const dishes = new Script('menu').runInContext(menuContext);
const customizationFile = new FileURL('../../customization.js', import.meta.url);
new Script(readFileSync(customizationFile, 'utf8'), {filename:customizationFile.href}).runInContext(menuContext);
const options = new Script('customization').runInContext(menuContext);
const html = readFileSync(new FileURL('../../index.html', import.meta.url), 'utf8');
const R = 'dineeasy.reservations.v2';
const C = 'dineeasy.contact.v2';
const O = 'dineeasy.cart.v1';
const first = dishes[0].name;
const date = '2027-01-03';
const id = value => document.getElementById(value);
const query = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const click = selector => query(selector).click();
const text = element => id(element).textContent;
const submit = key => id(key).dispatchEvent(new Event('submit', {bubbles:true,cancelable:true}));
const changed = (key, value, type = 'change') => {
    id(key).value = value;
    id(key).dispatchEvent(new Event(type, {bubbles:true}));
};
const set = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const get = key => JSON.parse(localStorage.getItem(key));
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
const storage = key => window.dispatchEvent(new StorageEvent('storage', {key}));
const response = (data, ok = true) => ({ok, json: async () => data});
const saved = {id:'DE-OLD',email:'other@example.org',name:'Morgan',date,time:'19:00',guests:2,table:1};
const receipt = {reference:'DE-ORDER',createdAt:'2027-01-02T18:00:00Z',name:'Alex',type:'Dine in',notes:'',totalCents:650,lines:[{name:first,quantity:1,unitCents:650,lineCents:650}]};
let controller;

test('filters overlapping demonstration diets together with search and category', async () => {
    await start();
    expect(all('.menu-card')[0].querySelector('.dish-diets').textContent).toMatch(/Vegan.*Vegetarian.*Halal/);
    changed('dietFilter', 'Vegan');
    expect(text('resultCount')).toBe('15 dishes found');
    click('[data-category="Pizza"]');
    expect(text('resultCount')).toBe('1 dish found');
    changed('searchInput', 'mint', 'input');
    expect(text('resultCount')).toBe('0 dishes found');
    click('#resetButton');
    expect(text('resultCount')).toBe('50 dishes found');
});

test('prices customization, keeps variants separate, and preserves selections when editing', async () => {
    await start();
    const card = all('.menu-card').find(item => item.querySelector('h4').textContent === 'Margherita');
    card.querySelector('.add-to-cart').click();
    card.querySelector('.customize-dish').click();
    const form = id('dishForm');
    const edit = () => form.dispatchEvent(new Event('input'));
    const extra = value => form.querySelector('[name="extras"][value="' + value + '"]');
    const remove = value => form.querySelector('[name="remove"][value="' + value + '"]');
    extra('Mozzarella').checked = remove('Mozzarella').checked = true;
    edit();
    expect(id('saveDish').disabled).toBe(true);
    submit('dishForm');
    expect(text('cartCount')).toBe('1');
    extra('Mozzarella').checked = remove('Mozzarella').checked = false;
    extra('Olives').checked = remove('Basil').checked = true;
    form.querySelector('[name="Size"][value="Large"]').checked = true;
    id('dishInstructions').value = 'Well done';
    id('dishMore').click();
    const regular = dishes.find(item => item.name === 'Margherita').price;
    expect(text('dishPrice')).toBe('€' + ((regular + 4) * 2).toFixed(2));
    submit('dishForm');
    expect(all('#cartItems li')).toHaveLength(2);
    expect(get(O).customItems[0].quantity).toBe(2);
    storage(O);
    id('menuCart').classList.add('show');
    all('.edit-dish')[1].click();
    expect(id('dishDialog').parentElement).toBe(id('menuCart'));
    expect(extra('Olives').checked).toBe(true);
    expect(remove('Basil').checked).toBe(true);
    expect(id('dishInstructions').value).toBe('Well done');
    expect(text('dishQuantity')).toBe('2');
    id('dishLess').click();
    submit('dishForm');
    id('dishDialog').dispatchEvent(new Event('close'));
    expect(document.activeElement.classList.contains('edit-dish')).toBe(true);
    expect(get(O).customItems[0].quantity).toBe(1);
    buyer();
    submit('orderForm');
    expect(text('receiptItems')).toMatch(/Size: Large.*Extra: Olives.*Without: Basil.*Well done/);
    expect(get(O).receipt.lines).toHaveLength(2);
});

test('closes the editor and handles missing and broken dish photos', async () => {
    await start({images:false});
    const buttons = all('.customize-dish');
    const dialog = id('dishDialog');
    const photo = id('dishDialogPhoto');
    const fallback = 'assets/food-placeholder.svg';
    const keydown = vi.fn();
    document.body.addEventListener('keydown', keydown, {once:true});
    buttons[0].click();
    expect(photo.getAttribute('src')).toBe(fallback);
    photo.dispatchEvent(new Event('error'));
    expect(photo.getAttribute('src')).toBe(fallback);
    dialog.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true}));
    expect(keydown).not.toHaveBeenCalled();
    dialog.dispatchEvent(new KeyboardEvent('keydown', {key:'Tab', bubbles:true}));
    expect(keydown).toHaveBeenCalledTimes(1);
    id('closeDish').click();
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(buttons[0]);
    buttons[1].click();
    expect(photo.getAttribute('src')).toBe(dishes[1].image);
    photo.dispatchEvent(new Event('error'));
    expect(photo.getAttribute('src')).toBe(fallback);
});

test('restores a legacy no-extras editor and skips malformed saved variants', async () => {
    const valid = {name:'Espresso',quantity:1,selection:{portion:'Regular',instructions:'No saucer'}};
    await start({before:() => set(O, {customItems:[
        null, {name:'Unknown', quantity:1}, {...valid, quantity:'2'}, {...valid, quantity:0},
        {...valid, quantity:100}, {...valid, selection:{}}, valid
    ]})});
    expect(text('cartCount')).toBe('1');
    click('[aria-label="Edit Espresso"]');
    expect(id('dishForm').querySelector('[name="extras"]')).toBeNull();
    expect(id('dishInstructions').value).toBe('No saucer');
});

test('rejects additions beyond the distinct-item and per-variant limits', async () => {
    await start({before:() => set(O, {quantities:Object.fromEntries(dishes.slice(1).map(dish => [dish.name,1])),
        customItems:[{name:first,quantity:99,selection:{choices:{}}},{name:first,quantity:1,selection:{choices:{},instructions:'Ignored'}}]
    })});
    expect(all('#cartItems li')).toHaveLength(50);
    expect(text('cartItems')).not.toContain('Ignored');
    click('.add-to-cart');
    expect(text('cartStatus')).toContain('maximum number of distinct items');
    click('.customize-dish');
    submit('dishForm');
    expect(text('dishStatus')).toContain('up to 99 portions');
    id('dishInstructions').value = 'New variant';
    submit('dishForm');
    expect(text('dishStatus')).toContain('maximum number of distinct items');
    expect(id('dishDialog').open).toBe(true);
    expect(all('#cartItems li')).toHaveLength(50);
});

test('resets the editor and updates dietary badges when choosing a plant milk', async () => {
    await start();
    click('[aria-label="Customize Cappuccino"]');
    expect(text('dishDiet')).not.toContain('Vegan');
    id('dishForm').querySelector('[name="Milk"][value="Oat"]').checked = true;
    id('dishForm').dispatchEvent(new Event('input'));
    expect(text('dishDiet')).toContain('Vegan');
    id('dishMore').click();
    id('resetDish').click();
    expect(text('dishQuantity')).toBe('1');
    expect(id('dishForm').querySelector('[name="Milk"][value="Whole"]').checked).toBe(true);
    expect(text('dishDiet')).not.toContain('Vegan');
});

test('preserves the choices and pricing of a cart saved before the editor redesign', async () => {
    const selection = {portion:'Large', extras:['Mushrooms'], remove:['Oregano'], instructions:'Crisp base'};
    await start({before:() => set(O, {quantities:{}, customItems:[{name:'Marinara', quantity:1, selection}]})});
    const total = text('cartTotal');
    click('[aria-label="Edit Marinara"]');
    expect(id('dishInstructions').value).toBe('Crisp base');
    expect(query('#dishForm [name="extras"][value="Mushrooms"]').checked).toBe(true);
    expect(query('#dishForm [name="remove"][value="Oregano"]').checked).toBe(true);
    expect(text('dishPrice')).toBe(total);
    submit('dishForm');
    expect(get(O).customItems[0].selection).toEqual(selection);
    expect(text('cartTotal')).toBe(total);
});

function feedbackFields() {
    id('feedbackName').value = 'Alex';
    id('feedbackEmail').value = 'alex@example.org';
    id('feedbackRating').value = '5';
    id('feedbackMessage').value = 'Lovely dinner';
}

test('requires valid feedback fields and a connection to the DineEasy server', async () => {
    await start();
    submit('feedbackForm');
    expect(text('feedbackStatus')).toBe('');
    feedbackFields();
    submit('feedbackForm');
    expect(text('feedbackStatus')).toContain('through its server');
});

test('shows feedback progress, prevents concurrent sends and clears the form on acceptance', async () => {
    let accept;
    const fetcher = vi.fn(url => url.endsWith('/feedback')
        ? new Promise(resolve => { accept = resolve; })
        : Promise.resolve(response({reservations: []})));
    await start({remote: true, fetcher});
    feedbackFields();
    submit('feedbackForm');
    submit('feedbackForm');
    const button = query('#feedbackForm button');
    expect(button.disabled).toBe(true);
    expect(id('feedbackSpinner').classList.contains('d-none')).toBe(false);
    const posts = fetcher.mock.calls.filter(([url]) => url.endsWith('/feedback'));
    expect(posts).toHaveLength(1);
    expect(JSON.parse(posts[0][1].body)).toMatchObject({name:'Alex', email:'alex@example.org', rating:'5', message:'Lovely dinner'});
    accept(response({}));
    await tick();
    expect(text('feedbackStatus')).toContain('accepted for delivery');
    expect(id('feedbackMessage').value).toBe('');
    expect(button.disabled).toBe(false);
    expect(id('feedbackSpinner').classList.contains('d-none')).toBe(true);
});

test('keeps feedback available for retry after SMTP and network failures', async () => {
    const fetcher = vi.fn(async () => response({reservations: []}));
    await start({remote: true, fetcher});
    feedbackFields();
    fetcher.mockResolvedValueOnce(response({error: 'Please try again.'}, false));
    submit('feedbackForm');
    await tick();
    expect(text('feedbackStatus')).toContain('Please try again.');
    fetcher.mockRejectedValueOnce(new TypeError('Network down'));
    submit('feedbackForm');
    await tick();
    expect(text('feedbackStatus')).toContain('Check your connection');
    expect(id('feedbackMessage').value).toBe('Lovely dinner');
    expect(query('#feedbackForm button').disabled).toBe(false);
});

async function start({remote = false, before, images = true, motion = 'on', fetcher} = {}) {
    vi.resetModules();
    vi.useFakeTimers({toFake:['Date']});
    vi.setSystemTime(new Date(2027,0,2,18));
    const page = new DOMParser().parseFromString(html, 'text/html');
    document.head.innerHTML = page.head.innerHTML;
    document.body.innerHTML = page.body.innerHTML;
    // jsdom models the open attribute but leaves the native modal methods to browsers.
    const dialog = id('dishDialog');
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = () => {
        dialog.open = false;
        dialog.dispatchEvent(new Event('close'));
    };
    document.documentElement.dataset.backend = remote ? 'enabled' : '';
    document.documentElement.classList.remove('motion-ready');
    // Node also exposes localStorage. Use the storage for this jsdom origin.
    vi.stubGlobal('localStorage', jsdom.window.localStorage);
    localStorage.clear();
    vi.stubGlobal('scrollY', 0);
    vi.stubGlobal('customization', options);
    vi.stubGlobal('menu', images ? dishes : dishes.map((dish, index) => index ? dish : {...dish,image:null}));
    if (motion !== 'absent') {
        vi.stubGlobal('matchMedia', vi.fn(() => ({matches:motion === 'reduced'})));
        vi.stubGlobal('IntersectionObserver', class {
            constructor(callback) {
                controller = {callback, observe:vi.fn(), unobserve:vi.fn()};
                Object.assign(this,controller);
            }
        });
    } else {
        Reflect.deleteProperty(window, 'IntersectionObserver');
    }
    vi.stubGlobal('fetch', fetcher ?? vi.fn(async () => response({reservations:[]})));
    before?.();
    await import('../../script.js');
    await tick();
}

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    // Replace the jsdom window event subscriptions between independent page loads.
    if (windowListeners.length) {
        for (const [type, listener] of windowListeners.splice(0)) window.removeEventListener(type,listener);
    }
});
const windowListeners = [];
const addListener = window.addEventListener.bind(window);
window.addEventListener = (name, listener, options) => {
    windowListeners.push([name,listener]);
    return addListener(name,listener,options);
};

function guest(name = 'Alex', email = 'alex@example.org') {
    id('guestName').value = name;
    id('guestEmail').value = email;
    id('reservationConsent').checked = true;
}
function buyer(name = 'Alex') { id('orderName').value = name; }
function draft(name = 'Alex', message = 'Private event enquiry') {
    id('contactName').value = name;
    id('contactEmail').value = 'alex@example.org';
    id('contactSubject').selectedIndex = 1;
    id('contactMessage').value = message;
}
function failStorage(method = 'setItem') {
    return vi.spyOn(Storage.prototype,method).mockImplementation(() => { throw Error('Storage disabled'); });
}

test('loads all categories, searches accents, resets filters, and handles absent and failed images', async () => {
    await start({images:false});
    expect(all('.menu-card')).toHaveLength(50);
    expect(all('.category-heading h3').map(el=>el.textContent)).toEqual(['Appetizers','Main Courses','Pizza','Desserts','Drinks']);
    expect(all('.menu-group').every(group=>group.querySelectorAll('.menu-card').length===10)).toBe(true);
    expect(all('.menu-photo')).toHaveLength(49);
    const image = query('.menu-photo img');
    expect(image.alt).toBe('Rosemary Focaccia');
    const card = image.closest('.menu-card');
    image.dispatchEvent(new Event('error'));
    expect(card.querySelector('img')).toBeNull();
    expect(card.textContent).toContain('Rosemary Focaccia');
    for (const category of ['Appetizers','Main Courses','Pizza','Desserts','Drinks']) {
        click('[data-category="'+category+'"]');
        expect(all('.menu-card')).toHaveLength(10);
        expect(query('[data-category="'+category+'"]').getAttribute('aria-pressed')).toBe('true');
    }
    changed('searchInput','  CAFFE  ','input');
    expect(text('resultCount')).toBe('1 dish found');
    expect(query('.card-title').textContent).toContain('Latte');
    changed('searchInput','xqqq','input');
    expect(id('noResults').classList.contains('d-none')).toBe(false);
    click('#resetButton');
    expect(text('resultCount')).toBe('50 dishes found');
    expect(controller.unobserve).toHaveBeenCalled();
    expect(controller.observe).toHaveBeenCalled();
    const target = query('.reveal');
    controller.callback([{target,isIntersecting:true}]);
    expect(target.classList.contains('is-visible')).toBe(true);
    controller.callback([{target,isIntersecting:false}]);
    expect(target.classList.contains('is-visible')).toBe(false);
});

test.each(['reduced','absent'])('preserves visible content without animation when %s', async motion => {
    await start({motion});
    expect(document.documentElement.classList.contains('motion-ready')).toBe(false);
    expect(all('.menu-card')).toHaveLength(50);
});

test('handles collapsed mobile navigation and the floating back-to-top link', async () => {
    await start();
    const getOrCreateInstance = vi.fn(() => ({hide}));
    const hide = vi.fn();
    click('#navigation a');
    id('navigation').classList.add('show');
    click('#navigation a');
    expect(hide).not.toHaveBeenCalled();
    vi.stubGlobal('bootstrap',{Collapse:{getOrCreateInstance}});
    click('#navigation a');
    expect(getOrCreateInstance).toHaveBeenCalledWith(id('navigation'),{toggle:false});
    expect(hide).toHaveBeenCalledOnce();
    expect(id('backToTop').hidden).toBe(true);
    window.scrollY = 400;
    window.dispatchEvent(new Event('scroll'));
    expect(id('backToTop').hidden).toBe(false);
    window.scrollY = 0;
    window.dispatchEvent(new Event('pageshow'));
    expect(id('backToTop').hidden).toBe(true);
});

test('restores, saves, validates and clears a contact draft, including storage errors', async () => {
    await start({before:()=>set(C,{name:'Saved',email:'saved@example.org',subject:42,message:'Draft'})});
    expect(id('contactName').value).toBe('Saved');
    expect(id('contactMessage').value).toBe('Draft');
    expect(id('contactSubject').value).toBe('');
    submit('contactForm');
    expect(text('contactStatus')).toBe('');
    draft('   ');
    submit('contactForm');
    expect(text('contactStatus')).toMatch(/Enter your name/);
    draft('Alex',' ');
    submit('contactForm');
    expect(text('contactStatus')).toMatch(/Enter your name/);
    draft();
    let failure = failStorage();
    submit('contactForm');
    expect(text('contactStatus')).toMatch(/unavailable/);
    failure.mockRestore();
    submit('contactForm');
    expect(get(C).message).toBe('Private event enquiry');
    expect(text('contactStatus')).toMatch(/Draft saved/);
    failure = failStorage('removeItem');
    click('#clearContact');
    expect(text('contactStatus')).toMatch(/Unable/);
    failure.mockRestore();
    click('#clearContact');
    expect(get(C)).toBeNull();
    expect(id('contactName').value).toBe('');
});

test('uses the Budapest calendar at the UTC date boundary', async () => {
    await start({before: () => vi.setSystemTime(new Date('2027-01-02T23:15:00Z'))});
    expect(id('bookingDate').min).toBe('2027-01-03');
    expect(id('bookingDate').max).toBe('2027-04-03');
    expect(id('bookingDate').value).toBe('2027-01-04');
});

test('creates a local reservation, validates fields, rejects duplicates, and releases the table', async () => {
    await start();
    expect(id('bookingDate').value).toBe(date);
    expect(all('.floor-table')).toHaveLength(6);
    expect(all('.floor-table').map(table=>table.querySelectorAll('.floor-chair').length)).toEqual([2,2,4,4,6,8]);
    expect(all('#bookingTime option')).toHaveLength(20);
    submit('reservationForm');
    expect(text('reservationStatus')).toBe('');
    guest('   ');
    submit('reservationForm');
    expect(text('reservationStatus')).toMatch(/full name/);
    guest();
    changed('bookingDate','2027-01-02');
    changed('bookingTime','12:00');
    submit('reservationForm');
    expect(text('reservationStatus')).toMatch(/future date/);
    changed('bookingDate',date);
    changed('bookingTime','19:00');
    const failure = failStorage();
    submit('reservationForm');
    await tick();
    expect(text('reservationStatus')).toMatch(/storage is unavailable/);
    failure.mockRestore();
    submit('reservationForm');
    await tick();
    expect(get(R)[0]).toMatchObject({name:'Alex',table:1,date});
    expect(text('reservationList')).toContain('Alex');
    all('.floor-table')[1].click();
    guest('Alex','ALEX@example.org');
    submit('reservationForm');
    expect(text('reservationStatus')).toMatch(/already saved/);
    const cannotRemove = failStorage();
    click('#reservationList button');
    await tick();
    expect(text('reservationStatus')).toMatch(/Unable/);
    cannotRemove.mockRestore();
    click('#reservationList button');
    await tick();
    expect(get(R)).toEqual([]);
    expect(all('.floor-table')[0].disabled).toBe(false);
});

test('handles changed availability and legacy or invalid reservation records', async () => {
    await start({before:()=>set(R,[
        null, {id:123,email:'bad'}, {id:'wrong',email:5},
        {...saved,table:undefined,time:undefined}, {...saved,id:'next',date:'2027-01-04'}, {...saved,id:'later',time:'20:00'}
    ])});
    expect(text('reservationList')).toContain('Saved request');
    expect(all('.request-row')).toHaveLength(3);
    guest();
    set(R,[saved]);
    submit('reservationForm');
    expect(text('reservationStatus')).toMatch(/no longer available/);
    storage(R);
    expect(all('.floor-table')[0].disabled).toBe(true);
    submit('reservationForm');
    expect(text('reservationStatus')).toMatch(/Choose an available table/);
    changed('partySize','8');
    expect(all('.floor-table')[1].textContent).toContain('Too small');
    changed('bookingDate','');
    expect(text('floorPlanStatus')).toMatch(/Choose a date/);
    changed('bookingDate','2027-12-01');
    expect(text('floorPlanStatus')).toMatch(/future time/);
    changed('bookingDate',date);
    set(R,[{...saved,table:6}]);
    storage(R);
    expect(text('floorPlanStatus')).toMatch(/No tables/);
    set(R,{wrong:true});
    storage(R);
    expect(text('reservationList')).toMatch(/No saved/);
});

test('survives malformed JSON and browsers without randomUUID', async () => {
    await start({before:()=>{
        localStorage.setItem(R,'bad JSON');
        set(O,null);
        set(C,'old invalid draft');
        vi.stubGlobal('crypto', {});
    }});
    guest();
    submit('reservationForm');
    await tick();
    expect(get(R)[0].id).toMatch(/^DE-[A-Z0-9]+$/);
    click('.add-to-cart');
    buyer();
    submit('orderForm');
    expect(text('receiptReference')).toMatch(/^DE-[A-Z0-9]+$/);
});

test('updates cart quantities, restores focus, syncs storage, and rejects quantities beyond 99', async () => {
    await start({before:()=>set(O,{[first]:99,[dishes[1].name]:0,[dishes[2].name]:100,[dishes[3].name]:'2'})});
    expect(text('cartCount')).toBe('99');
    click('.add-to-cart');
    expect(text('cartStatus')).toMatch(/maximum/);
    expect(query('.cart-flight')).toBeNull();
    set(O,{quantities:{[first]:1,[dishes[1].name]:1},receipt:{reference:'old',createdAt:'invalid',notes:'',totalCents:0,lines:[]}});
    storage(O);
    expect(text('receiptDate')).toBe('');
    const increase = query('#cartItems [data-action="increase"]');
    increase.focus();
    increase.click();
    expect(document.activeElement.dataset.action).toBe('increase');
    expect(text('cartCount')).toBe('3');
    click('#cartItems [data-action="decrease"]');
    expect(text('cartCount')).toBe('2');
    const remove = query('#cartItems [data-action="remove"]');
    remove.focus();
    remove.click();
    expect(document.activeElement.closest('li').textContent).toContain(dishes[1].name);
    id('clearCart').focus();
    id('clearCart').click();
    expect(document.activeElement).toBe(query('#menuCart .btn-close'));
    expect(text('cartCount')).toBe('0');
    const failure = failStorage();
    click('.add-to-cart');
    expect(text('cartCount')).toBe('1');
    expect(text('cartStatus')).toMatch(/close or reload/);
    failure.mockRestore();
});

test('checks out locally, retains cart on failure and restores itemized receipt from storage', async () => {
    await start();
    submit('orderForm');
    click('.add-to-cart');
    click('.add-to-cart');
    submit('orderForm');
    expect(text('orderStatus')).toBe('');
    buyer('   ');
    submit('orderForm');
    expect(text('orderStatus')).toMatch(/Enter a name/);
    buyer();
    const failure = failStorage();
    submit('orderForm');
    expect(text('orderStatus')).toMatch(/still available/);
    expect(text('cartCount')).toBe('2');
    failure.mockRestore();
    id('orderType').value = 'Takeaway';
    id('orderNotes').value = ' No cutlery ';
    submit('orderForm');
    expect(get(O).receipt).toMatchObject({name:'Alex',type:'Takeaway',notes:'No cutlery',totalCents:1300});
    expect(text('cartCount')).toBe('0');
    expect(id('orderReceipt').open).toBe(true);
    expect(text('receiptItems')).toContain(first);
    expect(text('receiptTotal')).toBe('€13.00');
    storage(O);
    expect(text('receiptNotes')).toBe('No cutlery');
    expect(text('receiptMessage')).toContain('Please proceed to reception');
});

test('uses backend availability, creates and removes a shared reservation, and handles API errors', async () => {
    let fail = false;
    let emailSent = false;
    const fetcher = vi.fn(async (url, options)=>{
        if (url.includes('availability')) return response({reservations:[]});
        if (fail) return response({error:'Reservation conflict'},false);
        if (options.method==='DELETE') return response({});
        return response({id:'DE-REMOTE',token:'secret',emailSent});
    });
    await start({remote:true,fetcher});
    guest();
    fail = true;
    submit('reservationForm');
    await tick();
    expect(text('reservationStatus')).toBe('Reservation conflict');
    fail = false;
    submit('reservationForm');
    submit('reservationForm');
    await tick();
    expect(get(R)[0].token).toBe('secret');
    expect(text('reservationStatus')).toMatch(/Table reserved/);
    expect(text('reservationStatus')).toContain('The confirmation email could not be sent.');
    click('#reservationList button');
    await tick();
    expect(fetcher).toHaveBeenCalledWith('/api/reservations',expect.objectContaining({method:'DELETE',body:JSON.stringify({id:'DE-REMOTE',token:'secret'})}));
    expect(get(R)).toEqual([]);
    all('.floor-table')[0].click();
    guest();
    emailSent = true;
    const failure = failStorage();
    submit('reservationForm');
    await tick();
    expect(text('reservationStatus')).toMatch(/Save reference/);
    expect(text('reservationStatus')).not.toContain('could not be sent');
    failure.mockRestore();
});

test('ignores stale availability replies and reports a current network failure', async () => {
    let complete;
    const fetcher = vi.fn()
        .mockImplementationOnce(() => new Promise(resolve=>{complete=resolve;}))
        .mockResolvedValueOnce(response({reservations:[]}))
        .mockRejectedValueOnce(Error('offline'));
    await start({remote:true,fetcher});
    changed('bookingDate','2027-01-04');
    await tick();
    complete(response({reservations:[saved]}));
    await tick();
    expect(text('floorPlanStatus')).toMatch(/selected/);
    changed('bookingDate','2027-01-05');
    await tick();
    expect(text('floorPlanStatus')).toMatch(/temporarily unavailable/);
    changed('bookingDate','');
    expect(text('floorPlanStatus')).toMatch(/Choose a date/);
});

test('retries the same backend order, blocks concurrent cart changes, and shows receipt despite local storage failure', async () => {
    let finish;
    const fetcher = vi.fn(async (url)=>{
        if (url.includes('availability')) return response({reservations:[]});
        return new Promise(resolve=>{finish=resolve;});
    });
    await start({remote:true,fetcher});
    click('.add-to-cart');
    click('.customize-dish');
    buyer();
    submit('orderForm');
    submit('orderForm');
    submit('dishForm');
    id('closeDish').click();
    click('.customize-dish');
    expect(id('dishDialog').open).toBe(false);
    click('.add-to-cart');
    click('#clearCart');
    expect(text('cartCount')).toBe('1');
    finish(response({},false));
    await tick();
    expect(text('orderStatus')).toMatch(/server could not save/);
    const initialRequest = JSON.parse(fetcher.mock.calls.at(-1)[1].body);
    const failure = failStorage();
    submit('orderForm');
    expect(JSON.parse(fetcher.mock.calls.at(-1)[1].body).requestId).toBe(initialRequest.requestId);
    finish(response(receipt));
    await tick();
    expect(text('receiptReference')).toBe(receipt.reference);
    expect(text('orderStatus')).toMatch(/could not retain/);
    expect(id('receiptNotesRow').classList.contains('d-none')).toBe(true);
    failure.mockRestore();
});
test('preserves reservation controls restored before page initialization', async () => {
    await start({before:()=>{
        id('bookingDate').value = '2027-01-05';
        id('bookingTime').add(new Option('20:00','20:00',true,true));
        id('partySize').add(new Option('4 guests','4',true,true));
    }});
    expect(id('bookingDate').value).toBe('2027-01-05');
    expect(id('bookingTime').value).toBe('20:00');
    expect(id('partySize').value).toBe('4');
    expect(all('.floor-table')[2].getAttribute('aria-pressed')).toBe('true');
});

test('ignores a response for a date silently restored by the browser', async () => {
    let finish;
    const fetcher = vi.fn(() => new Promise(resolve=>{finish=resolve;}));
    await start({remote:true,fetcher});
    id('bookingDate').value = '2027-01-04';
    finish(response({reservations:[{...saved,date:'2027-01-04'}]}));
    await tick();
    expect(all('.floor-table')[0].disabled).toBe(false);
    expect(fetcher).toHaveBeenCalledOnce();
});

test('creates an online order request reference without browser randomUUID', async () => {
    const fetcher = vi.fn(async url => response(url.includes('availability') ? {reservations:[]} : receipt));
    await start({remote:true,fetcher,before:()=>vi.stubGlobal('crypto',{})});
    click('.add-to-cart');
    buyer();
    submit('orderForm');
    await tick();
    const sent = JSON.parse(fetcher.mock.calls.at(-1)[1].body);
    expect(sent.requestId).toMatch(/^[a-z0-9]{12,64}$/);
    expect(sent.items).toEqual([{name:first,quantity:1}]);
    expect(text('orderStatus')).toMatch(/order database/);
});
test('ignores a failed older availability request after loading a newer date', async () => {
    let rejectOlder;
    const fetcher = vi.fn()
        .mockImplementationOnce(() => new Promise((_resolve,reject)=>{rejectOlder=reject;}))
        .mockResolvedValueOnce(response({reservations:[]}));
    await start({remote:true,fetcher});
    changed('bookingDate','2027-01-04');
    await tick();
    const status = text('floorPlanStatus');
    rejectOlder(Error('old connection failed'));
    await tick();
    expect(status).toMatch(/selected/);
    expect(text('floorPlanStatus')).toBe(status);
});
test('flies the dish image from Add to cart toward the cart and cleans up the popup', async () => {
    await start();
    const add = query('.add-to-cart');
    const toggle = query('[data-bs-target="#menuCart"]');
    vi.spyOn(add,'getBoundingClientRect').mockReturnValue({left:140,top:330,width:80,height:40});
    vi.spyOn(toggle,'getBoundingClientRect').mockReturnValue({left:400,top:20,width:60,height:40});
    add.click();
    const flyer = query('.cart-flight');
    expect(flyer.querySelector('img').alt).toBe(first);
    expect(flyer.getAttribute('aria-hidden')).toBe('true');
    expect(flyer.style.left).toBe('180px');
    expect(flyer.style.getPropertyValue('--flight-x')).toBe('250px');
    expect(flyer.style.getPropertyValue('--flight-y')).toBe('-310px');
    expect(text('cartCount')).toBe('1');
    flyer.dispatchEvent(new Event('animationend'));
    expect(query('.cart-flight')).toBeNull();
});

test('uses a plus-one popup if the dish photo is unavailable', async () => {
    await start({images:false});
    click('.add-to-cart');
    expect(query('.cart-flight').textContent).toBe('+1');
    expect(text('cartCount')).toBe('1');
});

test('reserves only tables in the matching size and recalculates on guest changes', async () => {
    await start();
    const tables = all('.floor-table');
    expect(tables.map(table=>table.disabled)).toEqual([false,false,true,true,true,true]);
    expect(tables[5].textContent).toContain('Too large');
    for (const [guests, usable] of [['1',[0,1]],['3',[2,3]],['4',[2,3]],['5',[4]],['6',[4]],['7',[5]],['8',[5]]]) {
        changed('partySize',guests);
        expect(tables.flatMap((table,index)=>table.disabled?[]:[index])).toEqual(usable);
    }
    changed('partySize','2');
    set(R,[saved,{...saved,id:'DE-OTHER',table:2}]);
    storage(R);
    expect(tables.every(table=>table.disabled)).toBe(true);
    expect(text('floorPlanStatus')).toMatch(/No tables/);
});

test('sets a single active navigation link from viewport position and restores Home above the first section', async () => {
    await start();
    let position = -1;
    const sections = all('main section[id]');
    for (const [index, section] of sections.entries()) {
        vi.spyOn(section,'getBoundingClientRect').mockImplementation(()=>({top:index<=position ? 100 : 1000}));
    }
    const current = () => all('#navigation [aria-current="location"]').map(link=>link.hash);
    window.dispatchEvent(new Event('resize'));
    expect(current()).toEqual(['#home']);
    for (const [index,section] of sections.entries()) {
        position = index;
        window.dispatchEvent(new Event('scroll'));
        expect(current()).toEqual(['#'+section.id]);
    }
});
