// Garden Grove PoGo — Campfire Tools CORS proxy + scheduled stats refresh
// v1.1.0
//
// Two jobs in one Worker:
//
// 1. CORS PROXY (fetch handler)
//    Topi's Campfire Tools API (https://cmpf-tools.de/api) doesn't send
//    Access-Control-Allow-Origin headers, so browsers block direct fetches
//    to it from other sites. This Worker forwards GET requests to that API
//    and adds the missing CORS header to the response, so the Meetup Stats
//    panel can fetch live data on-demand.
//
//    Usage: https://your-worker.workers.dev/clubs/{club_id}/events
//
// 2. SCHEDULED REFRESH (scheduled handler)
//    A Cloudflare Cron Trigger fires daily at 7 PM Pacific. The handler
//    fetches the Topi API directly (server-to-server, no CORS issue),
//    slims the response to the same shape the app caches, and writes it
//    to Firebase Realtime Database at stats:cache via the REST API.
//
// ─── v1.1.0 changes ─────────────────────────────────────────────────
//
//    Topi introduced API tokens in Dec 2026. They are not enforced yet,
//    but he asked that they be adopted, and his stated reason is privacy:
//    the member lists this API returns carry Campfire usernames and
//    display names, and he does not want those openly scrapeable.
//
//    Attaching a token to a Worker whose URL is published in a public
//    WordPress page would defeat that on its own — anyone reading the
//    page source gets the URL, and the Worker would happily spend our
//    token on their behalf, for any club. So the token arrives together
//    with three limits:
//
//    a) Upstream path allowlist. Only the three endpoints the app
//       actually calls are forwarded. Everything else is 403.
//    b) Club lock. Responses are parsed and rejected unless every event
//       belongs to OUR club, so /events?events={someone-elses-event}
//       cannot be used to read another community's members through us.
//    c) Origin allowlist. The CORS header is only sent back to our own
//       sites, which stops the Worker being usable from another page.
//
//    (c) is defeatable by anything that isn't a browser, so treat it as
//    tidiness rather than security. (a) and (b) are the real controls:
//    whatever a caller does, this Worker only ever returns Garden Grove
//    data from three read-only endpoints.
//
//    STILL OPEN after this version: an anonymous caller can read our own
//    club's member names through the proxy. The fix is not more Worker
//    logic — a public page cannot hold a secret — it is to stop the
//    browser calling name-bearing endpoints at all. See the note at the
//    bottom of this file.
//
// Required environment variables (set as Worker secrets):
//   FIREBASE_DB_SECRET   — Firebase Realtime Database secret (legacy token)
//   CLUB_ID              — Campfire club UUID (e.g. 37783c12-f35f-488c-8fd1-36ea2b2e4a4d)
//   CAMPFIRE_API_TOKEN   — Topi's API token, starts with "cft_"  [NEW in v1.1.0]
//
// Required wrangler.toml cron trigger:
//   [triggers]
//   crons = ["0 2 * * *"]
//   # 2:00 AM UTC = 7:00 PM PDT (6:00 PM PST during standard time)
//   # Adjust to "0 3 * * *" during standard time, or use a timezone-
//   # aware alternative if Cloudflare adds support.

const UPSTREAM_BASE = "https://cmpf-tools.de/api";
const FIREBASE_DB_URL = "https://ggpogo-tools-us-default-rtdb.firebaseio.com";

// Pages allowed to read proxy responses in a browser.
const ALLOWED_ORIGINS = [
  "https://ggpogo.com",
  "https://www.ggpogo.com",
];

// Builds the headers for a proxy response. Only echoes an allowed origin.
function corsHeaders(request) {
  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "public, max-age=60",
    "Vary": "Origin",
  };
  const origin = request.headers.get("Origin");
  if (origin) {
    if (ALLOWED_ORIGINS.includes(origin)) headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function deny(request, status, message) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: corsHeaders(request),
  });
}

// Decides whether a requested path is one of the three the app calls.
// Returns null when it is allowed, or a reason string when it is not.
function rejectPath(pathname, clubId) {
  if (pathname === "/events") return null;
  if (pathname === `/clubs/${clubId}/events`) return null;
  if (pathname === `/clubs/${clubId}/stats`) return null;
  return "This proxy only forwards Garden Grove PoGo event and stats requests.";
}

// Confirms every event in a response belongs to our club. The two event
// endpoints return an array; /stats returns an object and is skipped,
// since its path already carries the club id.
function wrongClub(parsed, clubId) {
  if (!Array.isArray(parsed)) return false;
  for (const event of parsed) {
    if (!event) continue;
    // Newer shape nests the club; older responses used a flat club_id.
    const id = event.club ? event.club.id : event.club_id;
    if (!id) continue;
    if (id !== clubId) return true;
  }
  return false;
}

export default {
  // ─── CORS proxy ───
  async fetch(request, env) {
    const url = new URL(request.url);
    const clubId = env.CLUB_ID;
    const apiToken = env.CAMPFIRE_API_TOKEN;

    if (request.method === "OPTIONS") {
      const headers = corsHeaders(request);
      headers["Access-Control-Allow-Methods"] = "GET, OPTIONS";
      headers["Access-Control-Max-Age"] = "86400";
      return new Response(null, { status: 204, headers });
    }

    // Only allow GET requests — this proxy is read-only.
    if (request.method !== "GET") {
      return deny(request, 405, "Method not allowed");
    }

    if (!clubId) {
      return deny(request, 500, "CLUB_ID is not set on this Worker.");
    }

    const pathProblem = rejectPath(url.pathname, clubId);
    if (pathProblem) {
      return deny(request, 403, pathProblem);
    }

    // Forward the path + query string to the Topi API.
    const upstreamUrl = UPSTREAM_BASE + url.pathname + url.search;

    const upstreamHeaders = { "Accept": "application/json" };
    // Tokens are not enforced upstream yet, so a missing secret is not
    // fatal. It will be one day, and the log line is how we find out.
    if (apiToken) {
      upstreamHeaders["Authorization"] = `Bearer ${apiToken}`;
    } else {
      console.warn("CAMPFIRE_API_TOKEN is not set — calling upstream unauthenticated.");
    }

    let upstreamResponse;
    try {
      upstreamResponse = await fetch(upstreamUrl, { headers: upstreamHeaders });
    } catch (err) {
      return new Response(JSON.stringify({ error: "Upstream fetch failed", detail: String(err) }), {
        status: 502,
        headers: corsHeaders(request),
      });
    }

    const body = await upstreamResponse.text();

    // Pass upstream failures straight through. They are plain text, not
    // JSON, so don't try to parse them.
    if (!upstreamResponse.ok) {
      return new Response(body, {
        status: upstreamResponse.status,
        headers: corsHeaders(request),
      });
    }

    // Club lock: never hand back another community's member list.
    let parsed;
    try {
      parsed = JSON.parse(body);
    } catch (err) {
      return deny(request, 502, "Upstream returned a response this proxy could not read.");
    }
    if (wrongClub(parsed, clubId)) {
      return deny(request, 403, "This proxy only returns Garden Grove PoGo events.");
    }

    return new Response(body, {
      status: upstreamResponse.status,
      headers: corsHeaders(request),
    });
  },

  // ─── Scheduled stats refresh ───
  async scheduled(event, env, ctx) {
    const clubId = env.CLUB_ID;
    const dbSecret = env.FIREBASE_DB_SECRET;
    const apiToken = env.CAMPFIRE_API_TOKEN;

    if (!clubId || !dbSecret) {
      console.error("Scheduled refresh skipped: CLUB_ID or FIREBASE_DB_SECRET not set.");
      return;
    }

    // 1. Fetch the Topi API
    const apiUrl = `${UPSTREAM_BASE}/clubs/${clubId}/events`;
    const apiHeaders = { "Accept": "application/json" };
    if (apiToken) {
      apiHeaders["Authorization"] = `Bearer ${apiToken}`;
    } else {
      console.warn("CAMPFIRE_API_TOKEN is not set — calling upstream unauthenticated.");
    }

    let data;
    try {
      const res = await fetch(apiUrl, { headers: apiHeaders });
      if (!res.ok) {
        console.error(`Topi API returned HTTP ${res.status}`);
        return;
      }
      data = await res.json();
    } catch (err) {
      console.error("Topi API fetch failed:", err);
      return;
    }

    if (!Array.isArray(data)) {
      console.error("Topi API returned non-array response");
      return;
    }

    // 2. Slim to the same shape as the app's cacheEvents() function:
    //    { events: [{ id, name, time, url, members: [{ id, rsvp_status }] }], fetchedAt }
    //
    //    Note: usernames and display names are deliberately dropped here,
    //    exactly as the app does. stats:cache is readable by anyone, so
    //    names must not land in it. When the regulars panel and member
    //    search need names, they go to a separate host-only node, not
    //    into this one.
    const slim = data.map(e => ({
      id: e.id,
      name: e.name,
      time: e.time,
      url: e.url,
      members: (e.members || []).map(m => ({ id: m.id, rsvp_status: m.rsvp_status })),
    }));

    const cachePayload = {
      events: slim,
      fetchedAt: Date.now(),
    };

    // 3. Write to Firebase Realtime Database via REST API
    //    PUT replaces the entire stats:cache node (same as FB.set in the app).
    //    The colon in "stats:cache" must be URL-encoded.
    const firebaseUrl = `${FIREBASE_DB_URL}/stats%3Acache.json?auth=${encodeURIComponent(dbSecret)}`;
    try {
      const putRes = await fetch(firebaseUrl, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cachePayload),
      });
      if (!putRes.ok) {
        const errText = await putRes.text();
        console.error(`Firebase PUT failed (HTTP ${putRes.status}): ${errText}`);
        return;
      }
      console.log(`Stats cache refreshed: ${slim.length} events cached at ${new Date().toISOString()}`);
    } catch (err) {
      console.error("Firebase PUT failed:", err);
    }
  },
};

// ─── Note for the next version ──────────────────────────────────────
//
// This Worker's URL is published in a public page, so anything it will
// return, anyone can ask it for. Today that is Garden Grove events,
// including member usernames and display names, to any caller.
//
// Adding more checks here cannot fix that. What fixes it is keeping
// name-bearing calls out of the browser entirely:
//
//   * Member search and the regulars panel don't need a live call. The
//     scheduled handler above already pulls the full member list
//     server-side once a day. Have it write names to a separate node
//     with host-only read rules, and the browser never asks this Worker
//     for a name at all.
//
//   * The live check-in raffle is the one case that genuinely needs a
//     fresh call during an event. That one should go through a Worker
//     route that verifies a Firebase ID token and checks the caller
//     against /roles/hosts/{uid}, so only a signed-in host can make it.
//
// Until those exist, don't ship anything that displays Campfire member
// names to attendees, and treat member names from this proxy as
// host-screen-only.
