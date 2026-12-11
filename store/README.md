# Storefront foundation

Static storefront for a premium minimalist shop: sticky navigation, editorial hero, a filterable product catalog, and the global spacing and visual rules. There is no cart or checkout yet. Bag, Search and Account point to `#` until those parts are built.

Open `index.html` in a browser. There is no build step.

## Files
- `styles/tokens.css`: colours, type scale, spacing scale and layout sizes. Change values here only.
- `styles/main.css`: reset, layout primitives, dividers and components.
- `scripts/nav.js`: collapses the announcement bar on scroll and opens and closes the mobile menu.
- `scripts/catalog.js`: renders product cards, builds the category filter pills from the data, filters without reloading, and opens the product details dialog.
- `data/products.js`: the product table (12 mock products). This is the file to edit.
- `data/schema.sql`: the same table as SQL (`CREATE TABLE` plus `INSERT`s), for PostgreSQL, MySQL 8 or SQLite. It's generated, so don't edit it by hand.
- `tools/build-sql.js`: regenerates `schema.sql`. Run `node tools/build-sql.js` from `store/` after changing products.
- `images/products/`: placeholder product illustrations (SVG). Replace them with photography at a 4:5 ratio.

## Product table
| field | type | notes |
|---|---|---|
| `product_id` | string, primary key | e.g. `ATL-0001` |
| `title` | string | |
| `description` | text | |
| `price` | number (USD, 2 decimals) | |
| `category` | string | filter pills are built from the distinct values |
| `image` | string | path relative to `store/` |
| `stock_count` | integer | 0 shows "Sold out"; 3 or fewer shows "Only N left" |

## Catalog behaviour
- Filter pills show a count per category. A new category in the data gets a pill automatically.
- Filtering happens in place and updates the URL (`?category=linen`), so a filtered view can be linked to.
- Footer and nav links with `data-filter-link="<category>"` jump to the catalog with that filter applied.
- **View details** opens a dialog with the description, availability and reference. It has no add-to-cart button yet.

## Layout rules
- **Palette:** porcelain `#f7f5f0` background, charcoal `#222120` for text, rules and primary buttons.
- **Dividers:** every rule is `var(--rule)` (1px solid charcoal). Adjacent `.section`s get a full-width top rule automatically.
- **Spacing:** 4px base on an 8px rhythm (`--space-1` to `--space-10`). Page margin, gutter and section padding are fluid (`--page-margin`, `--gutter`, `--section-space`).
- **Grid:** `.container` caps width at 1440px. Inside it, `.grid` is 12 columns. Children span the full width on mobile and use `.md:span-*` from 768px up.
- **Vertical rhythm:** use `.stack` with `--stack-space` instead of one-off margins.
- **Type:** Cormorant Garamond for display, Inter for body. Uppercase tracked `.eyebrow` for labels.

The "Spacing scale" section and the CSS vase in the hero are placeholders. Remove the section before launch and replace the vase with real photography.
