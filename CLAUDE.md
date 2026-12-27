# CLAUDE.md — GGPoGo project working guide

Read by Claude Code (and any AI assistant working in this repo) as persistent project context. Kept tight and operational — deep detail lives in the reference docs linked at the bottom. If those disagree with this file, they win.

---

## Community context

**GGPoGo** — the Garden Grove Pokémon GO community, founded January 21, 2024. 9,100+ members. Eric (founder, primary organizer) is a Niantic Community Ambassador; Daniel (Ironbear1777) is co-ambassador. Contact: gardengrovepogo@gmail.com.

**Content rules for anything user-facing:** don't endorse dataminers, unofficial map trackers, or paid third-party raid services. Only link official Niantic sources and well-established community tools.

---

## What this repo is

Mixed workspace for two interconnected projects:

1. **Event Tools** — single-file React 18 UMD + Babel Standalone + Firebase compat SDK web app. Deployed as a WordPress Custom HTML block on ggpogo.com/event-tools/. No build pipeline.
2. **GGPoGo.com website** — WordPress + **Blocksy** + Gutenberg, "3a papercraft" design language. Canonical stylesheet pasted into Appearance → Customize → Additional CSS. Per-page Custom HTML blocks for Events, Map, etc. The stylesheet itself lives in the separate `ggpogo-website` repo, not here.

   Astra is gone. It was the pre-3a theme and was deleted from the server on 2026-12-27 along with Hello Elementor, Ipsum, Twenty Twenty-Three and Twenty Twenty-Four. Only **Blocksy** (active) and **Twenty Twenty-Five** (fallback) remain installed. Anything in this repo still describing an Astra-era build is historical.

---

## Session start

1. `git status` and `git log --oneline -5` — orient to current state
2. Skim this file
3. For Event Tools work: consult `event-tools/ggpogo-engineering-reference.md`
4. For website work: consult `website/ggpogo-website-handoff.md`
5. For historical detail on any file: check its `*-CHANGELOG.md`

---

## Repository layout

As of 2026-09, root files are organized into per-project folders instead of sitting loose at repo root. Each canonical file is still a single non-versioned name — always edit these directly.

| File | Purpose |
|---|---|
| `event-tools/event-tools.html` | Current Event Tools app |
| `event-tools/ggpogo-engineering-reference.md` | Event Tools authoritative reference |
| `event-tools/ggpogo-event-tools-CHANGELOG.md` | Full Event Tools history |
| `event-tools/ggpogo-event-tools-engineering-breakdown.md` | Event Tools session-level engineering log |
| `event-tools/firebase-database-rules.json` | Firebase RTDB rules |
| `event-tools/roles-import.json` | One-off Firebase roles import payload |
| `website/events-sections.html` | Events page Custom HTML block |
| `website/ggpogo-map-page-engineering-breakdown.md` | Map page engineering breakdown — **historical only**, describes the retired June 2026 Google My Maps version |
| `website/ggpogo-website-handoff.md` | Website state + open items |
| `website/ggpogo-brand-guide.html` | Brand/style reference doc |
| `workers/campfire-cors-proxy-worker.js` | Campfire Tools CORS proxy + scheduled stats refresh (Cloudflare Worker) |
| `workers/CALENDAR-SYNC-STATUS.md` | Calendar Sync retirement record — **the Worker is gone**, see below |
| `commit.bat` | Version tagging + push automation (root — run from repo root) |
| `apps-script/monthly-codes-import/` | Daily Apps Script that adds the CA team's monthly passcodes to `cd:codes` (runs in gardengrovepogo@gmail.com) |

**`ggpogo-site-styles.css` and `ggpogo-site-styles-CHANGELOG.md` are no longer in this repo.** The site-wide stylesheet migrated to the separate `ggpogo-website` repo (`deliverables/ggpogo-site-styles.css`, `docs/CHANGELOG.md`) as part of the 3a redesign — see that repo's handoff doc. Don't recreate these files here.

**`ggpogo-map-page.html` is no longer in this repo.** The `/map` page (WP 319) migrated to the `ggpogo-website` repo, where it is **generated, not hand-edited**:

- `tools/park-map/template.html` — the source of truth. Edit here.
- `tools/park-map/build.py` — embeds `data/park-pois.json` and `data/next-event.json`, writes `deliverables/park-map-block.html`.
- `deliverables/map-page-block.html` — the full page block that gets pasted into WP 319.
- `.github/workflows/poi-refresh.yml` and `event-refresh.yml` keep the data current on a schedule.

The copy that used to live here was the retired v1.3 Astra-era build (Google My Maps embed, `gg-page-header`/`gg-map-card` classes the 2.x stylesheet no longer defines). Pasting it into WP 319 would wipe the interactive map. Don't recreate it here, and **never hand-edit the generated block** — fix the template and rebuild, or the next refresh silently reverts you.

**Calendar Sync is retired (2026-12-22).** The Event Tools panel was removed in v2.25.x, the Cloudflare Worker is deleted (its URL now 404s), and the `calendarSync:*` / `settings:calendarSync` Firebase paths are gone from both the rules and the database. The GGPoGo Events calendar is maintained solely by the **scheduled-task pipeline** now. Don't rebuild the panel or redeploy the Worker without reading `workers/CALENDAR-SYNC-STATUS.md` first — the Worker duplicates events unless an adoption step is built, which is why it was retired.

**`archive/` subdirectories** — every prior versioned build. Read-only in practice; never edit archived files, never resurrect one at root.

```
archive/
├── calendar-sync-worker/ (retired Worker v1.1.0, unshipped v1.2.0, breakdown doc)
├── engineering-reference/
├── events-sections/
├── firebase-rules/
├── homepage-b/           (deprecated experiments — includes the abandoned v1 root copy)
├── site-styles/
├── website-handoff/
└── wordpress-block/
```

**Sibling repo:** `ggpogo-pokemon-icons` (public, badge art library used by the Passport system). Naming convention: lowercase, spaces→hyphens, periods/apostrophes dropped, gender symbols→`-f`/`-m`. Served via `raw.githubusercontent.com`.

---

## Working conventions

### Version discipline (Event Tools — non-negotiable)

Every distinct HTML delivery bumps the version in **both** the filename intent AND the `APP_VERSION` constant. Never reuse a version — not even for same-session fixes to an undeployed build. Bump patch (`v2.13.4` → `v2.13.5`). Version is the audit trail; a bad paste is diagnosed by "what version is showing at the bottom of the live page?"

### Delivery format

Always complete files, never patches or diffs. One source of truth per artifact.

**In-file changelog header convention:** every canonical file (`event-tools.html`, `ggpogo-site-styles.css`, etc.) carries a changelog header showing ONLY the latest version's changes, plus a pointer to the companion `*-CHANGELOG.md` for full history. Replace it wholesale on every delivery — never accumulate multiple versions' worth of notes in it.
- **CSS:** a `/* ... */` block comment at the very top of the file (established convention, see `ggpogo-site-styles.css`).
- **Event Tools HTML:** an `<!-- ... -->` HTML comment at the very top of `event-tools.html`, before the root `<div id="ggpogo-event-tools-root">` (established v2.14.1).

### Scope before code

Eric reviews written scope before code is written. UI changes → show visual mockups first. Structural changes → propose shape, wait for confirmation. Substantive work without scope-first triggers a rework.

### CSS specifically

Reuse existing custom properties. Never introduce a new color token without explicit discussion — the palette is locked.

---

## Pre-delivery checklist — Event Tools HTML

**Every delivery. No exceptions.** Backstops against WordPress Custom HTML sanitizer failure modes that have cost real time.

1. **Zero raw `&&` in the script block.** Sanitizer corrupts `&&` → `&#038;&#038;`. Use nested `if` instead. Grep, count zero.
2. **Zero raw `@` in JS strings.** Encode as `\u0040`. Raw `@` throws SyntaxError.
3. **Zero `confirm()` calls.** Use the `useConfirm` hook.
4. **`APP_VERSION` matches filename version** and is bumped from previous delivery.
5. **Babel Standalone pin present.** Currently `@7.29.7`. Unpinned CDN reference is silent breakage.
6. **`data-presets="react"` on the Babel script tag.**
7. **`/** @jsxRuntime classic */` as the first line of the transformed script block.**
8. **URL construction uses `URL` + `searchParams.set()`,** not string concatenation with `&`. Raw `&` in query strings may be entity-encoded.
9. **`signInWithPopup` only,** never `signInWithRedirect` (requires Firebase Hosting which isn't deployed).

Local `@babel/core` verification does not catch CDN version drift — the pin is confirmed by reading the file.

**Beyond the grep checks**, the chain that has actually caught real bugs, in order:

1. Real `@babel/preset-react` transform of the extracted script block (`verify-transform.js`).
2. `node --check` on the transformed output.
3. **`undefined-check.js`** — walks `Program.scope.globals` on the transformed bundle against an allowlist of genuine runtime globals. This is the one that catches a call to a state setter deleted in a refactor: valid syntax, so Babel and `node --check` both pass, and it would have thrown at runtime. Verified by planting the bug back and confirming it reports.
4. Node simulations of the changed pure functions, extracted from the delivered file rather than retyped.
5. **Render it and look at it.** Serve the real file locally with the four CDN scripts repointed at `node_modules`, load it in Playwright, screenshot. **Install `@babel/standalone@7.29.7` specifically** — npm's latest is 8.x and fails with "importSource cannot be set when runtime is classic", which looks like a bug in the file and is not. Serve with `charset=utf-8` or the preview shows mojibake that is also not real.

---

## Tooling gotchas

- **Describing `&&`/`@` in comments or docs.** `/predeliver`'s checks 1 and 2 grep the whole file, not just the executed script block — so prose that spells out the literal characters `&&` or `@` (in-file changelog headers, code comments explaining a past fix) will trip the same checks meant to catch real bugs. When writing about these in `event-tools.html`, describe them without the literal token — "double-ampersand", "the raw @ character", "the `@` escape" — rather than typing `&&` or a bare `@` directly into the comment text.
- **`\u0040` vs `\\u0040` when using Edit/Write tool calls.** Getting a literal single-backslash escape sequence (e.g. `\u0040`) into a file via a tool call is unreliable if you reflexively double-escape it, as if targeting a JSON string. Typing `\u0040` as the intended replacement text can silently decode to `@` before it reaches the file; typing `\\u0040` to "be safe" can instead land as two literal backslashes. There's no way to reason about this from the tool-call text alone — after any edit meant to insert a literal escape sequence, verify the actual bytes with `Read` (not `grep`, which can normalize backslashes in terminal output) before moving on. If Edit keeps producing the wrong result, drop to a `PowerShell`/`Bash` script that constructs the backslash explicitly (e.g. `[char]92` in PowerShell) instead of continuing to hand-edit escape sequences via find/replace.

---

## WordPress deploy sequences

### CSS
1. Copy full `ggpogo-site-styles.css` from the `ggpogo-website` repo (`deliverables/ggpogo-site-styles.css` — no longer in this repo)
2. WP → Appearance → Customize → Additional CSS → paste (replace all)
3. Publish
4. SiteGround → "Purge SG Cache"
5. Cloudflare → Custom Purge for ggpogo.com
6. Hard reload in incognito

### Event Tools
1. Copy full `event-tools/event-tools.html`. For an agent-driven deploy, **push first and have wp-admin fetch the file from `raw.githubusercontent.com` pinned to the commit SHA**, then write it into the block with `wp.data.dispatch("core/block-editor").updateBlockAttributes()` followed by `savePost()`. The file is ~730KB; fetching it in-page keeps it out of the agent's context entirely.
2. Edit page id 149 → Custom HTML block → paste (replace all)
3. Update
4. Purge caches (same as CSS)
5. Hard reload in incognito
6. **Confirm `APP_VERSION` shows at bottom-left of live page and matches delivery.**

---

## WordPress site administration

As of 2026-12-27 ggpogo.com is connected to WordPress.com via **Jetpack 16.5.3**, so plugin and theme management, site settings and page metadata can be driven through connector tools instead of clicking through wp-admin. Deploying `event-tools.html` is the exception and still goes through wp-admin, because pushing ~730KB of page content through a connector call defeats the point.

Jetpack's own **Protect** (brute-force login) module overlaps SiteGround's Security Optimizer. Jetpack's performance modules (image CDN, lazy loading, Boost) are off and should stay off — Speed Optimizer owns delivery.

---

## Firebase (Event Tools)

- **Project:** `ggpogo-tools-us` (us-central1). Old project `ggpogo-tools` dormant but retained.
- **RTDB:** `https://ggpogo-tools-us-default-rtdb.firebaseio.com`
- **Auth:** Google sign-in only (`signInWithPopup`). Age gate (13+) on first sign-in. Guest mode with warning banner supported.

### Top-level paths

App-feature namespaces use `name:path` (colon-separated):

- `cd:` — **Code Drop** (`cd:codes`, `cd:session`, `cd:claims`, `cd:sessionLog`, `cd:settings`, `cd:history`)
- `gw:` — **Giveaways** (`gw:session`, `gw:prizes`, `gw:entrants`, `gw:draws`, `gw:history`, `gw:templates`)
- `pp:` — **Passport** (`pp:session`, `pp:checkInLog`, `pp:history`)
- `gc:` — **Gacha** (`gc:prizes`, `gc:session`, `gc:spins`)
- `an:` — **Announcements** (`an:current`) — public read, host write
- `pl:` — **Poll** (`pl:session`, `pl:votes/{fp}`, `pl:counts`)
- `sc:` — **Schedule** (`sc:items/{pushId}` public read / host write; `sc:templates/{pushId}` host-only both ways)
- `stats:` — **Meetup Stats** and **Trainer stats**, host-only (`stats:settings`, `stats:cache`, `stats:snapshots`)
- `settings:` — Public-readable feature settings (`settings:branding`, `settings:passport`)

`stats:cache` is written nightly by the Worker cron and **deliberately carries no names** — members are stripped to `{id, rsvp_status}`. Trainer stats holds names in memory only and never writes them back. Keep it that way: that node is readable by any signed-in user at the rule layer.

**Trainer stats pulls live, with names, on purpose (decided 2026-12-27).** It has been suggested more than once that it should read a cron-written host-only node instead, to cut how often names cross the wire. Don't. Live check-in data is the point during an event — raffles and giveaways are run off who is actually present right now, and nightly data cannot do that. The exposure this was meant to reduce is already handled by the Worker's host gate. If the traffic ever genuinely needs cutting, fetch names lazily when the roster or report is opened rather than taking the screen off live data.

Identity paths use plain hierarchy (no colon):

- `users/{uid}/` — profile, trainerName, linkedClientIds, activity subtree, passport subtree
- `roles/hosts/{uid}` — boolean host flag (console-managed, no client writes)
- `migrations/{oldId}` — write-once legacy UUID migration fallback

### Rules audit note

Host-only paths (`cd:history`, `gw:history`, `gw:draws`, `stats:*`, `gw:templates`, `sc:templates`) currently use `auth != null` — any signed-in user could read/write them at the rule layer. Acceptable *so far* because they're only referenced from host-only UI components non-hosts never see, and because `stats:cache` holds no names. Tightening these to check `root.child('roles/hosts').child(auth.uid).val() === true` is on the backlog, and is the obvious next security step now that the proxy itself is gated.

Full path detail, per-item shapes, and the write-constraint expressions live in `event-tools/ggpogo-engineering-reference.md` and `event-tools/firebase-database-rules.json`.

---

## External integrations

- **Google Calendar ID:** `0b71cbdb2aa62006ef5ae863c91dfe647ae938a078ab0971a77c9b0d8910cbdc@group.calendar.google.com`
- **Calendar API key:** `AIzaSyAQjDnfy-kcFX4T6yyq96fgw5RWTze6Xdc` (Calendar API only). In JS files it must be encoded — the `@` in the Calendar ID is `\u0040` (see pre-delivery checklist item 2).
- **Campfire deep link:** `https://campfire.onelink.me/eBr8?af_dp=campfire://&af_force_deeplink=true&deep_link_sub1=cj1jbHVicyZjPTM3NzgzYzEyLWYzNWYtNDg4Yy04ZmQxLTM2ZWEyYjJlNGE0ZCZpPXRydWU=`
- **Campfire Tools API (upstream, Topi's):** `https://cmpf-tools.de/api`. Requires `Authorization: Bearer cft_…`. **The token never goes in `event-tools.html`** — that page is public, and this is exactly how `SYNC_TRIGGER_KEY` leaked in v2.25.0. It lives only as a Cloudflare Worker secret.
- **Cloudflare Worker (Campfire proxy):** `https://ggpogo-campfire-proxy.nianiiki14.workers.dev`, source in `workers/campfire-cors-proxy-worker.js`, currently **v1.2.0**. It holds the API token, enforces a path allowlist and a club lock, and gates names. Also runs the daily stats cron (`0 3 * * *` UTC = 7 PM Pacific in winter, 8 PM in summer; Cloudflare crons are UTC only, so it drifts an hour twice a year).
  - **Host gate (v1.2.0).** Any path that can return member names requires the header `X-GGPoGo-Auth: <Firebase ID token>`. The Worker verifies it for real — RS256 against Google's JWK set for `ggpogo-tools-us`, plus alg, kid, aud, iss, exp, iat, sub — then checks the uid against `/roles/hosts/{uid}`. Client side this is `proxyFetch()`, which attaches the token; a 401/403/503 goes through `proxyErrorMessage()` and must be shown as-is, never swallowed by a generic catch (that bug was fixed in v2.36.0).
  - Paths with no names stay open on purpose: `/clubs/{id}/stats` and `/clubs/{id}/events?upcoming=true`.
  - **Deploy order:** ship the app before the Worker whenever the app starts sending something new, so the live page is never talking to a Worker that refuses it.

---

## Design tokens (fast reference)

Full detail in `website/ggpogo-website-handoff.md`.

- **Fonts:** Fredoka (headings), Nunito (body)
- **Blue** `#1FA5DC` / **Blue Deep** `#0E5C9E` — primary, brand pages
- **Green** `#7DC25C` / **Green Deep** `#3F8A36` — community, action
- **Orange** `#F08838` / **Orange Deep** `#C45A1F` — Campfire, reference
- **Gold** `#F5C842` — **tip boxes ONLY, never repurpose**
- **Paper** `#FFFCF2` — page background
- **Paper Edge** `#E8DEC0` — card borders
- **Ink** `#0D2D52` — headings

## Page IDs (WordPress)

Home=8, About=19, Events=21, Resources=23, Contact=25, Event Tools=149, Privacy Policy=241, Map=319.

---

## What NOT to do

- Never edit files under `archive/`. They're historical.
- Never introduce a new color token to the CSS without discussion.
- Never use gold (`#F5C842`) for stats, accents, or general highlights.
- Never change the Raid Hour calendar start time. 5:45 PM is intentional — Eric arrives early to greet newcomers.
- Never move Trainer stats off its live, named Campfire pull onto nightly cached data. Decided 2026-12-27; see the Firebase section for why.
- Never deliver patches or fragments. Complete files only.
- Never skip the pre-delivery checklist to save time. It exists because skipping cost time before.
- Never resurrect a versioned filename at repo root. The canonical name is the only editable copy.
- Never link dataminers, unofficial map trackers, or paid raid services in user-facing content.

---

## Reference docs (authoritative)

- `event-tools/ggpogo-engineering-reference.md` — Event Tools architecture, Firebase paths, auth model, product backlog, versioning convention
- `website/ggpogo-website-handoff.md` — Site status per page, design system detail, WordPress admin notes, pending items
- `event-tools/ggpogo-event-tools-CHANGELOG.md` — Full Event Tools history
- Stylesheet history (`ggpogo-site-styles-CHANGELOG.md`) now lives in the `ggpogo-website` repo, not here

If they disagree with this file, they win. This file is a fast index; they are the source of truth.
