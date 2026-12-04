import {readFileSync} from 'node:fs';
import {createContext, Script} from 'node:vm';
import {expect, test} from 'vitest';

const context = createContext();
for (const name of ['menu', 'customization']) {
    const file = new URL('../../' + name + '.js', import.meta.url);
    new Script(readFileSync(file, 'utf8'), {filename: file.href}).runInContext(context);
}
const {menu, customization} = new Script('({menu, customization})').runInContext(context);
const dish = name => menu.find(item => item.name === name);

test('every dish has complete customization defaults at its listed base price', () => {
    for (const item of menu) {
        const {groups} = customization.catalog(item);
        const result = customization.price(item, {choices: {}});
        expect(groups.length).toBeGreaterThan(0);
        expect(result).toEqual({unitCents: Math.round(item.price * 100), selection: {
            choices: Object.fromEntries(groups.map(({label, values}) => [label, values[0][0]])),
            extras: [], remove: [], instructions: ''
        }});
    }
    expect(dish('Marinara').dietary).toEqual(['Vegan', 'Vegetarian', 'Halal']);
    expect(dish('Prosciutto & Melon').dietary).toEqual([]);
    expect(dish('Diavola').dietary).toEqual(['Halal', 'Spicy']);
});

test.each([null, 'Small', [], {Size: 'Gigantic'}, {Side: 'Fries'}])('rejects invalid current choices %j', choices => {
    expect(customization.price(dish('Margherita'), {choices})).toBeNull();
});

test('prices and describes older saved customizations without changing their ingredients', () => {
    const espresso = dish('Espresso');
    const unitCents = Math.round(espresso.price * 100);
    expect(customization.catalog(espresso, {portion:'Regular'})).toMatchObject({
        legacy:true, groups:[{label:'Portion', values:[['Regular', 0]]}]
    });
    expect(customization.price(espresso, {portion:'Regular', instructions:'  '})).toEqual({unitCents});
    const saved = customization.price(espresso, {portion:'Regular', instructions:'  No saucer  '});
    expect(saved).toMatchObject({unitCents, selection:{instructions:'No saucer'}});
    expect(customization.describe(saved.selection)).toBe('Regular · No saucer');
    const focaccia = dish('Rosemary Focaccia');
    const untouched = customization.price(focaccia, {portion:'Large'});
    expect(customization.describe(untouched.selection)).toBe('Large');
    const marina = dish('Marinara');
    const dairy = customization.price(marina, {extras:['Mozzarella']});
    expect(customization.describe(dairy.selection)).toBe('Regular · Extra: Mozzarella');
    expect(customization.dietaryFor(marina, dairy.selection)).toEqual(['Vegetarian','Halal']);
});

test.each([
    ['Mushroom Risotto', {Preparation:'Vegan with plant-based Parmesan'}, 'Parmesan'],
    ['Pesto Gnocchi', {Sauce:'Tomato and basil sauce'}, 'Basil pesto']
])('updates %s dietary status and rejects an incompatible extra', (name, choices, extra) => {
    const item = dish(name);
    const vegan = customization.price(item, {choices});
    expect(customization.dietaryFor(item, vegan.selection)).toContain('Vegan');
    expect(customization.price(item, {choices, extras:[extra]})).toBeNull();
    const regular = customization.price(item, {choices:{}, extras:[extra]});
    expect(customization.dietaryFor(item, regular.selection)).not.toContain('Vegan');
});
