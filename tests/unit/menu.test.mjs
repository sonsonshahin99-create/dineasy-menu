import { readFileSync } from 'node:fs';
import { Script, createContext } from 'node:vm';
import { URL as FileURL } from 'node:url';
import { expect, test } from 'vitest';

test('loads the same menu as a browser script without a CommonJS loader', async () => {
    const file = new FileURL('../../menu.js', import.meta.url);
    const context = createContext({});
    new Script(readFileSync(file, 'utf8'), {filename:file.href}).runInContext(context);
    const menu = new Script('menu').runInContext(context);
    expect(menu).toHaveLength(50);
    expect(new Set(menu.map(dish=>dish.category)).size).toBe(5);
    expect(new Set(menu.map(dish=>dish.name)).size).toBe(50);
    expect(menu.every(dish=>dish.price > 0 && dish.image.endsWith('.jpg'))).toBe(true);
});
