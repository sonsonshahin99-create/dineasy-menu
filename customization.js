const customization = (() => {
    const removable = {
        'Tomato Bruschetta': ['Basil', 'Garlic'],
        'Caprese Salad': ['Basil'],
        'Grilled Calamari': ['Lemon', 'Parsley'],
        'Prosciutto & Melon': ['Mint'],
        'Tagliatelle al Ragù': ['Parmesan'],
        'Chicken Piccata': ['Capers', 'Roasted potatoes'],
        'Grilled Sea Bass': ['Lemon', 'Grilled vegetables'],
        'Lemon Herb Chicken': ['Rosemary potatoes', 'Seasonal greens'],
        'Seafood Linguine': ['Cherry tomatoes'],
        Margherita: ['Mozzarella', 'Basil'],
        Marinara: ['Garlic', 'Oregano'],
        Diavola: ['Mozzarella', 'Salami'],
        'Quattro Formaggi': ['Mozzarella', 'Gorgonzola', 'Parmesan', 'Fontina'],
        Funghi: ['Mozzarella', 'Mushrooms', 'Thyme'],
        'Prosciutto e Rucola': ['Mozzarella', 'Prosciutto', 'Rocket', 'Parmesan'],
        Ortolana: ['Aubergine', 'Zucchini', 'Peppers', 'Mozzarella'],
        Napoli: ['Mozzarella', 'Anchovies', 'Capers', 'Oregano'],
        Capricciosa: ['Ham', 'Mushrooms', 'Artichokes', 'Olives', 'Mozzarella'],
        'Pesto & Burrata': ['Cherry tomatoes', 'Burrata'],
        'Vanilla Panna Cotta': ['Berry compote'],
        'Pistachio Gelato': ['Crushed pistachio topping'],
        'Lemon Sorbet': ['Mint'],
        'Fresh Lemonade': ['Mint'],
        'San Pellegrino Sparkling Water': ['Lemon slice']
    };
    const pizzaExtras = {Mozzarella: 150, Mushrooms: 100, Olives: 100};
    const pick = (label, ...values) => ({label, values: values.map(value => typeof value === 'string' ? [value, 0] : value)});
    const portion = pick('Portion', 'Regular', ['Large', 250]);
    const pizza = [
        pick('Size', 'Medium', ['Small', -200], ['Large', 300]),
        pick('Crust', 'Traditional', 'Thin', ['Thick', 100])
    ];
    const pasta = pick('Pasta type', 'Traditional', 'Penne', 'Spaghetti');
    const heat = pick('Spice level', 'House style', 'Mild', 'Extra hot');
    const side = (standard, ...alternatives) => pick('Side dish', standard, ...alternatives);
    const sauce = (...values) => pick('Sauce', ...values);
    const scoop = pick('Scoops', 'One scoop', ['Two scoops', 230]);
    const dessert = pick('Portion', 'Regular', ['To share', 300]);
    const size = pick('Size', 'Regular', ['Large', 120]);
    const sugar = pick('Sugar', 'No added sugar', 'Lightly sweetened', 'Sweetened');
    const ice = pick('Ice', 'Regular ice', 'No ice', 'Less ice', 'Extra ice');
    const coffee = pick('Coffee', 'Regular', 'Decaffeinated');
    const milk = pick('Milk', 'Whole', 'Skimmed', ['Oat', 60], ['Almond', 60], ['Soy', 60]);
    const temperature = pick('Temperature', 'Hot', 'Iced');
    const syrup = pick('Syrup', 'None', ['Vanilla', 60], ['Caramel', 60], ['Hazelnut', 60]);
    const menuOptions = {
        'Tomato Bruschetta': [[portion], {Basil:50, 'Balsamic glaze':70, 'Grilled sourdough':130}, ['Basil','Garlic']],
        'Rosemary Focaccia': [[portion, pick('Dip','Olive oil','Balsamic vinegar')], {'Flaky sea salt':0,'Rosemary':0}, ['Rosemary','Flaky sea salt']],
        'Caprese Salad': [[portion, pick('Dressing','Olive oil','Balsamic dressing')], {Mozzarella:160,'Grilled sourdough':130}, ['Basil']],
        Arancini: [[portion, sauce('Tomato sauce','Basil aioli')], {'Tomato sauce':60,'Parmesan':90}, []],
        'Burrata & Tomatoes': [[pick('Bread','Toasted bread','Sourdough crostini')], {'Cherry tomatoes':90,'Burrata':240}, ['Basil oil','Toasted bread']],
        'Garlic Mushrooms': [[portion, pick('Finish','Lemon and parsley','Oregano')], {'Grilled sourdough':130,'Chilli flakes':0}, ['Garlic']],
        'Grilled Calamari': [[portion,sauce('Lemon and olive oil','Herb dressing')], {'Lemon':0,'Grilled vegetables':170}, ['Lemon','Parsley']],
        'Mediterranean Olives': [[portion,pick('Marinade','Citrus and oregano','Lemon and chilli')], {'Rosemary focaccia':140}, []],
        'Eggplant Parmigiana Bites': [[portion], {'Tomato sauce':60,'Mozzarella':150}, []],
        'Prosciutto & Melon': [[portion,pick('Finish','Fresh mint','Balsamic glaze','Plain')], {'Melon':110,'Prosciutto':230}, []],
        'Spaghetti Pomodoro': [[portion,pasta], {'Tomato sauce':70,'Roasted mushrooms':120,'Basil':50}, ['Basil']],
        'Tagliatelle al Ragù': [[portion,pick('Pasta type','Tagliatelle','Rigatoni')], {'Beef ragù':250,'Parmesan':90}, ['Parmesan']],
        'Penne Arrabbiata': [[portion,pasta,heat], {'Tomato sauce':70,'Roasted peppers':100,'Grilled mushrooms':120}, ['Garlic']],
        'Mushroom Risotto': [[portion,pick('Preparation','Parmesan finish','Vegan with plant-based Parmesan')], {'Roasted mushrooms':140,'Parmesan':90}, ['House herbs']],
        'Pesto Gnocchi': [[portion,pick('Sauce','Basil pesto','Tomato and basil sauce')], {'Basil pesto':80,'Pine nuts':120}, ['Pine nuts']],
        'Lasagne al Forno': [[portion,side('No side',['Mixed salad',190],['Garlic bread',160])], {'Tomato sauce':70,'Parmesan':90}, []],
        'Chicken Piccata': [[portion,side('Roasted potatoes','Grilled vegetables','Mixed salad'),sauce('Lemon and caper','Herb dressing')], {'Chicken':380,'Lemon':0}, []],
        'Grilled Sea Bass': [[side('Grilled vegetables','Roasted potatoes','Mixed salad'),sauce('Herb oil','Garlic butter','Lemon dressing')], {'Prawns':330,'Lemon':0}, ['Lemon']],
        'Lemon Herb Chicken': [[portion,side('Rosemary potatoes','Fries','Grilled vegetables'),pick('Seasoning','Lemon and rosemary','Garlic and herbs')], {'Chicken':380,'Seasonal greens':180}, ['Seasonal greens']],
        'Seafood Linguine': [[portion,pick('Pasta type','Linguine','Spaghetti'),pick('Finish','Garlic and olive oil','Lemon and parsley')], {'Prawns':330,'Mussels':290,'Cherry tomatoes':80}, ['Cherry tomatoes']],
        Margherita: [pizza, {Mozzarella:150,Mushrooms:100,Olives:100,Basil:50,'Tomato sauce':70,'Chilli flakes':0}, ['Mozzarella','Basil']],
        Marinara: [pizza, {Olives:100,Capers:80,'Roasted peppers':110,'Tomato sauce':70,'Chilli flakes':0}, ['Garlic','Oregano']],
        Diavola: [[...pizza,heat], {'Beef salami':220,Mozzarella:150,'Roasted peppers':110,'Tomato sauce':70}, ['Mozzarella','Beef salami']],
        'Quattro Formaggi': [pizza, {Gorgonzola:160,Fontina:150,'Chilli flakes':0}, ['Mozzarella','Gorgonzola','Parmesan','Fontina']],
        Funghi: [pizza, {Mushrooms:100,'Roasted garlic':70,Mozzarella:150}, ['Mozzarella','Mushrooms','Thyme']],
        'Prosciutto e Rucola': [pizza, {Prosciutto:230,Rocket:80,Parmesan:90}, ['Mozzarella','Prosciutto','Rocket','Parmesan']],
        Ortolana: [pizza, {Aubergine:110,Zucchini:110,Peppers:110,Olives:100}, ['Aubergine','Zucchini','Peppers','Mozzarella']],
        Napoli: [pizza, {Anchovies:170,Capers:80,Olives:100,'Tomato sauce':70}, ['Mozzarella','Anchovies','Capers','Oregano']],
        Capricciosa: [pizza, {Ham:200,Mushrooms:100,Artichokes:120,Olives:100,'Tomato sauce':70}, ['Ham','Mushrooms','Artichokes','Olives','Mozzarella']],
        'Pesto & Burrata': [pizza, {Burrata:240,'Cherry tomatoes':90,'Basil pesto':80}, ['Cherry tomatoes','Burrata']],
        'Classic Tiramisu': [[dessert,pick('Espresso soak','Regular','Decaffeinated')], {'Cocoa dusting':0,'Dark chocolate shavings':90}, []],
        'Vanilla Panna Cotta': [[pick('Compote','Seasonal berries','No compote')], {'Fresh berries':130,'Whipped cream':80}, []],
        'Sicilian Cannoli': [[pick('Portion','Two cannoli',['Four cannoli',400])], {Pistachios:100,'Chocolate chips':80}, ['Pistachio garnish']],
        'Pistachio Gelato': [[scoop], {Pistachios:100,'Dark chocolate sauce':90}, ['Crushed pistachio topping']],
        'Chocolate Gelato': [[scoop,pick('Sauce','None',['Chocolate',90],['Caramel',90])], {'Chocolate shavings':90,'Whipped cream':80}, ['Chocolate shavings']],
        'Lemon Sorbet': [[scoop], {'Fresh berries':130,'Lemon zest':0}, ['Mint']],
        'Torta Caprese': [[pick('Serve with','On its own',['Vanilla gelato',180],['Whipped cream',80])], {'Dark chocolate sauce':90,'Toasted almonds':100}, []],
        'Lemon Ricotta Cake': [[pick('Serve with','On its own',['Lemon sorbet',180],['Vanilla gelato',180])], {'Fresh berries':130}, ['Powdered sugar']],
        Affogato: [[coffee,pick('Gelato','Vanilla','Chocolate','Pistachio')], {'Espresso shot':100,'Chocolate shavings':90}, []],
        'Apple Crostata': [[pick('Temperature','Warm','Room temperature'), pick('Serve with','On its own',['Vanilla gelato',180],['Whipped cream',80])], {'Caramel sauce':90}, []],
        Espresso: [[pick('Size','Single',['Double',100]),coffee,sugar], {'Lemon peel':0}, []],
        Cappuccino: [[size,milk,coffee,sugar,syrup], {'Espresso shot':100,'Cocoa dusting':0}, []],
        'Caffè Latte': [[size,milk,coffee,temperature,sugar,syrup], {'Espresso shot':100}, []],
        'Italian Hot Chocolate': [[size,milk,pick('Chocolate','Classic','Extra dark')], {'Whipped cream':80,'Chocolate shavings':90}, []],
        'Fresh Lemonade': [[size,ice,pick('Sweetness','House recipe','Less sweet','Unsweetened')], {'Lemon':0,'Mint':0,'Raspberry purée':80}, ['Mint']],
        'Blood Orange Spritz': [[size,ice], {'Orange slice':0,'Blood orange soda':90}, ['Citrus garnish']],
        'Peach Iced Tea': [[size,ice,pick('Sweetness','House recipe','Less sweet','Unsweetened')], {'Peach purée':90,'Lemon':0}, ['Lemon']],
        'Basil & Lime Cooler': [[size,ice,pick('Sweetness','House recipe','Less sweet','Unsweetened')], {'Lime':0,'Basil':0,'Cucumber':60}, ['Basil']],
        'San Pellegrino Sparkling Water': [[ice], {'Lemon slice':0,'Lime slice':0}, ['Lemon slice']],
        'Fresh Orange Juice': [[size,ice,pick('Pulp','With pulp','Strained')], {'Lemon squeeze':0,'Ginger':70}, []]
    };

    function catalog(dish, selection) {
        if (selection?.portion) {
            const {large, extras, remove} = options(dish);
            const base = Math.round(dish.price * 100);
            const values = large ? ['Regular', ['Large', Math.round(base * 1.3) - base]] : ['Regular'];
            return {groups: [pick('Portion', ...values)], extras, remove, legacy: true};
        }
        const [groups, extras, remove] = menuOptions[dish.name];
        return {groups, extras, remove};
    }

    function priceCurrent(dish, {choices: selected, extras = [], remove = [], instructions = ''}) {
        if (!selected || typeof selected !== 'object' || Array.isArray(selected)) return null;
        const {groups, extras: availableExtras, remove: availableRemove} = catalog(dish);
        const known = new Set(groups.map(group => group.label));
        if (Object.keys(selected).some(label => !known.has(label))) return null;
        const added = choices(extras, Object.keys(availableExtras));
        const removed = choices(remove, availableRemove);
        if (!added || !removed || added.some(value => removed.includes(value)) ||
            typeof instructions !== 'string' || instructions.length > 200) return null;
        const selections = {};
        let unitCents = Math.round(dish.price * 100);
        for (const {label, values} of groups) {
            const value = Object.hasOwn(selected, label) ? selected[label] : values[0][0];
            const match = values.find(([name]) => name === value);
            if (!match) return null;
            selections[label] = value;
            unitCents += match[1];
        }
        if (selections.Preparation === 'Vegan with plant-based Parmesan' && added.includes('Parmesan')) return null;
        if (dish.name === 'Pesto Gnocchi' && selections.Sauce === 'Tomato and basil sauce' && added.includes('Basil pesto')) return null;
        for (const value of added) unitCents += availableExtras[value];
        return {unitCents, selection: {choices: selections, extras: added, remove: removed, instructions: instructions.trim()}};
    }

    function options(dish) {
        return {
            large: ['Appetizers', 'Main Courses', 'Pizza'].includes(dish.category),
            extras: dish.category === 'Pizza' ? pizzaExtras : {},
            remove: removable[dish.name] ?? []
        };
    }

    function choices(values, allowed) {
        if (!Array.isArray(values) || new Set(values).size !== values.length ||
            values.some(value => !allowed.includes(value))) return null;
        return [...values].sort();
    }

    function price(dish, selection) {
        let unitCents = Math.round(dish.price * 100);
        if (selection === undefined) return {unitCents};
        if (!selection || typeof selection !== 'object' || Array.isArray(selection)) return null;
        if (Object.hasOwn(selection, 'choices')) return priceCurrent(dish, selection);
        const {portion = 'Regular', extras = [], remove = [], instructions = ''} = selection;
        const available = options(dish);
        if (portion !== 'Regular' && (portion !== 'Large' || !available.large)) return null;
        const added = choices(extras, Object.keys(available.extras));
        const removed = choices(remove, available.remove);
        if (!added || !removed || added.some(value => removed.includes(value)) ||
            typeof instructions !== 'string' || instructions.length > 200) return null;
        if (portion === 'Large') unitCents = Math.round(unitCents * 1.3);
        unitCents += added.reduce((total, value) => total + available.extras[value], 0);
        const note = instructions.trim();
        if (portion === 'Regular' && !added.length && !removed.length && !note) return {unitCents};
        return {unitCents, selection: {portion, extras: added, remove: removed, instructions: note}};
    }

    function describe({portion, choices: selected, extras, remove, instructions}) {
        const parts = selected ? Object.entries(selected).map(([label, value]) => label + ': ' + value) : [portion];
        if (extras.length) parts.push('Extra: ' + extras.join(', '));
        if (remove.length) parts.push('Without: ' + remove.join(', '));
        if (instructions) parts.push(instructions);
        return parts.join(' · ');
    }

    function dietaryFor(dish, selection) {
        const selected = selection?.choices;
        const plantMilk = ['Oat', 'Almond', 'Soy'].includes(selected?.Milk);
        const vegan =
            (['Cappuccino', 'Caffè Latte'].includes(dish.name) && plantMilk) ||
            selected?.Preparation === 'Vegan with plant-based Parmesan' ||
            (dish.name === 'Pesto Gnocchi' && selected?.Sauce === 'Tomato and basil sauce');
        if (vegan) return ['Vegan', ...dish.dietary];
        if (selection?.extras.includes('Mozzarella')) return dish.dietary.filter(label => label !== 'Vegan');
        return dish.dietary;
    }

    return {catalog, price, describe, dietaryFor};
})();

if (typeof module !== 'undefined') module.exports = customization;
