# Architecture

## The shape of the system

This is a React 19 + Vite 6 single-page application with a **build-time static SEO layer** and three small PHP endpoints backed by Resend and SQLite: `public/api/newsletter.php` and CLI-only `public/api/edition.php` for the **Inference Weather** newsletter, and `public/api/contact.php` for letters from the Contact page. Hosting runs on Hostinger (Apache/LiteSpeed).

The site includes these public routes:

- `/` — the live sky homepage, selected work rail, latest writing, and interactive desk with lazy 3D workstation.
- `/work/` and `/work/<slug>/` — Three.js project spiral (with still fallback) and individual case studies.
- `/blog/` — Inference Weather station, 2D article atlas, topic filters, tech tree, and newsletter signup.
- `/blog/<slug>/` — single article with ELI5/Developer modes, interactive widgets, KaTeX math, sources, and related posts.
- `/about/` — Zero-gravity Three.js stage (`gravityScene.js`, with a still fallback), then stacked Study, Work, Builds and Now chapters.
- `/hire/` — one scroll-driven paper plane flight past services, projects, process, options, places and FAQ.
- `/contact/` — airmail letter that posts to `api/contact.php` and folds into a plane, with a mail app fallback.
- `/setup/` — 3D studio and Golden Gate OS (`src/components/desk-os/`), with a WebGL2 wallpaper and a still fallback.
- Games (`src/games/`) open from Boardwalk in `GameShell.jsx`, which owns menus, pause, touch buttons, sound and saved progress. Each game keeps its rules apart from its drawing (`run.js`, `match.js`, `race.js`, `net.js`), so `npm test` plays them without a browser. Fogline (`island`) and Desk Circuit (`circuit`) are written in Blood under `blood-games/`: rules, models, shaders, textures and sound all come from two WASM files in `public/assets/games/blood/`. `src/games/blood-runtime/` is the thin WebGL2, audio and gamepad host, and `node-games.js` lets the unit tests play the same WASM. After changing a `.blood` file run `npm run build:blood`, then `npm run test:blood`.
- `/privacy/` and `/terms/` — legal disclosures and automated agent access policies.

Historical releases v1–v4 are built under `/versions/<slug>/`. Anything else resolves to the custom 404 page.

## Data flow

```
src/content/blogs/*.md
        │
        ├── scripts/build-blog-index.mjs  → src/generated/blog-index.json (metadata only)
        │                                      used by Home, BlogList, TechTree, related posts
        │
        └── scripts/generate-seo.mjs      → dist/blog/<slug>/index.html
                                            dist/blog/index.html
                                            dist/hire/index.html
                                            dist/index.html (home fallback)
                                            dist/sitemap.xml
                                            dist/feed.xml
                                            dist/llms.txt + llms-full.txt
                                            dist/robots.txt
```

The React bundle never imports the article bodies eagerly. `src/lib/blogUtils.js` registers the markdown files with `import.meta.glob(..., { eager: false })` and loads exactly one body when a reader opens a post. The metadata index is ~80KB; the full corpus is ~1.6MB and lives in per-post chunks.

`src/lib/content/` is the single source of truth for parsing:

- `frontmatter.js` — frontmatter, custom `:::` blocks, reading time, unsafe-HTML checks. No markdown renderer, so it stays out of the entry graph.
- `markdown.js` — `marked` configuration, heading IDs, table wrapping, math-slot protection.
- `urls.js` — canonical URL helpers, site constants, locations.

Both the browser and the Node build scripts import these modules, so preview and production cannot drift.

## URL policy

Every canonical URL ends with a slash:

- `https://abrarakhunji.com/`
- `https://abrarakhunji.com/blog/`
- `https://abrarakhunji.com/blog/<slug>/`
- `https://abrarakhunji.com/hire/`

Old date-prefixed URLs (`/blog/2026-09-20-slug`) are 301-redirected to the clean slug by `public/.htaccess`. The build does **not** emit hundreds of redirect HTML pages. This keeps the sitemap canonical-only and reduces "Page with redirect" noise in Search Console.

## Structured data ownership

`Person` and `WebSite` entities are shared across every page. Homepage-only schemas are tagged `data-page-only="true"` in `index.html`; `cleanBaseHtml()` strips them when generating subpages. Each article adds `TechArticle`/`BlogPosting`, `BreadcrumbList`, and `FAQPage`. `/hire/` adds `ProfessionalService` and its own FAQ/breadcrumb schemas.

## Error handling

- `src/App.jsx` wraps every route in `ErrorBoundary` keyed by pathname.
- `src/components/ErrorBoundary.jsx` renders a branded recovery screen; stack traces only appear in development.
- `src/pages/NotFound.jsx` handles unknown client routes with `noindex`.
- `public/404.html` is the static server 404 and is wired through `ErrorDocument 404 /404.html`.
- Blog bodies have loading skeletons, a retry state, and a safe markdown renderer.

## Performance budget

- Entry JavaScript: ~245KB minified / ~66KB gzipped; CSS: ~245KB minified / ~53KB gzipped.
- Shared vendor core: ~317KB minified / ~99KB gzipped.
- Three.js (`~640KB`), Recharts (`~378KB`), KaTeX (`~255KB`), markdown renderers, and `DeskStudio` (`~64KB`) are lazy chunks.
- All 97 post bodies are lazy chunks.
- The entry HTML is not cached; hashed assets are cached for one year.

Further gains would come from reducing CSS footprint and splitting Motion off the homepage desk if needed.

## Security

- No secrets in the client bundle or repository. `.env` is ignored and unused by the client build.
- `public/api/newsletter.php` uses POST-based confirmation (so link previews cannot subscribe users), HMAC-SHA256 rate limiting, and a strict CSP; `public/api/edition.php` is CLI-only and reconciles broadcast drafts against Resend.
- `public/.htaccess` sets HSTS, nosniff, referrer policy, permissions policy, frame protection, blocks dotfiles and dot-scoped archives, and adds a custom 404.
- Markdown is validated at build time against raw `<script>`, `<iframe>`, inline event handlers and `javascript:` URLs.

## Known trade-offs

- The static article/home fallback is injected into `#root` for crawlers and no-JS visitors. React replaces it on hydration. This is a prerender shell, not a full SSG; the visible transition is brief because the entry bundle is small.
- Blog hero images are still large JPEGs. The image pipeline is the next meaningful performance project.
- There is no CMS. Content is markdown in git, which is intentional for reviewability and versioned SEO.
