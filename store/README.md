# Storefront foundation

Static layout shell for a premium minimalist storefront: sticky navigation, editorial hero, and the global spacing and visual rules. There is no catalog, cart, database or checkout yet. Nav links such as Bag, Search and Account point to `#` until those parts are built.

Open `index.html` in a browser. There is no build step.

## Files
- `styles/tokens.css`: colours, type scale, spacing scale and layout sizes. Change values here only.
- `styles/main.css`: reset, layout primitives, dividers and components.
- `scripts/nav.js`: collapses the announcement bar on scroll and opens and closes the mobile menu.

## Layout rules
- **Palette:** porcelain `#f7f5f0` background, charcoal `#222120` for text, rules and primary buttons.
- **Dividers:** every rule is `var(--rule)` (1px solid charcoal). Adjacent `.section`s get a full-width top rule automatically.
- **Spacing:** 4px base on an 8px rhythm (`--space-1` to `--space-10`). Page margin, gutter and section padding are fluid (`--page-margin`, `--gutter`, `--section-space`).
- **Grid:** `.container` caps width at 1440px. Inside it, `.grid` is 12 columns. Children span the full width on mobile and use `.md:span-*` from 768px up.
- **Vertical rhythm:** use `.stack` with `--stack-space` instead of one-off margins.
- **Type:** Cormorant Garamond for display, Inter for body. Uppercase tracked `.eyebrow` for labels.

The "Spacing scale" section and the CSS vase in the hero are placeholders. Remove the section before launch and replace the vase with real photography.
