# Deploying to Hostinger

The site is a static build plus three small PHP files in `api/`: `newsletter.php` and `contact.php` answer requests, and `edition.php` sends the daily email. Their Resend key and SQLite files live in a private `inference-weather` folder on the server, beside `public_html`. Deploying never touches that folder, and no key is needed to build.

## 1. Build

```bash
npm install
npm run build
```

This produces `dist/` containing:

```
dist/
├─ index.html                  home shell + crawler fallback
├─ 404.html                    custom static 404
├─ .htaccess                   headers, legacy 301s, caching, 404 wiring
├─ api/                        newsletter and contact endpoints (PHP)
├─ assets/                     hashed JS/CSS
├─ blog/<slug>/index.html      canonical static article
├─ blog/index.html
├─ hire/index.html
├─ sitemap.xml
├─ feed.xml
├─ robots.txt
├─ llms.txt
├─ llms-full.txt
└─ images/
```

The build fails if a post has malformed frontmatter, an unclosed `:::` block, invalid widget JSON, a missing image, a duplicate slug, unsafe HTML, or search text that is too long.

## 2. Deploy

### Option A — Automatic, from GitHub

Every push to `main` runs the full test suite in `.github/workflows/ci.yml`. If it passes, the same build is deployed and checked on the live site. The daily contribution refresh starts the same workflow. If a newer commit is already on `main`, the older one is skipped.

This stays off until the repository has a Hostinger API token:

1. In hPanel, open your profile menu, then **API**, and create a token.
2. In the GitHub repository, open **Settings → Secrets and variables → Actions** and add it as `HOSTINGER_API_TOKEN`.

To stop automatic deploys, delete that secret.

### Option B — From this computer

Requires the credentials created by the Hostinger MCP flow at `~/.config/hostinger-mcp/credentials.json` (override with `HOSTINGER_CREDENTIALS`).

```bash
npm run deploy:hostinger
```

The deployment command builds the current site and the pinned portfolio archives, then uploads a fresh `dist.zip` with TUS. Follow the two-step [version archive rollout](versions/README.md#publishing-on-hostinger) to verify the archived routes before enabling the navigation switcher.

### Option C — Upload manually

Upload the **contents** of `dist/` into Hostinger's `public_html/`. Keep `.htaccess` and `404.html`; both are required.

## 3. Post-deploy verification

```bash
# Canonical URLs resolve
curl -I https://abrarakhunji.com/
curl -I https://abrarakhunji.com/blog/
curl -I https://abrarakhunji.com/hire/

# www redirects to the main address
curl -I https://www.abrarakhunji.com/blog/

# A post returns 200 and its canonical ends in a slash
curl -s https://abrarakhunji.com/blog/hy-memory-2-0-tencent-30b-a3b-attributed-reinforcement-learning/ \
  | grep -o '<link rel="canonical"[^>]*>'

# Legacy URL redirects once, to the clean slug
curl -I https://abrarakhunji.com/blog/2026-10-24-hy-memory-2-0-tencent-30b-a3b-attributed-reinforcement-learning

# The newsletter endpoint is configured (405 to a plain GET; a redirect means its config failed)
curl -I https://abrarakhunji.com/api/newsletter.php

# Custom 404
curl -I https://abrarakhunji.com/this-page-does-not-exist/

# Security headers
curl -I https://abrarakhunji.com/ | grep -Ei 'strict-transport|x-content-type|referrer-policy|permissions-policy'
```

Expected results:

- `/blog/2026-...` → 301 to `/blog/<clean-slug>/`.
- `https://www.abrarakhunji.com/...` → 301 to the same page without `www`.
- `/api/newsletter.php` → 405.
- Unknown paths → 404 with the branded page.
- The sitemap contains only canonical URLs (no `/blog/2026-`).
- `feed.xml` returns valid RSS.
- `robots.txt` references the sitemap.
- No `.DS_Store` or `.env` is publicly reachable.

## 4. Caching

`.htaccess` sets:

- HTML: no cache, so publishing is immediate.
- Hashed JS/CSS and images: one year.
- XML/TXT: one hour.

If Hostinger's CDN is enabled, purge it after a deploy if the new HTML does not appear.

## 5. Search Console

After the first deploy with this architecture:

1. Inspect `/`, `/blog/`, `/hire/` and three posts; confirm the canonical matches the URL.
2. Resubmit `sitemap.xml`.
3. Request indexing for `/hire/`, `/blog/` and the five strongest posts.
4. Expect the old date-prefixed redirect URLs to fall out of the index.
5. Review "Page indexing" reasons in two weeks. If "Crawled – currently not indexed" persists on posts, improve sourcing and internal links rather than resubmitting.

## 6. Rollback

Before deploying, keep the previous build:

```bash
cp -R dist "dist-backup-$(date +%Y%m%d-%H%M)"
```

To roll back, restore that directory's contents to `public_html/`. The generated files are deterministic from the git revision, so rebuilding the previous revision is usually simpler.

## Inference Weather email

Use PHP 8.1+ with PDO SQLite, SimpleXML and cURL on the production host. Keep the public RSS feed at /feed.xml. The job reads newsletter.xml and newsletter-template.html from disk.

1. The verified domain is abrarakhunji.com. The default Inference Weather segment is 0540aa29-4146-4ed1-8d5c-b18f9a82f347. Disable open and click tracking. Use a dedicated Resend workspace for the newsletter so global unsubscribes remain isolated. Use the verified sender and provide the actual public postal address in the private configuration for the email footer.
2. Beside public_html create a persistent inference-weather directory with mode 700, writable by the site PHP user. Store config.php there with mode 600. Use a server-only Resend key with contacts, emails and broadcast access. Never put it in Vite or the deployment directory.

    <?php return ['key' => 'REPLACE_ON_SERVER', 'mailing_address' => 'YOUR PUBLIC BUSINESS MAILING ADDRESS'];

3. `npm run build` turns signup on. To publish without it, build with VITE_NEWSLETTER_ENABLED=false. Publish the generated site including api/newsletter.php and api/edition.php. Keep the private directory across deployments. Back up state.sqlite privately. It stores pending addresses, temporary rate limits and delivery history.
4. Run php public_html/api/newsletter.php initialize once from the domain directory before accepting subscribers. This records the current feed without sending. Schedule php public_html/api/newsletter.php deliver daily at 03:30 UTC (09:00 Kolkata) using absolute paths. Monitor errors and retry failed jobs with the same command. Check queued broadcasts in Resend for delivery failures.
5. Keep slugs stable and rebuild on publication. The feed holds 25 entries. Run the job before more than 25 new posts accumulate. Confirm signup and unsubscribe with a controlled inbox before opening signup publicly.

## Letters from the Contact page

`api/contact.php` emails each letter to abrar@abrarakhunji.com, with the writer's address as reply-to. It reads the same private `inference-weather/config.php` as the newsletter, so it needs no new key. It creates `letters.sqlite` in that folder for hourly limits, which holds hashed addresses only. Letters themselves are not stored.

After deploying, send one letter from `/contact/` and check that it arrives and that replying goes to the writer. Failures are in the PHP error log as "Letter failure".

Vite does not run PHP, so sending from `npm run dev` or `npm run preview` always shows the "didn't go through" message.
