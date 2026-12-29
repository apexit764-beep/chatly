# Qhub — منصة المحادثات متعددة القنوات

## Project Overview
Arabic RTL multi-channel chat/support platform. Brand name: **Qhub** (previously Sekaa).

## Tech Stack
- **Frontend**: Vite 5 + React 18 + TypeScript + Tailwind CSS
- **State**: Zustand
- **Language/Direction**: Arabic (ar), RTL layout
- **Build output**: `dist/`

## Deployment
Three deployment targets:

1. **VPS (primary)**: `qhub-client.apexes.click`
   - Path: `/var/www/apexes.click/qhub-client/`
   - Assets are served from `/assets-v2/` (set by `build.assetsDir` in `vite.config.ts`)
   - SPA routing: each route has its own `index.html` copy — **120 HTML files as of
     build `bc08952a`** (119 `index.html` + `404.html`), and the tree is **nested**, not
     flat. Do not work from a remembered count; enumerate the
     tree with `list_dir` every deploy, because routes get added to the server over time.
     The count has moved repeatedly (114 → 115 → 119 → 115 → 120), which is the point:
     treat every number written here as stale and re-enumerate. Two of those swings were
     undercounts, not server changes — a session recorded 115 after missing the four
     copies under `dashboard/finance/`, so **recursing only one level is not enough**:
     any directory in the tree may itself hold subdirectories. Publish every copy you
     find rather than guessing which ones changed — republishing is idempotent.
     A route added in the app has no directory on the server until a deploy creates
     one — `deploy_from_url` makes missing parents, so publish the new path explicitly
     rather than leaving it to the `404.html` fallback (`channels/tiktok` was created
     this way at `bc08952a`). The breakdown below was fully enumerated at `bc08952a`
     and sums to the live total, but it is a map of the tree's shape, not a checklist:
     - root `index.html` + `404.html` (2) — the build emits no `dist/404.html`; the
       server's copy is just `index.html`, so publish `dist/index.html` to it
     - 43 top-level client routes
     - `settings/` × 6 (`api`, `appearance`, `general`, `languages`, `notifications`, `security`)
     - `channels/` × 17 (`email`, `gmail`, `instagram`, `messenger`, `new`, `outlook`,
       `salla`, `shopify`, `smtp`, `telegram`, `tiktok`, `whatsapp`, `widget`,
       `woocommerce`, `x`, `yahoo`, `zid`) — `x` is a dead route kept in sync; the app
       now ships TikTok in its place
     - `reports/` × 2 (`overview`, `ratings`), `team/roles`, `campaigns/templates`
     - `dashboard/` × 23 subroutes, of which `dashboard/finance/` holds a further 4
       (`billing`, `clients`, `payments`, `plans`) — a nested copy of the route set
       from an older router layout
     - 21 admin subroutes (`admin/index.html` is counted among the 43 top-level)
   - All route HTML files must be updated together on deploy to avoid version mismatch.
     **A missed nested copy does not fail loudly**: it still loads, from whatever old
     `/assets/` bundle it points at, so that one route silently serves a months-old app
     while every other route is current. Its build id also disagrees with `version.json`,
     so the version-check script reloads it on a timer. This bit us on
     `/settings/security` — it was stuck on build `26696f1b` long after the rest moved on.
   - Use VPS Server MCP tools to read/write files on production

### Deploy order (must not be reordered)
Assets are served with a long immutable `max-age`. If `index.html` goes live while
any chunk is still missing, browsers cache the **404** and keep replaying it even
after the file is uploaded — the app then renders a blank page with
`Failed to fetch dynamically imported module`, and reloading never clears it.

So always:
1. Upload **every** file in `dist/assets-v2/` first.
2. Run `npm run verify:deploy` — it fetches each asset from the live site and
   compares status, size, and content-type against the local build. Do not
   continue while it reports failures.
3. Only then publish `index.html` (**every** copy — enumerate the tree, don't assume
   a count) and `version.json` last.

Only changed files need uploading: the entry is built as `assets-v2/index.js` (fixed name), so a
change that touches only app code in the entry renames no other chunk. `index.html` loads a hashed
copy (`index-<hash>.js`) and an import map points the chunks' `./index.js` imports at it (see
`stableEntryPlugin` in `vite.config.ts`). Upload both `index.js` and its hashed copy every deploy, and
list new or changed files with `git diff --name-status HEAD~1 -- assets-v2 | grep -v '^D'` on the
deploy commit, not by comparing names by eye.

Files at the `dist/` root other than the HTML and `version.json` — the favicon
`qhub-logo.svg` — are not under `assets-v2/`, so step 1 misses them. Upload them
with the assets whenever they change; `index.html` links the favicon by that name.

Since `verify:deploy` cannot reach the domain from the agent proxy, diff the list of
files you actually uploaded against `ls dist/assets-v2` before touching any HTML —
doing that by eye misses files. It caught `channelTypes-vTlv0ltc.js` on build `793b4e4b`.

Keep `index.html` and `version.json` on the **same** build ID at every moment.
A mismatch makes the version-check script reload in a loop.

**If a bad deploy already poisoned users' caches**, uploading the missing files is
not enough — those URLs are dead in any browser that saw the 404. Bump
`build.assetsDir` (`assets-v2` → `assets-v3`), redeploy the whole directory, and
repoint every `index.html`. Fresh URLs have no cache entry anywhere.

2. **Netlify**: configured via `netlify.toml`

3. **GitHub Actions**: `.github/workflows/deploy.yml` builds and force-pushes `dist/` to `deploy` branch

## Cache Busting
- `vite.config.ts` includes a `versionCheckPlugin()` that:
  - Generates `version.json` with a unique build ID per build
  - Injects an inline script into `index.html` that polls `version.json` on visibility change + every 5 minutes
  - Auto-reloads the page when a new build is detected
- `netlify.toml` sets proper HTTP cache headers (no-cache for HTML/version.json, immutable for hashed assets)

## Build Artifacts in Git
These files are tracked and change on every build — commit them after building:
- `vite.config.js`, `vite.config.d.ts`
- `tsconfig.tsbuildinfo`, `tsconfig.node.tsbuildinfo`

## Key Aliases
Path aliases configured in `tsconfig.json` and `vite.config.ts`:
- `@/` → `./src/`

## Commands
- `npm run dev` — dev server
- `npm run build` — production build to `dist/`
- `npm run preview` — preview production build
- `npm run verify:deploy` — check every built asset is correctly served in production (run before publishing `index.html`)
