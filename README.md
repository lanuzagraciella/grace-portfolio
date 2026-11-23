# Grace Lanuza — studio & little grocery

Personal creative site and digital product store: Home, About, an interactive
**Digital Grocery** (drag sticker goods into an olive wire basket), a **Notion
Shop**, Blog, Freebies, Contact, and an animated **receipt printer** that runs
only after the server has confirmed payment.

Built with Next.js (App Router) · TypeScript · Tailwind CSS v4 · Motion for React · dnd-kit.
The original slide portfolio lives on at `/portfolio/`.

## Run it

```bash
npm install
cp .env.example .env.local
npm run dev            # http://localhost:3000
npm test               # pricing + download-signing tests
npm run build
```

With `COMMERCE_PROVIDER=sandbox` (dev only) you can do a full test purchase:
basket → **Check out** → *Approve test payment* → the receipt prints.
Production builds refuse the sandbox, so checkout shows "opening soon" until a
real provider is connected (see `docs/ARCHITECTURE.md`).

## Updating things without touching code

| What | Where |
| --- | --- |
| Products, prices, bundles, promotions, freebies | `content/catalog.json` (validated on build) |
| Blog posts | `content/blog/*.md` (front matter: title, date, category, excerpt, coverColor, cover, featured) |
| Site copy, socials, About page text | `src/content/site.ts` — anything in `[brackets]` is a placeholder for you |
| Paid download files | `private-files/` (never publicly served) |
| Free download files | `public/freebies/`, `public/stickers/` |

### Swapping in your artwork

- **Stickers:** put your PNGs in `public/stickers/` (shop preview) **and**
  `private-files/stickers/` (what buyers download), then update `image` and
  `delivery.file` for that product in `content/catalog.json`. The current SVGs
  are placeholders made by `scripts/placeholder-art.mjs`.
- **Basket:** save your basket illustration as `public/images/basket.png` and
  set `basketImage: "/images/basket.png"` in `src/content/site.ts`.
- **Photos:** pass `src` to the `PhotoFrame` components on the Home and About pages.
- **Notion covers:** add `"cover": "/images/your-mockup.png"` to a product.
- **Notion duplicate links:** replace the placeholder `delivery.url` values.
