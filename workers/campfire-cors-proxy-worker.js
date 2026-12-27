// Garden Grove PoGo — Campfire Tools proxy + scheduled stats refresh
// v1.3.0
//
// Two jobs in one Worker:
//
// 1. PROXY (fetch handler)
//    Forwards read-only GETs to Topi's Campfire Tools API
//    (https://cmpf-tools.de/api), attaching our API token, enforcing a
//    path allowlist and a club lock, and — new in v1.2.0 — requiring a
//    signed-in Garden Grove host before it will return anything that
//    carries member names.
//
//    Usage: https://your-worker.workers.dev/clubs/{club_id}/events
//
// 2. SCHEDULED REFRESH (scheduled handler)
//    A Cloudflare Cron Trigger fires daily at 7 PM Pacific. The handler
//    fetches the Topi API directly, slims the response to the shape the
//    app caches, and writes it to Firebase Realtime Database at
//    stats:cache via the REST API.
//
// ─── Why the token, and why the gate ────────────────────────────────
//
//    Topi introduced API tokens in Dec 2026. His stated reason is
//    privacy: the member lists this API returns carry Campfire
//    usernames and display names, and he does not want those openly
//    scrapeable. Attaching a token to a Worker whose URL is published
//    in a public WordPress page would defeat that on its own, so the
//    token arrived in v1.1.0 together with three limits:
//
//    a) Upstream path allowlist. Only the endpoints the app actually
//       calls are forwarded. Everything else is 403.
//    b) Club lock. Responses are parsed and rejected unless every event
//       belongs to OUR club, so /events?events={someone-elses-event}
//       cannot be used to read another community's members through us.
//    c) Origin allowlist. The CORS header is only echoed to our own
//       sites. Defeatable by anything that is not a browser, so treat
//       it as tidiness rather than security.
//
//    Those stopped the proxy leaking OTHER clubs' data. They did not
//    stop it leaking ours: until v1.2.0 anyone who read the page source,
//    found this URL and called it got Garden Grove's member names back.
//
// ─── v1.2.0: the host gate ──────────────────────────────────────────
//
//    The earlier note in this file claimed a public page cannot hold a
//    secret and therefore the fix had to be to stop the browser calling
//    name-bearing endpoints at all. The first half is true; the second
//    does not follow. The page cannot hold a SHARED secret, but every
//    host already signs in to Firebase, and a Firebase ID token is a
//    short-lived credential that belongs to one person and cannot be
//    reused by a reader of the page source.
//
//    So: any path that can return member names now requires a header
//
//        X-GGPoGo-Auth: <Firebase ID token>
//
//    which this Worker verifies properly — RS256 signature against
//    Google's published keys for project ggpogo-tools-us, plus issuer,
//    audience and expiry — and then checks that the resulting uid is
//    listed under /roles/hosts, using the database secret the scheduled
//    handler already holds. An attendee's token is not enough; it has
//    to be a host.
//
//    Paths that carry NO names stay open on purpose:
//      /clubs/{id}/stats          aggregate counts only
//      /clubs/{id}/events?upcoming=true   no members array
//    Both are candidates for a public homepage widget, and locking them
//    would buy nothing.
//
//    Note on CORS: the claim in earlier versions of this file that
//    Topi's API sends no Access-Control-Allow-Origin header is out of
//    date — it does, verified 2026-12-24 from a page on ggpogo.com.
//    This Worker is no longer needed for CORS. It is needed because it
//    holds the API token, enforces the club lock, and now gates names.
//
// Required environment variables (set as Worker secrets):
//   FIREBASE_DB_SECRET   — Firebase Realtime Database secret (legacy token)
//   CLUB_ID              — Campfire club UUID (e.g. 37783c12-f35f-488c-8fd1-36ea2b2e4a4d)
//   CAMPFIRE_API_TOKEN   — Topi's API token, starts with "cft_"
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

// ─── Host gate ──────────────────────────────────────────────────────
//
// Firebase project whose ID tokens this Worker will accept. A token
// minted by any other project fails the audience and issuer checks.
const FIREBASE_PROJECT_ID = "ggpogo-tools-us";

// Google publishes the signing keys for Firebase ID tokens in JWK form
// here. The x509 endpoint is the better known one, but PEM certificates
// have to be parsed down to a SPKI before WebCrypto will take them,
// whereas a JWK imports directly.
const FIREBASE_JWK_URL =
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken\u0040system.gserviceaccount.com";

// Worker isolates live across requests, so the key set is fetched once
// and reused until Google's own Cache-Control says it is stale. A cache
// miss costs one extra round trip, never a failure.
let jwkCache = { keys: null, expiresAt: 0 };

async function firebaseSigningKeys() {
  const now = Date.now();
  if (jwkCache.keys) {
    if (now < jwkCache.expiresAt) return jwkCache.keys;
  }
  const res = await fetch(FIREBASE_JWK_URL);
  if (!res.ok) throw new Error("Could not fetch Firebase signing keys: HTTP " + res.status);
  const body = await res.json();
  const keys = {};
  for (const key of body.keys || []) {
    if (key.kid) keys[key.kid] = key;
  }
  // Honour max-age when it is given; an hour is a safe floor otherwise.
  let ttlMs = 3600000;
  const cc = res.headers.get("Cache-Control") || "";
  const m = cc.match(/max-age=(\d+)/);
  if (m) {
    const secs = parseInt(m[1], 10);
    if (secs > 0) ttlMs = secs * 1000;
  }
  jwkCache = { keys, expiresAt: now + ttlMs };
  return keys;
}

function base64UrlToBytes(input) {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "===".slice((padded.length + 3) % 4));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function base64UrlToJson(input) {
  return JSON.parse(new TextDecoder().decode(base64UrlToBytes(input)));
}

// Verifies a Firebase ID token and returns its uid, or throws. Checks
// the signature against Google's keys and then every claim that matters:
// algorithm, audience, issuer, expiry, issued-at and subject. Skipping
// any one of these turns the check into decoration.
async function verifyFirebaseIdToken(token) {
  if (!token) throw new Error("No token");
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Malformed token");

  const header = base64UrlToJson(parts[0]);
  if (header.alg !== "RS256") throw new Error("Unexpected algorithm");
  if (!header.kid) throw new Error("Token has no key id");

  const keys = await firebaseSigningKeys();
  const jwk = keys[header.kid];
  if (!jwk) throw new Error("Unknown signing key");

  const key = await crypto.subtle.importKey(
    "jwk", jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false, ["verify"]
  );
  const signed = new TextEncoder().encode(parts[0] + "." + parts[1]);
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5", key, base64UrlToBytes(parts[2]), signed
  );
  if (!valid) throw new Error("Bad signature");

  const claims = base64UrlToJson(parts[1]);
  const nowSecs = Math.floor(Date.now() / 1000);
  const skew = 60; // tolerate a minute of clock drift either way
  if (claims.aud !== FIREBASE_PROJECT_ID) throw new Error("Wrong audience");
  if (claims.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) throw new Error("Wrong issuer");
  if (typeof claims.exp !== "number") throw new Error("No expiry");
  if (claims.exp + skew < nowSecs) throw new Error("Token expired");
  if (typeof claims.iat === "number") {
    if (claims.iat - skew > nowSecs) throw new Error("Token issued in the future");
  }
  if (!claims.sub) throw new Error("No subject");
  return String(claims.sub);
}

// Is this uid a host? Reads the same node the app reads to decide, using
// the database secret the scheduled handler already needs, so no new
// credential is introduced.
async function isHostUid(uid, dbSecret) {
  if (!dbSecret) throw new Error("FIREBASE_DB_SECRET is not set");
  const url = `${FIREBASE_DB_URL}/roles/hosts/${encodeURIComponent(uid)}.json?auth=${encodeURIComponent(dbSecret)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Role lookup failed: HTTP " + res.status);
  const value = await res.json();
  if (value === null) return false;
  if (value === false) return false;
  return true;
}

// Which paths can hand back a member list, and therefore names.
//
// /events and /clubs/{id}/events both return members[] with usernames
// and display names. The same events path with upcoming=true returns
// counts instead, and /stats is aggregates only — neither names anyone,
// and both are plausible sources for a public widget later, so neither
// is gated.
function pathReturnsNames(pathname, searchParams, clubId) {
  if (pathname === "/events") return true;
  if (pathname === `/clubs/${clubId}/events`) {
    return searchParams.get("upcoming") === "true" ? false : true;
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
      // Without this the browser silently drops X-GGPoGo-Auth on the
      // real request and every gated call looks like a missing token.
      headers["Access-Control-Allow-Headers"] = "X-GGPoGo-Auth, Content-Type";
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

    // Host gate. Anything that can return member names needs a verified
    // host; everything else stays open. Failures are deliberately vague
    // to the caller and specific in the log: an attacker learns only
    // that they were refused, while a real problem is still debuggable.
    if (pathReturnsNames(url.pathname, url.searchParams, clubId)) {
      const idToken = request.headers.get("X-GGPoGo-Auth");
      if (!idToken) {
        return deny(request, 401, "This endpoint returns member names and requires a signed-in Garden Grove host.");
      }
      let uid;
      try {
        uid = await verifyFirebaseIdToken(idToken);
      } catch (err) {
        console.warn("ID token rejected:", String(err));
        return deny(request, 401, "Sign-in could not be verified. Sign out and back in, then try again.");
      }
      let host = false;
      try {
        host = await isHostUid(uid, env.FIREBASE_DB_SECRET);
      } catch (err) {
        // A role lookup that errors must not fall open.
        console.error("Host lookup failed:", String(err));
        return deny(request, 503, "Could not check host access just now. Try again shortly.");
      }
      if (!host) {
        return deny(request, 403, "This endpoint is limited to Garden Grove PoGo hosts.");
      }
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
      // Added in v1.3.0. end_time gives person-hours; address, lat and
      // long are what let the cached history be filtered to one venue.
      // Without them the three years in this cache are club-wide only,
      // so a report claiming foot traffic to a particular park could
      // not actually be scoped to that park. None of these name anyone,
      // so the privacy shape of this node is unchanged. Cost is roughly
      // a hundred bytes an event against a cache already past 5 MB.
      end_time: e.end_time,
      address: e.address,
      lat: e.lat,
      long: e.long,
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

// ─── What is still worth doing ──────────────────────────────────────
//
// The name leak this file used to warn about is closed: as of v1.2.0
// every name-bearing path requires a verified host. The note that used
// to sit here, arguing the fix could not be Worker logic, was wrong and
// has been removed rather than left to mislead the next reader.
//
// What remains is smaller:
//
//   * SETTLED 2026-12-27, do not reopen. It was proposed here that the
//     regulars panel stop making a live, name-bearing call and read a
//     host-only node written by this cron instead. Don't. Trainer stats
//     pulls live with names on purpose: raffles and giveaways are drawn
//     from who is actually checked in right now, and nightly data
//     cannot answer that. The exposure the idea was meant to reduce is
//     already closed by the host gate above. If the traffic ever truly
//     needs cutting, fetch names lazily when the roster or report is
//     opened rather than taking the screen off live data.
//
//   * The all-time pull with names was assumed too large to serve the
//     browser. Measured 2026-12-27: 553 events, 59,540 member rows,
//     4.5 seconds through this Worker. Large, but not the blocker it
//     was written up as.
//
//   * isHostUid costs one Firebase round trip per gated request. Fine
//     at this volume. If it ever stops being fine, cache the uid-to-host
//     answer in the isolate for a minute or two, the way the JWK set is
//     cached — but keep the window short, so removing someone's host
//     role takes effect quickly.
//
//   * The cron is "0 3 * * *", which is 7 PM Pacific during standard
//     time and 8 PM during daylight saving. Cloudflare crons are UTC
//     only, so this drifts by an hour twice a year.
