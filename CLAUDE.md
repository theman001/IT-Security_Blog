# IT Security Blog — Renewal (CLAUDE.md)
Brand: **TheMan의 Patch Notes** (en: TheMan's Patch Notes), subtitle `IT Blog` (home title keeps `TheMan의 Patch Notes - IT Security Blog`, owner decision 2026-12-04), post `<title>` is the bare post title (no suffix, owner decision 2026-12-04; og:site_name stays), tagline 기술을 읽고, 생각을 적는다. Single source `src/lib/site.js` (router, header, edge `seo.js`); `index.html`/`public/404.html` are static copies kept in sync by `tests/unit/site.test.js`. The repo/project name stays IT-Security_Blog.

Repo: `theman001/IT-Security_Blog`. Work branch: `renewal`. The user merges `renewal` -> `main` via PR.
Detailed rules live in the `blog-platform` skill (`.claude/skills/blog-platform/SKILL.md`); read it before any work.
Docs: `docs/api.md` (API + edge routes), `docs/dev.md` (local dev, Pages settings), `docs/seo-strategy.md` (SEO strategy + implementation/file map), `docs/seo.md` (Naver/Google, cache purge, Lighthouse), `docs/post-merge-checklist.md`, `docs/contents-repo.md` (Blog_Contents), `docs/briefing-repo.md` (Blog_Briefing + n8n + DB grants), `docs/domain-migration.md` (taeuk.site expires 2027-01: move images first, then the blog, 301, Search Console/Naver), `docs/backlog.md` (future work: analytics/ads, favicon, sponsor widget is done), `docs/PLAN.md`, `DESIGN.md` (시안 A tokens and component rules, owner spec 2026-12-13: Cloud White paper + navy ink, Skyblue for what can be pressed, Scarlet for "here / the key point", deep navy dark; section colors only as section tags/dots; 8-point grid for spacing and sizes, line heights rounded to 4px via `--lh`, owner 2026-12-28, `DESIGN.md` 3; sky link text below 4.5:1 is an owner exception).

## 1. Overview and architecture
- Frontend: Vanilla JS (ES modules), HTML5, CSS variables, Vite. NO React/Next/frameworks or framework-specific skills.
- Routing: History API (`pushState`) SPA. No hash URLs.
- Host: Cloudflare Pages + Pages Functions (`/functions`). Production = `main` (auto-deploys on push).
- Data: Neon Serverless Postgres (`reports`, `categories`, `briefings`), markdown stored in DB. DB is read from Functions only, via `neon(env.DATABASE_URL)` with a SELECT-only role (`app_reader`). The browser gets `/api/*` JSON only.
- Rendering: client-side `marked` -> `DOMPurify` -> `Prism.js`, in steps for TBT: `renderMarkdown` is async and yields (`src/lib/yield.js`) before marked and before DOMPurify, post/briefing pages yield before the insert, Prism highlights one code block per task after the block chrome. Fonts (Pretendard, Gowun Batang for essay titles and the essay body, JetBrains Mono 400/500 for code, dates and paths; the logo is Pretendard 800) are self-hosted npm packages in `src/styles/fonts.css`, loaded after first render. Long tech/briefing articles skip off-screen blocks (`content-visibility: auto` in `article.css`, the main TBT fix; in a briefing the blocks inside each `section.b-sec`, not the section, and each news item of a `.b-items` list on its own; the router renders the blocks above an anchor before jumping, and re-jumps a first-load deep link after each webfont batch until the reader scrolls); the home feed's date groups (`.home-day`, `home.css`) skip the same way.
- SEO at the edge: every HTML route goes through Functions + `HTMLRewriter` on the `index.html` shell (title, description, canonical, OG/Twitter, the site header via shared `src/lib/site-header.js` on every page so nothing shifts when the SPA mounts it, plus the footer links (About, 문의하기, 개인정보처리방침) from shared `src/lib/site-footer.js` as a `hidden` `<footer class="site-footer">` so crawlers without JS reach those pages; the SPA reveals it after the first render; home/section/category pages prerender their post lists (section/category also the visible `<h1 class="list-title">`; the home h1 shows the tagline with the site name in a visually hidden `.home-sr` span) through the shared pure `src/lib/home-view.js`/`src/lib/list-view.js` and inline the payload as `#home-data`/`#list-data` (the SPA uses it once, no `/api` call; the 더 보기 button is a crawlable `<a href="/<path>?cursor=…">`, `?cursor=` pages are `noindex` with their own canonical, a bad or past-the-end cursor is a 404; if the DB fails, home/sections fall back to meta + hidden `<h1>` at 200 + `no-store`, categories keep the 500 shell); post bodies and the /about, /privacy, /contact bodies are rendered at the edge into `<article … data-prerendered>` (`functions/_lib/body.js` `renderBodyHtml`; raw HTML, character references other than `&amp; &lt; &gt; &quot; &#39;` in URLs, and attribute values DOMPurify would rewrite make it return null, so the SPA renders that body with DOMPurify as before; the SPA adopts the server body once on first visit via `src/lib/server-body.js`, and the takeover must not move it: posts reserve the collapsed mobile TOC in `postLayoutHtml` (>= `TOC_MIN` h2/h3, not essays) and the edge sends the code-block chrome (`withCodeChrome`; the client only adds the copy button), and the router keeps the first block in view on a mid-post reload; `%MAIL%` becomes `<span data-mail>메일 주소</span>` at the edge (no address in server HTML) and `withMail` in `src/lib/mail.js` turns it into the mail link; briefings are not prerendered; `<main>` content is wrapped in `<!--email_off-->` so the zone's Cloudflare Email Obfuscation does not rewrite addresses in bodies); the hidden `<h1>` in `<main>` (`.list-sr`) on those three static pages is used only when rendering fails; favicon `<link>` hrefs made absolute from `SITE_URL` for Naver; posts also JSON-LD `BlogPosting`, a prerendered post header via shared `src/lib/post-header.js`, and the API payload inlined as `<script id="post-data">`). sitemap/rss generated from the DB; `robots.txt` is the static `public/robots.txt` (allow all + the production `Sitemap:` URL hard-coded, change it on a domain move). Unknown paths: real 404 (SPA shell + `noindex`); `/categories/<section>` -> 301 `/<section>`. Origin comes from env `SITE_URL`.
- Publishing = Blog_Contents `main` -> GitHub Actions sync -> Neon (no rebuild of this repo). Edge cache up to 10 min via the Workers Cache API wrapper `functions/_lib/cache.js` (200/301 600s, 404 60s; never 5xx/405/400/no-store; `s-maxage` alone does not cache Function output; debug header `X-Edge-Cache`); purge via Cloudflare Purge Cache for instant refresh (`docs/seo.md`). Success headers carry `stale-while-revalidate=60`.
- Daily briefing: private repo `Blog_Briefing` (n8n commits `briefings/YYYY/YYYY-MM-DD.md`) -> Actions sync (role `briefing_writer`) -> Neon `briefings`. Pages `/briefing[/YYYY-MM-DD]` + `/api/briefings*`, header menu 브리핑 (About stays in the footer), home shows only the latest title (the briefing strip), the page header carries an AI disclosure (`BRIEFING_NOTE` in `src/lib/briefing.js`; About has an "AI 활용" section). Always `noindex`, never in sitemap/RSS/robots.txt. See `docs/briefing-repo.md`.

## 2. Commands
```bash
npm ci                 # clean install (must pass; Cloudflare runs it)
npm run dev            # Vite :5173, proxies /api to :8788 (needs pages:dev running)
npm run pages:dev      # vite build + wrangler pages dev dist -> :8788 (Functions + DB)
npm run build          # -> dist/
npm run test:unit      # node --test tests/unit/*.test.js (no network, no DB)
npm test               # test:unit + Playwright e2e (tests/e2e, API mocked, starts Vite :5173)
npm run test:edge      # build + wrangler on :8799 + real DB: 404/meta/sitemap/rss (skips w/o DATABASE_URL)
npm run lint:tokens    # no hard-coded color/space/radius/font outside tokens.css
npm run check:bundle   # runs vite build first (SKIP_BUILD=1 to reuse dist/), then dist/ must not contain DB URL/driver/role strings
.venv-tools/bin/python script.py   # ad-hoc Playwright (webapp-testing skill)
```
Local secrets: copy `.dev.vars.example` -> `.dev.vars` (gitignored). See `docs/dev.md`.
Env vars (Cloudflare Production and Preview are separate lists; apply from the next deployment): `DATABASE_URL` (required, `app_reader`), `SITE_URL` (required in Production, e.g. `https://<domain>`; canonical/sitemap/RSS/OG origin, falls back to request host), `NAVER_SITE_VERIFICATION` (optional, injects the Naver meta tag), `NODE_VERSION=22` (build).

## 3. Directory layout
```
functions/         Pages Functions (import from src/ only the pure chains: post-header.js (escape, urls, dates, related-card), briefing.js, site-header.js, site-footer.js, home-view.js (post-card, support-box, dates), list-view.js, markdown-core.js, components/post-card.js, content/sections.js, and the constants in lib/site.js; `_lib/body.js` is the edge body renderer, `_lib/static-pages.js` is GENERATED by `node scripts/static-pages.mjs` from `src/content/*.md`)
  api/briefings/[[date]].js, briefing/[[date]].js   briefing API + noindex HTML
  api/posts, api/categories   JSON API (catch-all [[slug]]/[[path]]); api/link-preview.js (external link card metadata, guarded fetch)
  _middleware.js              every Function response: Referrer-Policy, X-Frame-Options, Permissions-Policy; X-Robots-Tag noindex on *.pages.dev and /api*
  posts/[[slug]].js           post HTML: meta + JSON-LD + prerendered header + inline payload; 404 if missing
  [[path]].js                 catch-all: /, /about, /privacy, /contact, sections, /categories/*, assets, 404, bare /api 404
  sitemap.xml.js rss.xml.js
  _lib/   handlers (API), edge-handlers, queries (SQL), seo (meta/sitemap/RSS), shell (HTMLRewriter),
          http (JSON + cache headers), cache (Cache API wrapper), slug, cursor, excerpt, sections, db
src/               main.js, router.js, pages/ (home, section, post, briefing, about, not-found), components/, render/ (markdown, code blocks, briefing-layout),
                   lib/ (api, escape, theme, urls, dates, post-header, site-header, briefing, mail, motion + anime (dynamic import)), content/ (sections.js, about.md), styles/ (tokens.css + per-area CSS, fonts.css)
tests/unit/        node --test (handlers, queries, edge, seo, http, slug, cursor, excerpt, escape, urls, post-header, site-header, headers, lint, bundle)
tests/e2e/         Playwright specs (API mocked via tests/fixtures/api/*.json); tests/fixtures/
scripts/           check-tokens.mjs, check-bundle.mjs, test-edge.mjs (+ lib/), og-image.html (source of og-default.png, docs/dev.md)
public/            _headers (immutable /assets/*), _routes.json (Functions skip /assets, favicon.*, apple-touch-icon, og-default.png, robots.txt), robots.txt (static), 404.html, favicon.svg/.ico, apple-touch-icon.png, og-default.png (1200x630 og:image for every page)
docs/              api.md, dev.md, seo.md, post-merge-checklist.md, contents-repo.md, briefing-repo.md, backlog.md, PLAN.md, superpowers/specs/
.claude/skills/    vendored reviewed skills + blog-platform; .claude/SKILLS.lock.md = provenance
DESIGN.md          design tokens contract + 시안 A component rules (single source for color/space/radius/font/motion)
```

## 4. Absolute rules
1. NEVER commit or push to `main`. Work on `renewal`; check the preview `https://renewal.it-security-blog.pages.dev`. Only the user merges the PR. (History rewrite was a one-off, already done.)
2. Secrets: allowed in chat; in code/commits/logs only after user approval. Default home: Cloudflare env var `DATABASE_URL` + local `.dev.vars`. Never print secret values or full post bodies when inspecting the DB.
3. Ask before hard-to-reverse actions: history rewrite, force push, DB writes/schema changes, mass deletes, installing third-party skills.
4. No third-party skill without review (section 6). No `curl | bash`, no `npx skills add -g -y`.
5. Design token contract: color/space/radius/font only via CSS variables from `DESIGN.md`/`tokens.css`. No hard-coded values.
6. Do not say "done" before verifying: build passes, Playwright passes, checked in a real browser/preview.
7. SQL: parameter binding only; body only in post detail; dates via `to_char(created_at,'YYYY-MM-DD')`.
8. XSS: markdown through DOMPurify; every other DB field through `escapeHtml()`/`textContent`.
9. Env var changes apply only to the next deployment; Preview and Production vars are separate.

## 5. Skill roles (non-overlapping)
| Skill | Source | Role |
|---|---|---|
| find-skills | vercel-labs/skills | search and propose skills; install only via section 6 |
| ui-ux-pro-max | nextlevelbuilder | the ONLY owner of design-system generation; record results in `DESIGN.md`; never `--persist` |
| impeccable | pbakaus | REVIEW ONLY: critique, audit, polish, distill. Never `init`/`document`-style commands that write `DESIGN.md`. Hooks off, telemetry off. May create `PRODUCT.md` |
| webapp-testing | anthropics/skills | Playwright rendering/behavior checks (Python venv `.venv-tools/`) |
| claude-seo | AgriciDaniel | SEO diagnosis + priority plan. NOT installed unless the user installs it via `/plugin` (reviewed SHA in SKILLS.lock.md); implementation is ours |
| superpowers | obra | brainstorming -> writing-plans -> subagent-driven-development -> review orchestration; finish branches via PR only, never local merge to `main` |
| blog-platform | this repo | project rules (API, SQL, cache, deploy, XSS, routing, tokens) |

Design-system owner is UI UX Pro Max alone. Impeccable reviews; it does not design. Find new skills with find-skills, but they still need review.

## 6. Skill review procedure (every new skill)
1. Re-read the repo README install method. 2. `git clone --depth 1` into a temp dir, record SHA. 3. Read SKILL.md, scripts, install scripts, hooks, postinstall; report runtimes, network/telemetry, global changes, files created. 4. Install only after user approval (pure skills: copy the reviewed SHA to `.claude/skills/<name>/`; plugins: the user runs `/plugin ...`). 5. Update `.claude/SKILLS.lock.md`. 6. Verify plugin-installed SHA equals the reviewed one.

## 7. Workflow
brainstorming (one question at a time) -> writing-plans (`docs/PLAN.md`) -> sequential foundation work (Functions API + client, `tokens.css`, layout/router, theme + no-flash script, markdown pipeline) -> parallel page work in git worktrees via subagent-driven-development (home, post, category, static, 404; subagents use tokens only and REPORT needed changes to shared files: tokens, common components, router) -> two-stage review per task (spec compliance, then code quality) -> Impeccable critique + audit -> verification (tests, preview) -> PR to `main` (user merges).
Status: implementation, edge SEO, tests and docs are done on `renewal` (Lighthouse mobile on preview 2026-12-08 after the color redesign: Perf 94-100, A11y 100, BP 100, SEO 100 apart from the preview's intentional noindex; per-page table in `docs/seo.md`). Impeccable audit re-run on the preview 2026-12-08: 18/20 (see .claude/SKILLS.lock.md); critique not run. Daily briefing feature implemented on `renewal` (spec `docs/superpowers/specs/2026-12-02-daily-briefing-design.md`); user-side setup (Neon SQL, Blog_Briefing secret, n8n nodes) is in `docs/post-merge-checklist.md`. UI v2 (owner spec `blog-ui-v2/PROMPT.md`, reference folder gitignored) done on `renewal` 2026-12-10, one commit per step (tokens, header/footer, home, lists, post, briefing, essay, static pages + states, verification): `<head>` and status of 18 routes unchanged, local Lighthouse mobile home 97-100 / briefing 95-96 / posts 98-100, 72 screen views (390/768/1280, light/dark) without overflow, overlap or contrast issues. Preview Lighthouse mobile after the push (2026-12-10/13): Perf 91-100 (briefing median 92, it varies 84-96), A11y 100, BP 100, SEO 100 apart from the preview's noindex (`docs/seo.md` 6). 시안 A (UI v3, owner spec `blog-ui-v3/PROMPT.md`, reference folder gitignored) done on `renewal` 2026-12-14, one commit per step (tokens, header/footer, home, lists, post, essay, briefing, static pages, verification + docs): `<head>` and status of 18 routes unchanged, 72 screen views (390/768/1280, light/dark) without overflow or overlap, contrast below 4.5:1 only in sky link text (owner exception), theme kept across reload and navigation, local Lighthouse mobile Perf 89-100 (briefing median 93), A11y 95-100 (only sky text fails), BP 100 (`docs/seo.md` 6). Remaining: PR to `main` (controller opens, user merges), then `docs/post-merge-checklist.md` (set `SITE_URL` in Production, Naver/Google registration, remove `sample-*` posts, optional `llms.txt`).

## 8. Known data facts (see docs/api.md, docs/contents-repo.md)
- One `reports` table; sections are the first slug segment: `tech` | `trends` | `essays`. Slugs and category slugs are FULL paths (e.g. `tech/security/reversing/01-kakao-auth`), lowercase-hyphen in the new Blog_Contents structure, still matched case-sensitively/exactly. No `contents` wrapper.
- `reports.updated_at` (nullable date, CHECK `>= created_at::date`, added 2026-12-04 by `docs/sql/reports-updated-at.sql`): the revision date from front matter `updated`, written by the Blog_Contents sync. Post detail returns it as `post.updated`; it feeds the meta line (`수정 …`), JSON-LD `dateModified` and sitemap `lastmod` (each falls back to the publish date).
- `reports.related_slug` (nullable text): an essay links to the post that prompted it; the API returns `related` (target) and `relatedBy` (posts pointing here). A missing target must render fine.
- `tags` is `text[]`; `author_type` is `admin`; `created_at` is a naive date-only timestamp -> `to_char(created_at,'YYYY-MM-DD')`. `categories` has no order column (sorted by slug; section copy lives in `src/content/sections.js`, mirrored in `functions/_lib/sections.js`, a unit test keeps them equal). `categories.description` (nullable text, `docs/sql/categories-description.sql`, 2026-12-08) is the `_category.md` `description`, required by the Blog_Contents sync for sub-categories; the category page shows it under the title (`.list-desc` in `src/lib/list-view.js`, no line when empty) and the edge uses it as the meta description, else a generated one.
- Titles may contain `<`, `>`, `&`: escaping is required.
- The Blog_Contents sync has already replaced production DB content with new sample posts (`sample-*`); the old live frontend reads the same DB. Do not write to the DB from this repo.
- `briefings(date date PK, content_md text, updated_at timestamptz)`: written ONLY by the Blog_Briefing sync (`briefing_writer`); this site reads it as `app_reader`. Title is derived from the date (`src/lib/briefing.js` `briefingTitle`), not stored. The body is AI-generated untrusted markdown: DOMPurify only, no images (`renderMarkdown(md, { images: false })`). Neon Data API roles `anonymous`/`authenticated` have no grants (all public tables + default privileges revoked 2026-12-02). SQL in `docs/sql/briefings.sql` is run by the user (never print or commit the password).

## 9. Definition of done
- [ ] No DB credentials in the working tree or browser bundle. Git history (origin/main and renewal) still contains the old `app_reader` password string; the owner decided on 2026-12-04 not to rotate it (risk accepted, `docs/post-merge-checklist.md` section 7)
- [ ] All non-markdown fields escaped; XSS tests pass
- [ ] Publishing works by DB INSERT only
- [ ] `/posts/*` first HTML has unique title, description, OG, JSON-LD
- [ ] sitemap.xml, robots.txt, rss.xml work; unknown paths are real 404
- [ ] Lighthouse mobile: Perf >= 90, A11y >= 95, Best Practices >= 95, SEO >= 95
- [ ] Text contrast >= 4.5:1 everywhere; sky link text (`--color-link`, light #6CC0EE ~1.9:1, dark #1A73A8 ~3.6:1) is an owner exception (시안 A, 2026-12-13; locations in `DESIGN.md` 1)
- [ ] Korean body renders in the chosen webfont
- [ ] Hard-coded color/space grep = 0
- [ ] Playwright suite fully green
- [ ] CLAUDE.md, README.md, docs/api.md, SKILLS.lock.md, blog-platform skill up to date
- [ ] PR body: summary, preview URL, screenshots, test results, remaining work, rollback (Pages dashboard previous deployment, or revert merge commit)
