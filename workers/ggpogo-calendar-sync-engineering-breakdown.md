# GGPoGo Calendar Sync — Engineering Breakdown

**Status:** ⚠️ **PARKED** — the sync is not safe to run. See §0.
**Worker version deployed:** `v1.1.0` (repo matches). A finished `v1.2.0` is archived, not deployed — §5.7.
**Event Tools version:** `v2.24.0` (the version that disabled the Sync button)
**Last reviewed:** 2026-12-22

This document is the authoritative reference for the automated GGPoGo Events calendar pipeline: the Cloudflare Worker that writes to it, the Firebase paths that configure it, the host-only panel that drives it, and every downstream consumer that reads the calendar. If you are picking this up cold in a new session, read this file before touching anything calendar-related.

---

## 0. Read this before running anything

**Running a sync today would ADD DUPLICATE events, not update the calendar.**

`listManagedEvents()` finds events by `extendedProperties.private.managedBy = "ggpogo-calendar-sync"` — only entries the Worker created itself. Every event now on the GGPoGo Events calendar was created by the *separate scheduled-task pipeline*, which sets no such property. A run would therefore find an empty calendar, match no `syncKey`, and insert a second copy of every in-scope Leek Duck event beside the one already there.

Verified against the live calendar on 2026-12-21: **13 upcoming events across the full 120-day window, none of them the Worker's.** The two it did create in Aug 2026 had aged out of the lookahead.

The "Sync now" button in Event Tools is disabled as of `v2.24.0`, behind the `CALENDAR_SYNC_PARKED` flag. The short operational summary lives in `workers/CALENDAR-SYNC-STATUS.md`; this document is the deep reference.

**Before un-parking,** the Worker needs an *adoption* step — match existing calendar events by title + start date, then stamp them with its own `managedBy`/`syncKey` so it takes ownership instead of duplicating. Until that exists, the Worker and the scheduled task cannot both run against this calendar.

---

## 1. TL;DR — what this system does

A host opens **Event Tools → Calendar Sync** (host-only) and presses **Sync now**. That fires a `POST` to a Cloudflare Worker, which:

1. Reads its own settings from Firebase (keywords, source toggles, location).
2. Scrapes **Leek Duck** for upcoming Pokémon GO events.
3. Filters to in-scope events by keyword.
4. Enriches each one with a description, an in-raid Mega attack-boost tip, and a universal Mega catch-bonus tip.
5. Cross-checks against **Dittobase** and **GO Hub** (advisory only, never blocks).
6. Authenticates to Google as a service account and **creates or updates** matching events on the GGPoGo Events Google Calendar.
7. Writes the full run result back to Firebase, which the panel displays live.

**It never deletes.** Events that vanish from Leek Duck are surfaced as `flagged` for manual review.

That is the design. Per §0 it is currently parked, and the button that triggers step 1 is disabled.

### ⚠️ This Worker is not the only thing writing to that calendar

Two pipelines write to the GGPoGo Events calendar, and confusing them wastes time:

| Pipeline | Identity on created events | Scope |
|---|---|---|
| **This Worker** | `ggpogo-calendar-sync@ggpogo-tools-us.iam.gserviceaccount.com` | Events scraped from the Leek Duck index |
| **Weekly scheduled task / manual** | `gardengrovepogo@gmail.com` | Everything else, including events only announced inside a parent event page |

Check `creator.email` on any event before assuming which produced it. **In practice the scheduled task has superseded this Worker** — it has been maintaining the calendar unaided, and its descriptions are richer than anything the Worker currently generates. Its spec is `claude/ggpogo-event-calendar-automation-spec.md` in the Project; that is a *different document* from this one.

---

## 2. System architecture

```
┌─────────────────────────────────────────────────────────────────┐
│  ggpogo.com/event-tools/  (WordPress Custom HTML block, page 149)│
│  event-tools.html → CalendarSyncSettings component (host-only)   │
│  "Sync now" DISABLED since v2.24.0 (CALENDAR_SYNC_PARKED)        │
└───────────┬──────────────────────────────────┬──────────────────┘
            │ POST + X-Sync-Key header         │ read/write settings
            │ (currently not fired)            │ read run history
            ▼                                  ▼
┌───────────────────────────┐      ┌──────────────────────────────┐
│  Cloudflare Worker        │◄─────┤  Firebase RTDB               │
│  ggpogo-calendar-sync     │ GET  │  ggpogo-tools-us             │
│  (v1.1.0 deployed)        │ PUT/ │  settings:calendarSync       │
│                           │ POST │  calendarSync:lastRun        │
│                           │─────►│  calendarSync:runs           │
└──┬────────┬────────┬──────┘      └──────────────────────────────┘
   │        │        │
   │        │        └──────► Google Calendar API v3
   │        │                  (service-account JWT → OAuth token)
   │        │                  insert / patch / list
   │        │
   │        └───────────────► Cross-check (advisory):
   │                           dittobase.com, pokemongohub.net
   │
   └────────────────────────► Leek Duck (authoritative source)
                               leekduck.com/events/ + detail pages
                               PokeAPI (type lookups for Mega tips)

   Weekly scheduled task ───► Google Calendar API v3 (as gardengrovepogo@gmail.com)
   (the pipeline actually      see claude/ggpogo-event-calendar-automation-spec.md
    keeping the calendar
    current today)

                    ┌─────────────────────────────────┐
   Google Calendar ─┤ Consumers (read-only):          │
                    │  • website/events-sections.html  │
                    │    (page 21) iframe + API fetch  │
                    │  • homepage-block.html (page 8)  │
                    │    in the ggpogo-website repo    │
                    └─────────────────────────────────┘
```

---

## 3. Component inventory

Repo paths reflect the **Sept 2026 restructure** — canonical files moved out of repo root into per-project folders.

| Component | Location | Deployed to |
|---|---|---|
| Worker source (v1.1.0, live) | `workers/ggpogo-calendar-sync-worker.js` | Cloudflare Workers |
| Worker v1.2.0 (parked, **not** deployed) | `archive/calendar-sync-worker/ggpogo-calendar-sync-worker-v1.2.0-parked.js` | — |
| Operational status note | `workers/CALENDAR-SYNC-STATUS.md` | — |
| Host panel | `event-tools/event-tools.html` → `CalendarSyncSettings` | WordPress page 149 |
| Firebase rules | `event-tools/firebase-database-rules.json` | Firebase Console → RTDB → Rules |
| Events page consumer | `website/events-sections.html` | WordPress page 21 |
| Homepage consumer | `homepage-block.html` (**`ggpogo-website` repo**) | WordPress page 8 |
| Scheduled-task spec | `claude/ggpogo-event-calendar-automation-spec.md` (Project) | — |
| This doc | `workers/ggpogo-calendar-sync-engineering-breakdown.md` | Repo (canonical) |

**Repos:** `github.com/ggpogo/ggpogo-event-tools` and `github.com/ggpogo/ggpogo-website`.

> Line numbers are deliberately omitted throughout. `event-tools.html` has moved by thousands of lines across versions — grep for the identifier instead.

---

## 4. The Google Calendar itself

This is the shared resource everything else orbits. **Any new website widget that wants to show GGPoGo events reads from here.**

| Item | Value |
|---|---|
| Calendar ID | `0b71cbdb2aa62006ef5ae863c91dfe647ae938a078ab0971a77c9b0d8910cbdc@group.calendar.google.com` |
| Public API key | `AIzaSyAQjDnfy-kcFX4T6yyq96fgw5RWTze6Xdc` (Calendar API only, read-only use) |
| Timezone | `America/Los_Angeles` |
| Write identity (Worker) | Service account `ggpogo-calendar-sync@ggpogo-tools-us.iam.gserviceaccount.com` |
| Base64 ID (for iframe embeds) | `MGI3MWNiZGIyYWE2MjAwNmVmNWFlODYzYzkxZGZlNjQ3YWU5MzhhMDc4YWIwOTcxYTc3YzliMGQ4OTEwY2JkY0Bncm91cC5jYWxlbmRhci5nb29nbGUuY29t` |

### CRITICAL: the `@` encoding rule

The Calendar ID contains an `@`. **Inside `event-tools.html` and any other WordPress Custom HTML block, a raw `@` in a JS string throws a SyntaxError** after the WordPress sanitizer processes it. It must be written as the `\u0040` escape:

```js
var CALENDAR_ID = '0b71cbdb...cbdc\u0040group.calendar.google.com';
```

See `CLAUDE.md` → Pre-delivery checklist item 2, and the tooling gotcha about `@` vs `\\u0040` when writing that escape via tool calls. This does **not** apply to the Worker, which is pasted into Cloudflare, not WordPress — raw `@` is fine there.

### ⚠️ The sanitizer corrupts at RENDER time, not save time

Learned the hard way on 2026-12-21, when the Events page calendar was found completely dead:

**WordPress stores your source clean and entity-encodes on output.** The database held raw `&&` and raw `&` exactly as written; the *served* page contained `&#038;` in their place, which is not valid JS, so the whole inline script threw `SyntaxError: Invalid or unexpected token` and never ran. All three "Recurring events" cards silently showed nothing for an unknown length of time. The Calendar API itself was fine the whole while (200, 13 events).

**Consequences worth internalising:**

- The block editor always *looks* correct. You cannot spot this by reading the stored source.
- The only reliable check is the **rendered** page: fetch it and grep the inline script for `&#038;`, or `new Function(scriptText)` it in the console.
- The fix must remove the characters entirely — nested `if` instead of `&&`, `URL` + `searchParams.set()` instead of concatenating query strings. Escaping is not an option because you never control the output pass.
- **These rules apply to every WordPress Custom HTML block, not just `event-tools.html`.** `events-sections.html` had never been held to them, which is how it broke. `homepage-block.html` and the map page were audited the same day and are clean.

### Description format — HTML, not plain text

Every event the scheduled task creates uses an HTML description: a `<b>` lead sentence naming day and time window, blocks separated by `<br><br>`, bullet lines prefixed with `- `, source link last.

**The deployed Worker (v1.1.0) does not match this** — it emits plain text with `\n` breaks, so its events read visibly differently from the hand-written ones beside them. The parked `v1.2.0` fixes exactly that (§5.7) but was not shipped, because format was never what made running the Worker unsafe.

### Read-only consumers

**`website/events-sections.html` (page 21)** — two independent mechanisms:

1. **iframe embed** — `calendar.google.com/calendar/embed` with the base64 ID, `ctz=America%2FLos_Angeles`, brand color `%231FA5DC`.
2. **Calendar API fetch** — built with `URL` + `searchParams.set()` (see the sanitizer note above), `singleEvents=true`, `orderBy=startTime`, `maxResults=30`. Results are matched against three cards by a `data-keywords` attribute:

| Card ID | `data-keywords` |
|---|---|
| `gg-card-raid` | `raid hour` (explicitly excludes titles also containing `raid day`) |
| `gg-card-cd` | `community day` |
| `gg-card-special` | `go fest\|go tour\|go wild\|raid day\|max battle day\|max battle hour` |

**`homepage-block.html` (page 8, `ggpogo-website` repo)** — a `TYPE_KEYWORDS` map with three types: `raidhour` (`raid hour`), `communityday` (`community day`), `major` (`go fest`, `go tour`, `go wild`, `finale`). Each fills the "NEXT:" line on one of three cadence cards in a `repeat(3, 1fr)` grid.

**Decided 2026-12-22: the homepage stays at three cards.** Max Battles do *not* get a fourth. Raid Days have no card either, so adding one would be inconsistent, and the three cards describe a cadence rather than an event list. Full reasoning and the two practical blockers (no free accent token; folding into `major` displaces real tentpoles) are in `website/ggpogo-website-handoff.md` → "Decisions on record".

**Coupling note — three unlinked keyword lists.** The Worker's `inclusionKeywords`, `events-sections.html`'s `data-keywords`, and `homepage-block.html`'s `TYPE_KEYWORDS` cover overlapping ground but share no source of truth, and live in two different repos. Adding an event type means touching all three deliberately. Consolidating them is on the backlog.

**Matcher gotcha (both pages):** the loop takes the **first/soonest** match and stops. Adding a type to an existing bucket can displace what that card was previously showing.

---

## 5. Cloudflare Worker — deep dive

### 5.1 Deployment

| Item | Value |
|---|---|
| Worker name | `ggpogo-calendar-sync` |
| URL | `https://ggpogo-calendar-sync.nianiiki14.workers.dev/` |
| Source of truth | `workers/ggpogo-calendar-sync-worker.js` (**v1.1.0** — matches Cloudflare on purpose) |
| Deploy method | Paste full file into Cloudflare dashboard editor → Deploy |
| Sibling worker | `workers/campfire-cors-proxy-worker.js` → `https://cmpf-tools.de/api` (unrelated, same account) |

**Keep the repo and Cloudflare on the same version.** The repo is deliberately held at v1.1.0 rather than carrying the parked v1.2.0, so "what does the repo say" and "what is Cloudflare running" never disagree silently.

**Deploy propagation lag is real** — a freshly deployed Worker can take a couple of minutes before `curl` reflects the new code. Don't chase a phantom bug in that window.

### 5.2 Required secrets

Cloudflare dashboard → Workers & Pages → `ggpogo-calendar-sync` → **Settings → Variables and Secrets**, type **Secret**:

| Name | Contents |
|---|---|
| `GOOGLE_SERVICE_ACCOUNT_KEY` | Full JSON key file for the service account, pasted verbatim |
| `SYNC_TRIGGER_KEY` | Long random string. **Must exactly match** `CALENDAR_SYNC_KEY` in `event-tools.html` |

**Cloudflare never re-displays a saved secret's value.** You can only replace it. If the key ever mismatches, the fix is *not* to recover the old value — generate a brand-new random string, save it as the secret, and paste that same new value into `event-tools.html` (bumping `APP_VERSION`, per project rule).

### 5.3 Endpoint contract

```
POST https://ggpogo-calendar-sync.nianiiki14.workers.dev/
Headers:
  X-Sync-Key: <must equal env.SYNC_TRIGGER_KEY>
Body: (none)
```

| Method | Response |
|---|---|
| `OPTIONS` | `204` CORS preflight (allows `POST, OPTIONS`, headers `Content-Type, X-Sync-Key`) |
| `GET` / anything not POST | `405 {"error": "Use POST"}` |
| `POST`, bad/missing key | `401 {"error": "Unauthorized"}` |
| `POST`, valid key | `200` + full result object (see §6.2) |
| `POST`, uncaught throw | `500 {"error": "Sync failed", "detail": "<stack>"}` |

**CORS:** `Access-Control-Allow-Origin` is hardcoded to `https://ggpogo.com` (`ALLOWED_ORIGIN`). Requests from any other origin get blocked by the browser — which is why testing from a local file or another domain fails even with a correct key.

**Quick reachability test:** open the Worker URL directly in a browser tab. A reachable Worker returns `{"error": "Use POST"}`. Anything else (404 page, DNS error) means the URL itself is wrong.

### 5.4 Pipeline stages (`runSync(env)`)

1. `fetchCalendarSyncSettings()` — read Firebase config, fall back to hardcoded defaults on any failure.
2. `fetchLeekDuckEvents()` — scrape the events index.
3. Filter via `isInScope(title, inclusionKeywords)`, shape via `normalizeCandidate()`, drop anything without a usable `startISO`.
4. **Parallel:** for qualifying types only (`shouldFetchDetail()`), fetch each event's detail page for its own summary paragraph + attack-boost hint.
5. **Parallel:** for *every* candidate, build the universal catch-bonus tip (shared `pokeApiTypeCache` Map so a weekly-recurring Legendary Raid Hour triggers one species lookup, not twelve).
6. Cross-check against Dittobase and/or GO Hub, if enabled.
7. `getGoogleAccessToken(env)` — service-account JWT → OAuth access token.
8. `listManagedEvents()` — fetch existing managed events in the lookahead window. **This is where the duplication problem in §0 originates.**
9. Per candidate: insert, patch, or skip. **Each candidate is isolated in its own try/catch** — one bad event never blocks the rest of the run.
10. Diff `existingByKey` vs `seenKeys` → build the `flagged` list.
11. `writeCalendarSyncRun(result)` — best-effort Firebase write, then return the result.

### 5.5 Leek Duck scraping contract (fragility hotspot)

Parsed with Cloudflare's `HTMLRewriter` streaming API. **These selectors and attributes are the single most likely thing to break** when Leek Duck ships a redesign.

| Selector | What's read |
|---|---|
| `span.event-header-item-wrapper` | `data-event-type`, `data-event-occurrence-id`, `data-event-start-date-check`, `data-event-start-date`, `data-event-end-date` |
| `span.event-header-item-wrapper a.event-item-link` | `href` (relative hrefs get `https://leekduck.com` prefixed) |
| `span.event-header-item-wrapper h2` | title text (accumulated across chunks, trimmed after) |
| `.event-description p` (detail pages) | one-paragraph summary |

**Two start-date attribute names are checked**, in order: `data-event-start-date-check` first, then `data-event-start-date`. As of Aug 2026 Leek Duck dropped the plain attribute for recurring/tentpole types in favor of the `-check` variant, while other types still use the plain one. Checking both means a rename on either side doesn't silently zero out every candidate.

**Important `HTMLRewriter` gotcha:** handlers only run when the response stream is actually drained. Every rewriter block ends with `await transformed.arrayBuffer()` for exactly this reason. Removing that line makes the scrape silently return nothing.

#### What the index scrape structurally cannot see

The Worker only reads **event cards on the Leek Duck events index**. Events announced *inside* another event's page are invisible to it, no matter what keywords are configured.

The clearest example is **Max Battle Hour**. The November 2026 Registeel / Regidrago / Latias and Latios hours were announced in the schedule section of the "Into the Wild" event page, never as their own index cards. Adding `"max battle hour"` to `inclusionKeywords` would therefore have had zero effect, which is why it is deliberately **not** in `DEFAULT_INCLUDE_KEYWORDS` — listing it would imply coverage that doesn't exist. Those three events were created by hand instead.

#### `mergeDuplicateOccurrences()` — why it exists

Leek Duck sometimes renders the *same* occurrence in two cards (a highlighted banner card *and* a normal grid card), and the two don't always carry the same attributes. This caused a real production regression: GO Fest Mega Finale's banner card had the correct multi-day `data-event-end-date`, but its grid card had only a start date. Both produced the same sync key, so whichever processed last silently overwrote the other — sometimes replacing a correct multi-day event with a bogus 1-hour block.

Fix: merge cards by `data-event-occurrence-id` (falling back to `type|title|date`), filling in whichever fields are missing from whichever card has them. **Do not remove this.**

### 5.6 Cross-check sources (advisory only)

Neither source can create, update, or block anything. They only append strings to `crossCheckIssues`.

- **Dittobase** — scrapes `a[href*="/pokemon-go/events/"]` link text from `dittobase.com/pokemon-go/events`.
- **GO Hub** — fetches this month's and next month's `pokemongohub.net/post/event/pokemon-go-{month}-{year}-events/` posts and does a coarse keyword-presence check on the raw text. Deliberately uses `DEFAULT_INCLUDE_KEYWORDS`, *not* the run's configured keywords, since it's a "does GO Hub mention this at all" signal rather than a scope decision.

`crossCheckAgainst()` does loose bidirectional substring matching. **Expect false positives** — a confirmed healthy production run produced 9 Dittobase notes that were all informational noise.

### 5.7 Description building — and the parked v1.2.0

**Deployed behaviour (v1.1.0):** `buildDescription(candidate)` joins plain-text lines with `\n`: `detailSummary` or `leadLineForType()`, then the attack-boost hint, the catch-bonus hint, the source URL, and a fixed safety/etiquette paragraph. No bold lead, no time clause, no HTML.

**Parked v1.2.0** — `archive/calendar-sync-worker/ggpogo-calendar-sync-worker-v1.2.0-parked.js`, syntax-checked and covered by 15 passing unit tests, never deployed. It rewrites `buildDescription()` to emit HTML blocks joined by `<br><br>`:

1. `<b>` lead sentence — `Join Garden Grove PoGo for {title} on {when}.`
2. Flavor line — `detailSummary` if available, else `flavorLineForType(type)`, which returns **null** for generic types so the block is omitted rather than filled with restated-title filler.
3. `attackBoostHint` — only when the event text names a specific Mega raid boss.
4. `catchBonusHint` — on every event.
5. Fixed safety/etiquette closing paragraph.
6. `Full details: {sourceUrl}` — always last.

All interpolated text goes through `escapeHtml()` so a stray `<` or `&` scraped out of Leek Duck can't corrupt the markup.

Its `formatWhen()` produces `Wednesday, November 11, from 6–7 PM local time`, degrading safely: same-day windows with matching AM/PM collapse to `6–7 PM` (en dash); multi-day becomes `Saturday, November 14 at 10 AM through Sunday, November 15 at 6 PM local time`; no end time gives `at 6 PM`; an unparseable start returns `null` so the sentence omits the timing rather than printing something wrong. `localCalendarParts()` handles both timestamp flavors per §5.9 — bare strings read component-wise by regex and taken at face value as Pacific, never through `Date` arithmetic; offset-qualified strings through `Intl.DateTimeFormat` with `timeZone: America/Los_Angeles`.

**Why it sits in `archive/`:** that tree is read-only by convention, so the file can't be picked up and deployed by accident, but the work isn't lost. Do not copy it to `workers/` without also deploying to Cloudflare *and* solving the adoption problem in §0.

**If it is ever deployed:** the first run will patch essentially every managed event in the lookahead window onto the new format. A large `updated` count on that one run is expected; on every run after, it is not.

#### What neither version can produce

No `Featured bosses:` or `Prep notes:` bullet lists. Those need per-boss names, shiny flags, featured moves, and type weaknesses, and nothing in the current scrape extracts them. The scheduled task's hand-authored events have these; Worker events don't. On the backlog.

#### ⚠️ Hand-edited descriptions get overwritten

`needsUpdate()` diffs the description, so **any managed event whose description was hand-polished on the calendar is reverted on the next run.** Pawniard Community Day (Nov 21, 2026) was the known example — Worker-created, hand-edited Oct 26.

This is unrelated to the format question and unfixed in both versions. The real fix is an opt-out marker the Worker checks before patching:

```js
// in runSync(), right after: const existing = existingByKey.get(syncKey);
if (existing) {
  const priv = existing.extendedProperties ? existing.extendedProperties.private : null;
  let handOwned = false;
  if (priv) { if (priv.handOwned === "true") handOwned = true; }
  if (handOwned) {
    // keep the human's prose; still let time/location corrections through
    if (existing.description) eventBody.description = existing.description;
    eventBody.extendedProperties.private.handOwned = "true"; // don't drop the flag on patch
  }
}
```

Calendar API `extendedProperties` values are **strings**, hence `"true"`. Preserving the description while still allowing time fixes is deliberate — a blanket skip would leave correct prose on a wrong time, which is worse.

**Do not try to hand-own an event by removing `managedBy` instead.** `listManagedEvents()` filters on that property, so the Worker would stop seeing the event, fail to match its `syncKey`, and create a duplicate.

#### The two Mega tips are different mechanics — don't conflate them

| | Attack boost | Catch bonus |
|---|---|---|
| Function | `buildAttackBoostHint()` | `buildCatchBonusHint()` |
| Applies to | Only events naming a specific Mega raid boss | **Every** in-scope event |
| Mechanic | In-raid damage boost | Active Mega boosts Catch Candy, Candy XL chance, and Catch XP for **any** type-matching catch — wild, research reward, raid, anything |
| Lookup order | `MEGA_TYPES` table | `MEGA_TYPES` first, then PokeAPI for non-Mega-capable species (e.g. Legendary raid bosses) |

`MEGA_TYPES` is a hand-maintained table of Megas **confirmed available in Pokémon GO** (as of Aug 2026 including the "Super Mega" roster: Victreebel, Malamar, Dragonite, Skarmory, Raichu, Falinks, Starmie, Mewtwo X & Y). Checked *first* so the tip only recommends a Mega that actually exists in-game, rather than something PokeAPI knows about but Niantic hasn't released. Unknown names fall through to PokeAPI or get skipped — **never guessed at**. With no identifiable species, `GENERIC_CATCH_BONUS_TIP` is used.

### 5.8 Idempotency model — `syncKey`

```js
function buildSyncKey(candidate) {
  const dateStr = candidate.startISO.slice(0, 10);        // YYYY-MM-DD
  const slug = candidate.title.toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `${candidate.type}|${slug}|${dateStr}`;
}
```

Stored on each Calendar event as `extendedProperties.private.syncKey`, alongside `extendedProperties.private.managedBy = "ggpogo-calendar-sync"`.

`listManagedEvents()` queries with `privateExtendedProperty=managedBy=ggpogo-calendar-sync`, so **the Worker only ever sees and touches events it created.** Events created by the scheduled task or by hand are invisible to it and can never be modified or flagged.

That isolation cuts both ways. It is what makes hand-created events (like the three November Max Battle Hours) safe to place on the same calendar — and it is exactly what causes the duplication problem in §0 once the Worker owns none of what's there.

**Consequence:** if an event's *title* changes on Leek Duck, its slug changes, so the sync key changes → the old event gets `flagged` (orphaned) and a new one gets created. Intentional and safe (no data loss), but title churn upstream produces manual cleanup work.

**Lookahead window:** `LOOKAHEAD_DAYS = 120`, from `now` forward.

### 5.9 Timezone handling — read this before changing anything time-related

This is the subtlest part of the system and has already produced one class of bug.

Leek Duck emits **two different flavors** of timestamp:

- **Fixed-instant** (e.g. GO Battle League season changes) — carries an explicit offset or `Z`. The same moment worldwide.
- **"Local time"** (Raid Hour, Community Day, Raid Day, Max Battle Day, GO Fest/Tour/Wild/Finale) — a bare string like `2026-09-05T18:00:00` meaning literally "6:00 PM local", with no timezone math applied.

`normalizeTimestamp()` **passes both through unchanged**. Paired with `timeZone: "America/Los_Angeles"` in the Calendar API body, Google interprets a bare string in that zone — exactly right for a Pacific-based community.

`addHours()` (the default 1-hour block when no end time exists) must preserve whichever form it received:

```js
// A bare "local" string must NOT go through plain new Date(...) math —
// the Worker runtime treats a bare string as UTC, which silently shifts
// the wall-clock hour and can even flip start/end order once Google
// re-applies the real Pacific offset.
```

It detects an offset with `/[zZ]$|[+-]\d{2}:\d{2}$/`, and for bare strings does the arithmetic against a temporary UTC anchor then strips the `Z` back off, so only the wall-clock numbers change.

`toEpochMs()` (change detection only) approximates bare strings as `-07:00`. **DST precision is deliberately not exact here** — it's used solely for equality comparison in `needsUpdate()`, never for an actual write.

> **Open verification item:** Leek Duck's raw timestamps don't consistently carry a timezone suffix. Spot-check created events' times against the live Leek Duck page whenever the Worker next runs.

### 5.10 Change detection — `needsUpdate()`

Compares **actual moments in time**, not raw strings, because Google echoes `dateTime` back reformatted with its own offset notation, which would never string-match a locally-built value even when nothing changed. Fields compared: start ms, end ms, `description`, `location`. Title and extended properties are not diffed.

### 5.11 Google auth — service-account JWT

No stored refresh token, no OAuth consent flow. `getGoogleAccessToken()` builds and signs a JWT in-Worker:

1. Header `{alg: "RS256", typ: "JWT"}`, claim with `iss: client_email`, `scope: https://www.googleapis.com/auth/calendar`, `aud: token_uri`, `iat`, `exp: iat + 3600`.
2. Strips the PEM armor from `private_key`, base64-decodes to DER.
3. `crypto.subtle.importKey("pkcs8", ..., {name: "RSASSA-PKCS1-v1_5", hash: "SHA-256"})`.
4. Signs, base64url-encodes, POSTs to `token_uri` with `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer`.

**Prerequisite:** the service account must have write access to the calendar in Google Calendar's own sharing settings. If revoked, the symptom is a `403` inside `Calendar insert failed: {...}` in the `errors` array — not a failure at the token step.

### 5.12 Error isolation philosophy

Layered deliberately, so a partial failure degrades rather than aborts:

| Failure | Behavior |
|---|---|
| Firebase settings unreadable | Falls back to hardcoded defaults, sync proceeds |
| One event's detail page fetch fails | That event keeps its fallback line, note added to `crossCheckIssues` |
| One catch-bonus tip fails | Note added to `crossCheckIssues`, event still written |
| Either cross-check source fails | Note added, sync completes off Leek Duck alone |
| One candidate's insert/patch fails | Recorded in `errors[]`, all other candidates still processed |
| Firebase run-history write fails | Silently swallowed — the calendar work already succeeded |
| Leek Duck fetch fails | **Throws** → `500`. This is the one hard dependency. |

---

## 6. Firebase paths

**Project:** `ggpogo-tools-us` · **RTDB:** `https://ggpogo-tools-us-default-rtdb.firebaseio.com`

The Worker talks to RTDB via **plain REST `fetch`**, not the Firebase SDK — it has no Firebase Auth identity of its own.

### 6.1 `settings:calendarSync` — host-editable config

Rules: `{".read": true, ".write": "auth != null"}` — matches the existing `settings:branding` / `settings:passport` convention.

```json
{
  "inclusionKeywords": ["raid hour", "community day", "raid day",
                        "max battle day", "go fest", "go tour",
                        "go wild", "finale"],
  "crossCheckSources": { "dittobase": true, "goHub": true },
  "defaultLocation": "Garden Grove Park, 9301 Westminster Blvd., Garden Grove, CA 92844, USA"
}
```

Both the Worker and the panel defensively merge this against their own hardcoded defaults, so a partial or malformed node degrades gracefully. The defaults are duplicated in two places and must be kept in sync manually:

- Worker: `DEFAULT_INCLUDE_KEYWORDS`, `DEFAULT_CROSS_CHECK_SOURCES`, `DEFAULT_LOCATION`
- Panel: `DEFAULT_CALENDAR_SYNC_SETTINGS` in `event-tools/event-tools.html`

**These settings still save and still apply** while the sync is parked — the panel's keyword, cross-check and location controls are all live. Only the trigger is disabled.

### 6.2 `calendarSync:lastRun` — most recent run (overwritten each time)

Rules: `{".read": "auth != null", ".write": true}`

```json
{
  "ranAt": "2026-08-25T02:14:33.201Z",
  "scanned": 47,
  "inScope": 11,
  "added":     [{ "title": "...", "start": "...", "calendarLink": "..." }],
  "updated":   [{ "title": "...", "start": "...", "calendarLink": "..." }],
  "unchanged": 9,
  "errors":    [{ "title": "...", "start": "...", "detail": "..." }],
  "flagged":   [{ "title": "...", "start": "...", "calendarLink": "...",
                  "reason": "No longer found on Leek Duck, verify before deleting manually." }],
  "crossCheckIssues": ["\"X\" (from Leek Duck) has no obvious match on Dittobase, worth a manual glance."],
  "settingsUsed": { "...": "the full settings object this run actually used" }
}
```

**Note the shape asymmetry:** `added`, `updated`, `errors`, `flagged`, and `crossCheckIssues` are **arrays**; `unchanged` is a plain **integer count**. Any consumer must handle both.

`settingsUsed` is the audit trail — it answers "what config was this run actually operating under" without guessing.

### 6.3 `calendarSync:runs` — history (push keys)

Rules: `{".read": "auth != null", ".write": true}`

Same object shape as `lastRun`, appended under a generated push key. The panel reads all, maps to `{id, ...run}`, sorts newest-first by `ranAt` string comparison, slices to 10.

**No pruning is implemented.** This node grows unbounded, one entry per sync. At manual-trigger frequency that's negligible; if a scheduled cron is ever added, add pruning.

### 6.4 Security tradeoff — documented, deliberate, on the backlog

`calendarSync:lastRun` and `calendarSync:runs` have **`".write": true`** — fully public write access. This is the one place this project deviates from its `auth != null` posture, because the Worker has no Firebase Auth identity to write under.

- Reads stay gated to signed-in users, so run history isn't publicly visible.
- Worst case abuse: someone writes junk to the run-history display. No calendar access, no data loss, no settings modification (`settings:calendarSync` still requires auth).

**Path to tightening:** grant the existing Google service account a Firebase RTDB IAM role and switch these two writes to an authenticated OAuth token. The Worker already mints a Google token for Calendar, so it is largely reusing that machinery with a different scope.

---

## 7. Host panel — `CalendarSyncSettings`

**Location:** `event-tools/event-tools.html` — grep for `CalendarSyncSettings`. **Route:** `view === "calendarsync"`.

### 7.1 Gating and navigation

```js
const showCalendarSync = view === "calendarsync" ? isHost : false;
{showCalendarSync ? <CalendarSyncSettings c={c} setView={setView} /> : null}
```

Standard project host-gating pattern. Reached from the **Quick Links** grid on `EventDayDashboard` — a 🗓️ tile with accent `c.blue`.

### 7.2 Embedded constants

```js
const CALENDAR_SYNC_PARKED = true;   // added v2.24.0 — see §0
const CALENDAR_SYNC_WORKER_URL = "https://ggpogo-calendar-sync.nianiiki14.workers.dev/";
const CALENDAR_SYNC_KEY = "<the live shared secret — grep event-tools.html>";
```

`CALENDAR_SYNC_PARKED` is the single switch. When true, the "Sync now" card renders with a `c.sun` warning accent, a plain-language explanation of what a run would do, and the button disabled. When false it renders exactly as before — `runSyncNow` and the original card are kept intact behind the flag, so reviving is a one-line change.

**Why the key is client-side:** deliberate, discussed decision. Mirrors how the Calendar API key/ID are already handled in this file — a value only a host would use, shipped in the static page because **there is no server side to keep it on**. The panel is host-gated in the UI, but the constant is in the page source for anyone who looks.

**Accepted risk:** a determined visitor could extract the key and trigger a sync. Note this is *more* relevant while parked, since a run would now duplicate rather than no-op; the UI disable does not protect the endpoint, only the button.

> ### ⚠️ The `https://` scheme bug — this has bitten twice
>
> `CALENDAR_SYNC_WORKER_URL` **must** start with `https://`. Without the scheme, the browser resolves the value as a path *relative to the current page*, producing:
>
> `POST https://ggpogo.com/event-tools/ggpogo-calendar-sync.nianiiki14.workers.dev` → **404**
>
> This happened once during initial setup, then reappeared in a later "final" copy pasted from an older save. If a sync 404s, check this first, before anything else.

### 7.3 State and data flow

| State | Purpose |
|---|---|
| `settings`, `loading`, `saved` | Config, load gate, "saved!" flash (2500ms) |
| `newKeyword`, `locationDraft` | Uncommitted input drafts |
| `syncing`, `syncError` | In-flight flag, error string |
| `lastRun`, `runHistory`, `showHistory` | Live Firebase data, collapse toggle |

- **Mount effect:** `FB.get("settings:calendarSync")`, defensive merge, populate `locationDraft`.
- **Watch effect:** `FB.watch("calendarSync:lastRun")` + `FB.watch("calendarSync:runs")`, both cleaned up on unmount.
- **`save(next)`** — optimistic local set, then `FB.set("settings:calendarSync", next)`. Every mutation routes through it.

**Key architectural point:** `runSyncNow()` does **not** parse the Worker's success response to update the UI. The Worker writes its own result to Firebase, and the `calendarSync:lastRun` watcher picks it up. The `fetch` response is only inspected to surface *errors*. This means the panel correctly displays results from **any** run — a different host's manual trigger, or a future scheduled cron — not just the one this browser initiated.

### 7.4 Rendered sections

1. **Sync now** — currently the parked warning card (§7.2). When un-parked, a `StickerBtn` with `refresh` icon, disabled + "Syncing…" while in flight.
2. **Last run** — accent `c.sun` if warnings exist, else `c.grassMid`. Shows `ranAt`/`scanned`/`inScope`, counts, per-error list, per-flagged list (with `calendarLink`), cross-check issues, or a "No warnings" line.
3. **Past runs** — collapsible, only rendered when `runHistory.length > 1`.
4. **Inclusion keywords** — add/remove chips; input lowercased + trimmed, duplicates silently ignored.
5. **Cross-check sources** — toggle switches for Dittobase and GO Hub.
6. **Default location** — text input + Save button; empty values rejected.

### 7.5 Project coding rules this component had to satisfy

Five raw `&&` occurrences were introduced during the initial build and caught by `/predeliver`. The WordPress sanitizer corrupts `&&` → `&#038;&#038;` (at render time — see §4), so the project convention is nested `if` / intermediate variables:

```js
// ✗ Would be corrupted on output
setSyncError(body && body.error ? body.error : `Sync failed (HTTP ${res.status})`);

// ✓ Project-compliant
let errorMessage = `Sync failed (HTTP ${res.status})`;
if (body) { if (body.error) errorMessage = body.error; }
setSyncError(errorMessage);
```

**Verification standard for this file:** the `/predeliver` grep checklist alone is *not* sufficient — it does not catch structural JS/JSX syntax errors (the class of bug behind the historical v2.14.2 blank-page incident). Always also run a real local Babel transform of the extracted `<script type="text/babel">` block with `@babel/core` + `@babel/preset-react` (classic runtime) before delivering.

Note the checklist produces known false positives on checks 1 and 2 when the literal characters appear in comments or in CSS `@media`. Judge hits by whether they are inside an executed **JS string**, not by raw count.

---

## 8. Deployment procedures

### Worker
1. Copy the full `workers/ggpogo-calendar-sync-worker.js`.
2. Cloudflare → Workers & Pages → `ggpogo-calendar-sync` → Edit code → paste (replace all) → Deploy.
3. Wait ~2 min for propagation.
4. Verify: open the Worker URL in a browser → should show `{"error": "Use POST"}`.

### Event Tools panel
Standard sequence from `CLAUDE.md`: copy full `event-tools/event-tools.html` → WP page 149 Custom HTML block → Update → purge SiteGround + Cloudflare caches → hard reload in incognito → **confirm `APP_VERSION` at bottom-left matches the delivery**.

### Events page
Copy full `website/events-sections.html` → WP page 21 Custom HTML block → Update → purge caches → **verify on the rendered page**, not the editor (§4).

### Firebase rules
Firebase Console → `ggpogo-tools-us` → Realtime Database → Rules → paste full `event-tools/firebase-database-rules.json` → Publish.

---

## 9. Troubleshooting runbook

| Symptom | Cause | Fix |
|---|---|---|
| **Duplicate events after a sync** | The Worker owned none of what was on the calendar | Expected while parked — see §0. Filter by creator `ggpogo-calendar-sync@...iam.gserviceaccount.com` and delete the duplicates; the scheduled task's originals are untouched |
| **HTTP 404** on Sync now | `CALENDAR_SYNC_WORKER_URL` missing `https://` — resolved relative to the page | Add the scheme. Confirm in DevTools the request URL is the `workers.dev` host, not `ggpogo.com/event-tools/...` |
| **Unauthorized (401)** | `CALENDAR_SYNC_KEY` ≠ Worker's `SYNC_TRIGGER_KEY`, or the secret is unset | Cloudflare never re-shows a secret. Generate a **new** random string, save it as `SYNC_TRIGGER_KEY`, paste the same value into `event-tools.html`, bump `APP_VERSION`, redeploy both |
| **CORS error** | Request origin isn't `https://ggpogo.com` | Expected — test from the live site, not locally |
| **405 "Use POST"** | Reached the Worker with a GET | Healthy reachability response, not a bug |
| **500 "Sync failed"** | Leek Duck fetch threw (the one hard dependency) | Check `detail`. If Leek Duck redesigned, see §5.5 |
| **`inScope: 0`** but events clearly exist | Leek Duck renamed the start-date attribute, or keywords don't match | Check both attribute names in §5.5; check the keyword list in the panel |
| **An event type never appears** no matter the keyword | It's announced inside a parent event page, not as an index card | Structural limit — see §5.5. Create it by hand |
| **Calendar insert failed: 403** in `errors[]` | Service account lost calendar write access | Re-share the calendar with the service account |
| **A hand-polished description reverted** | `needsUpdate()` diffs description; managed events get patched back | Known gap (§5.7), with the fix sketched there |
| **A website card shows no "Next" line** | The inline script died on sanitizer-corrupted output | §4. Check the **rendered** page for `&#038;`, not the editor |
| Many cross-check notes | Loose substring matching false-positives | Informational only |
| Panel shows stale/empty run data | Firebase read gated on `auth != null` | Confirm signed in as a host |
| Blank Event Tools page after paste | Structural JS error, or sanitizer corruption | Check `APP_VERSION` renders; re-run the full pre-delivery checklist + Babel transform |

---

## 10. Known limitations (deliberate)

1. **Parked.** The Worker cannot adopt events it did not create, so it cannot currently coexist with the scheduled task (§0).
2. **Leek Duck's index is the only write-driving source.** Cross-check sources can never create or block anything, and events announced only inside a parent event page are invisible (§5.5).
3. **Recurring events are not modeled as Calendar recurring series.** Each week's Raid Hour is its own dated event.
4. **No `Featured bosses:` / `Prep notes:` bullets** in Worker-generated descriptions (§5.7).
5. **Hand-edited descriptions on managed events get overwritten** (§5.7).
6. **No deletion, ever.** Orphans are flagged for manual review.
7. **Auth is a single shared secret header**, not user-identity verification.
8. **No scheduled trigger.** Manual-only. The architecture already supports a cron — the panel reads from Firebase, not from its own response.
9. **`MEGA_TYPES` is hand-maintained.** Needs a manual update when Niantic releases new Megas.
10. **120-day lookahead** is hardcoded.

---

## 11. Backlog / future work

- **Adoption step** — match existing events by title + start date and stamp them with `managedBy`/`syncKey`. **Blocks un-parking**; nothing else matters until this exists (§0).
- **Hand-owned event flag** — code sketched in §5.7. The only item that has caused real content loss.
- **Deploy or discard v1.2.0** — the parked rich-HTML rewrite in `archive/calendar-sync-worker/`. Decide once the Worker has a future.
- **Boss/shiny/move extraction** so Worker descriptions can carry the full bullet lists.
- **Tighten `calendarSync:*` write rules** (§6.4).
- **Prune `calendarSync:runs`** if a scheduled cron is ever added.
- **Unify the three keyword lists** — Worker `inclusionKeywords`, `events-sections.html` `data-keywords`, `homepage-block.html` `TYPE_KEYWORDS`, across two repos (§4).
- **Verify bare-timestamp handling** against live Leek Duck pages whenever the Worker next runs (§5.9).
- **Reconcile the legacy weekly scheduled task** `trig_01UQUKMicJV4HvUnWnjjKDY2`.

**Resolved, do not re-litigate:** the homepage fourth cadence card. Decided 2026-12-22 to keep three — see §4 and `website/ggpogo-website-handoff.md`.

---

## 12. Quick reference

```
Status          PARKED - do not run; would duplicate (see section 0)
Worker URL      https://ggpogo-calendar-sync.nianiiki14.workers.dev/
Worker version  v1.1.0 deployed (repo matches)
                v1.2.0 parked at archive/calendar-sync-worker/
Worker source   workers/ggpogo-calendar-sync-worker.js
Status note     workers/CALENDAR-SYNC-STATUS.md
Auth header     X-Sync-Key  (must equal env.SYNC_TRIGGER_KEY)
CORS origin     https://ggpogo.com  (hardcoded)
Calendar ID     0b71cbdb2aa62006ef5ae863c91dfe647ae938a078ab0971a77c9b0d8910cbdc@group.calendar.google.com
                (write the @ as \u0040 inside event-tools.html)
Public API key  AIzaSyAQjDnfy-kcFX4T6yyq96fgw5RWTze6Xdc
Service account ggpogo-calendar-sync@ggpogo-tools-us.iam.gserviceaccount.com
Timezone        America/Los_Angeles
Managed tag     ggpogo-calendar-sync  (extendedProperties.private.managedBy)
Lookahead       120 days
Firebase paths  settings:calendarSync · calendarSync:lastRun · calendarSync:runs
Panel           event-tools/event-tools.html, view === "calendarsync" (host-only)
Park switch     CALENDAR_SYNC_PARKED in event-tools.html
Consumers       website/events-sections.html · homepage-block.html (ggpogo-website repo)
Repos           github.com/ggpogo/ggpogo-event-tools · github.com/ggpogo/ggpogo-website
```

---

*Companion docs: `CLAUDE.md` (working rules), `workers/CALENDAR-SYNC-STATUS.md` (short operational note), `claude/ggpogo-event-calendar-automation-spec.md` (the **other** calendar pipeline), `event-tools/ggpogo-engineering-reference.md`, `event-tools/ggpogo-event-tools-CHANGELOG.md`, `website/ggpogo-website-handoff.md`.*
