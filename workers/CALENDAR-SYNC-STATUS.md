# Calendar Sync Worker — STATUS: RETIRED

**Parked:** 2026-12-21 · **Retired:** 2026-12-22
**Last deployed version:** `v1.1.0`

The app side of this retirement is done. **One step is still outstanding: the
Cloudflare Worker itself has not been deleted yet.** See "Outstanding" below.

If you are looking for how the GGPoGo Events calendar is maintained today, it is
the **scheduled-task pipeline**, not this.

---

## ⚠️ Outstanding — delete the Cloudflare Worker

This was attempted on 2026-12-22 and could not be completed: the Cloudflare
dashboard sign-in failed its own verification step twice in a row.

**Why it still matters.** The Worker URL and its `SYNC_TRIGGER_KEY` were both
plaintext in a public page for as long as the panel shipped. Anyone who viewed
source in that window still holds both values, and a POST with them triggers a run
— which is precisely the unsafe operation, because a run inserts duplicate calendar
events. Removing the constants in v2.25.0 stops republishing them; it does not
retract what was already published. **Only deleting the Worker closes this.**

**Steps:** Cloudflare dashboard → Workers & Pages → `ggpogo-calendar-sync` →
Settings → Delete. If deleting outright isn't wanted, rotating `SYNC_TRIGGER_KEY`
(Settings → Variables and Secrets) invalidates every published copy of the key and
closes the same hole, leaving the deployment in place.

When this is done, update this section and the `CLAUDE.md` note that points at it.

---

## What was removed

| Thing | Where it was | State |
|---|---|---|
| Cloudflare Worker `ggpogo-calendar-sync` | `*.workers.dev` | ⚠️ **Still deployed — see above** |
| Calendar Sync panel | `event-tools.html` (host tools) | **Removed in v2.25.0** |
| Quick Links tile | Event Tools host landing | **Removed in v2.25.0** |
| `CALENDAR_SYNC_WORKER_URL` / `CALENDAR_SYNC_KEY` | shipped in page source | **Removed in v2.25.0** |
| `settings:calendarSync` | Firebase RTDB + rules | **Dropped** (never existed in the data) |
| `calendarSync:lastRun` | Firebase RTDB + rules | **Dropped** |
| `calendarSync:runs` | Firebase RTDB + rules | **Dropped** |

Two of those Firebase paths carried `".write": true` — writable without
authentication, because the Worker had no Firebase identity. Rules were republished
2026-12-22 and unauthenticated writes to both now return 401. Nothing else in the
app read any of them.

---

## Why it was retired, not revived

**The scheduled-task pipeline superseded it.** That pipeline had been actively
maintaining the calendar — events created Nov 23, Nov 27, Nov 30, Dec 7, Dec 19 —
and its descriptions are richer than anything this Worker could generate: full
`Featured raid bosses:` lists, per-boss `Prep notes:`, `Bonuses:`, featured attacks.
The Worker had no boss-name, shiny-flag, featured-move or type-weakness extraction,
so its output was a content downgrade even after its format was aligned.

**And it could not safely run.** `listManagedEvents()` found events by
`extendedProperties.private.managedBy = "ggpogo-calendar-sync"` — only ones the
Worker created itself. Every event on the calendar came from the scheduled task as
`gardengrovepogo@gmail.com` and carried no `extendedProperties` at all. So a run
would find zero managed events, match no `syncKey`, and `insertEvent()` a fresh copy
of every in-scope Leek Duck event alongside the one already there. Verified
2026-12-21 across the full 120-day window: 13 events, none of them the Worker's.

Reviving it would have required an **adoption step** — match existing events by
title + start date, then stamp them with `managedBy` / `syncKey` to take ownership.
That was never built. Two pipelines cannot both run against this calendar without it.

---

## What is preserved, and where

Both Worker builds and the full technical reference are under
`archive/calendar-sync-worker/`. That tree is read-only by convention, so nothing
there can be picked up and deployed by accident.

- **`ggpogo-calendar-sync-worker-v1.1.0-retired.js`** — the version that was actually
  deployed to Cloudflare, exactly as it ran. This is the one to start from if the
  Worker is ever rebuilt.
- **`ggpogo-calendar-sync-worker-v1.2.0-parked.js`** — a finished rewrite that was
  never committed to `workers/` and never deployed. It rewrites `buildDescription()`
  to emit the rich HTML format (bold lead sentence naming the day and time window,
  `<br><br>` blocks, source link last) and adds `formatWhen()`, `localCalendarParts()`,
  `formatClock()`, `escapeHtml()`, replacing `leadLineForType()` with
  `flavorLineForType()`. Verified against 15 tests covering same-day ranges, multi-day
  tentpoles, missing end times, offset-qualified timestamps, HTML escaping and
  unparseable dates. It was parked because fixing the description *format* never fixed
  the duplicate problem.
- **`ggpogo-calendar-sync-engineering-breakdown.md`** — the full technical reference:
  architecture, service-account JWT signing, idempotency model, Firebase shapes,
  backlog. Moved here from `workers/` on retirement.

The original automation spec is `claude/ggpogo-event-calendar-automation-spec.md` in
Project files. **That is a different document from the breakdown** — don't confuse them.

---

## If this is ever rebuilt

Start from the retired v1.1.0, take the v1.2.0 description work, and then solve the
three things that were still open:

- **Adoption** — the blocker above. Without it, two writers duplicate each other.
- **Hand-owned event flag** — `needsUpdate()` diffs the description, so a hand-polished
  description on a managed event gets reverted. Design: check
  `extendedProperties.private.handOwned === "true"` and keep `existing.description`
  while still letting time and location corrections through. Do **not** try to
  hand-own an event by stripping `managedBy` — that makes the Worker lose it and
  duplicate it.
- **Boss / shiny / featured-move extraction**, so descriptions can carry the full
  bullet lists the scheduled task already produces.

A rebuilt Worker needs a Firebase identity, or its status paths will again have to be
world-writable. That is why the old rules looked the way they did.

---

## What was NOT affected

- **`website/events-sections.html`** — the Events page calendar is display-only. It
  reads the public Calendar API directly and never touched the Worker or Firebase.
  Untouched by this retirement.
- **`workers/campfire-cors-proxy-worker.js`** — a different Worker, still live, still
  running its 7 PM Pacific cron. Unrelated.
- **The GGPoGo Events calendar itself** — no events were added, changed or removed.
  The scheduled-task pipeline continues as before.
