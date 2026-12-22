# Calendar Sync Worker — STATUS: PARKED

**Decided:** 2026-12-21
**Worker version in this repo / deployed to Cloudflare:** `v1.1.0` (they match)

---

## ⚠️ Do not press "Sync now" in Event Tools

Pressing it today would **create duplicate calendar events**, not update anything.

**Why.** `listManagedEvents()` finds events by `extendedProperties.private.managedBy = "ggpogo-calendar-sync"` — only ones this Worker created itself. Every event currently on the GGPoGo Events calendar was created by the **scheduled-task pipeline** as `gardengrovepogo@gmail.com`, and carries no `extendedProperties` at all.

So a run today would: find zero managed events → fail to match any `syncKey` → `insertEvent()` a fresh copy of every in-scope Leek Duck event, alongside the ones already there. Verified 2026-12-21 against the full 120-day window: 13 events, all from the scheduled task, none from the Worker.

The two events this Worker did create (Pawniard Community Day, Super Mega Raid Day, both Aug 2026) have aged out of the forward-looking window.

---

## Why it's parked

The **scheduled-task pipeline has superseded it.** That pipeline has been actively maintaining the calendar — events created Nov 23, Nov 27, Nov 30, Dec 7, Dec 19 — and its descriptions are richer than anything this Worker can currently generate: full `Featured raid bosses:` lists, per-boss `Prep notes:`, `Bonuses:`, featured attacks.

The Worker still can't produce those bullet lists. It has no boss-name, shiny-flag, featured-move, or type-weakness extraction. Its output would be a content downgrade even though the format was aligned.

Its spec is `claude/ggpogo-event-calendar-automation-spec.md` in Project files. **That is a different document from the Worker's own breakdown doc** — don't confuse them.

---

## Unapplied work, if the Worker is ever revived

A finished **`v1.2.0`** exists but was deliberately **not** committed or deployed. It rewrites `buildDescription()` to emit the rich HTML format (bold lead sentence naming the day and time window, `<br><br>` blocks, source link last) and adds `formatWhen()`, `localCalendarParts()`, `formatClock()`, `escapeHtml()`, replacing `leadLineForType()` with `flavorLineForType()`. Verified against 15 tests covering same-day ranges, multi-day tentpoles, missing end times, offset-qualified timestamps, HTML escaping, and unparseable dates.

It was parked because fixing the description *format* doesn't fix the duplicate problem, and running the Worker is the thing that's unsafe — not its output format.

**The v1.2.0 file is preserved** at `archive/calendar-sync-worker/ggpogo-calendar-sync-worker-v1.2.0-parked.js`. It sits under `archive/` on purpose: that tree is read-only by convention, so the file cannot be picked up and deployed by mistake, but the work is not lost either. Do not copy it to `workers/` without also deploying it to Cloudflare and solving the adoption problem below.

**Keeping the repo at `v1.1.0` is intentional**, so the source here matches what Cloudflare is actually serving. Don't commit v1.2.0 without deploying it, or the two drift silently.

---

## To actually revive this Worker

Fixing the format is not enough. It needs an **adoption step**: match existing calendar events by title + start date, then stamp them with its own `managedBy` / `syncKey` so it takes ownership instead of inserting duplicates. Until that exists, the Worker and the scheduled task cannot both run against this calendar.

Also still open (see the breakdown doc's backlog):

- **Hand-owned event flag** — `needsUpdate()` diffs the description, so a hand-polished description on a managed event gets reverted. Design: check `extendedProperties.private.handOwned === "true"` and keep `existing.description` while still letting time/location corrections through. Do **not** try to hand-own an event by stripping `managedBy` — that makes the Worker lose it and duplicate it.
- **Boss / shiny / featured-move extraction**, so descriptions can carry the full bullet lists.
- **Tighten `calendarSync:*` write rules** — currently `".write": true`, because the Worker has no Firebase Auth identity.

---

## What is NOT affected

- **The Event Tools panel** still works and still reads run history from Firebase. Only the "Sync now" action is unsafe.
- **`website/events-sections.html`** — the Max Battle Hour keyword on the Special events card is display-side only, reads the calendar through the public API, and has nothing to do with the Worker.
- **The three November Max Battle Hour events** were created by hand under `gardengrovepogo@gmail.com`, carry no `managedBy`, and were never visible to the Worker.

---

*Full technical reference: `ggpogo-calendar-sync-engineering-breakdown.md` in Project files.*
