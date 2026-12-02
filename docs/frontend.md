# Frontend design and customer stories

Recorded 2 December 2026 from the supplied DineEasy source; this is a current implementation walkthrough, not a reconstruction of past meetings or sketches.

## Customer stories and acceptance criteria

| Story | Acceptance criteria | Implementation |
| --- | --- | --- |
| Browse the menu | Display names, prices, descriptions and pictures; filter by category | `menu.js`, `script.js` (`displayMenu`, `selectCategory`) |
| Find a dish | Search names, descriptions and categories, with dietary filtering | `filterMenu`, `searchableText` |
| Customize a meal | Show dish-specific options, quantity, extras, removals and instructions; calculate price | `customization.js`, `openDish`, `updateDishPrice` |
| Place an order | Review cart and checkout; receive appropriate dine-in or takeaway instructions | `renderCart`, `showReceipt`, `orderForm` |
| Reserve a table | Enter date, time and party size; show table availability; submit a booking | `reservationForm`, `updateFloorPlan`, backend API |
| Contact the restaurant | Submit feedback; preserve contact draft behavior | `feedbackForm`, `contactForm` |
| Browse on mobile | Responsive navigation and menu, keyboard-accessible controls and reduced-motion support | `index.html`, `style.css`, Bootstrap |

## Current page layout (text wireframe)

```text
[Sticky navigation: brand | links | cart]
[Home / hero]
[Menu: category controls | search | dietary filter]
[Responsive dish cards]
[About]
[Reservations: details | table availability | form]
[Guest reviews]
[Contact: information | enquiry | feedback]
[Footer]

Dish dialog: photo -> name / description -> choices -> instructions
             -> quantity / price / Add to Order
Cart: selected items -> customization details -> checkout -> receipt
```

## Integration notes

`menu.js` and `customization.js` are shared modules; changes to pricing and validation need backend review. QR and presentation artifacts are maintained separately by Yassin. The local server supports persistent orders and bookings; live email delivery needs valid credentials and a separate verification. The supplied snapshot is a team baseline for review, not a record of who authored each historical feature.

## Final checks (not executed here)

- Open the site with Node.js 24+ and `npm.cmd start`.
- Check category/search/dietary filters, cart editing, pricing, both receipt types and mobile navigation.
- Review image licensing before publishing public assets.
- Record actual final test results after all changes.
