// The web player for a share link (R7): bameow.github.io/v/?id=<code>. It asks
// playback_url for the code once with p_open, which counts one web open (R8), and plays the
// signed URL: natively where the browser can (Safari, most phone browsers), else with
// hls.js. recovery.js decides when to ask for a fresh URL (R14); this file only connects it
// to the page. No cookies, no storage, no analytics, and every text people chose goes in
// with textContent.
//
// When a video ends, or before, Next plays one of our own picks (picks.js) in the same <video>:
// a browser that let this one play with sound goes on doing so, and a new page would start muted.
// Each video is a turn. An answer that comes back after the page has moved on is dropped.
//
// A clip's own page (site/ai-cat-drama/<name>/, R54) is this player with the clip's words under it:
// <body class="clip" data-code="…">. Next goes on from there as it does here, under this player's
// address, and the class comes off so that the words go with their clip; Back brings both.
import config from "./config.js";
import { CHECK_EVERY_MS, Freshness } from "./freshness.js";
import { appLink, isCrawler, retryable, shareLink, thumbnailUrl } from "./link.js";
// Whole, not by name: just after a publish it can be the one from before, which has no pageOf.
import * as picks from "./picks.js";
import { lapsesAt, Recovery } from "./recovery.js";

const $ = (id) => document.getElementById(id);
const video = $("video");
const nativeHls = video.canPlayType("application/vnd.apple.mpegurl") !== "";
const PLAYER = new URL("./", import.meta.url).pathname;  // /v/, whichever page this runs on
// A clip's own page: what it opens, where, and what it came with. All null or unused on /v/.
const own = { code: document.body.dataset.code ?? null, path: location.pathname, poster: video.poster, title: document.title };

let turn = 0;           // which video the page is on, counted from 1
let code = null;        // its share code
let onOwn = false;      // it's the clip whose own page this is, with its words showing
let picked = false;     // it's ours to choose: if it's gone, play the next one instead
const crawler = isCrawler(navigator.userAgent);
const seen = new Set(); // the clips this page has shown, by our picks' codes
let recovery = new Recovery();
let gen = 0;            // the URL attached to the video, as recovery.js numbers them
let currentUrl = null;  // that URL
let nativeSrc = null;   // that URL, when the browser plays it natively
let hls = null;         // the hls.js player, where it's used
let started = false;    // the first URL is attached
let opened = false;     // this load's open is counted: p_open goes once (R8)
let asking = false;     // a fresh URL is on its way
let playWhenFresh = false;  // Try again: play the fresh URL, though giving up paused it

class NotAvailable extends Error {}

// ---------------------------------------------------------------- the database

/** playback_url for the code, with the publishable key only, never a session. */
async function ask(open) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 15_000);
  try {
    const res = await fetch(`${config.supabaseUrl}/rest/v1/rpc/playback_url`, {
      method: "POST",  // a GET runs read-only, and couldn't count the open
      headers: { apikey: config.publishableKey, "content-type": "application/json" },
      body: JSON.stringify({ p_code: code, p_open: open }),
      credentials: "omit",
      cache: "no-store",
      signal: abort.signal,
    });
    if (res.status === 404) throw new NotAvailable();  // unknown, malformed or removed: one answer
    if (!res.ok) throw new Error(`playback_url answered ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------- playing

// hls.js, loaded only where it's needed; a download that failed is tried again.
const loadHls = retryable(() => new Promise((resolve, reject) => {
  const script = document.createElement("script");
  script.src = `${PLAYER}vendor/hls.light.min.js`;
  script.onload = () => (window.Hls?.isSupported() ? resolve(window.Hls) : reject(new Error("no HLS here")));
  script.onerror = () => {
    script.remove();
    reject(new Error("hls.js didn't load"));
  };
  document.head.append(script);
}));

/** Put a URL, asked for at `asked`, on the video, at `position`, keeping muted; playing again if
 *  `resume`. */
async function attach(answer, asked, position, resume) {
  const myTurn = turn;
  const Hls = nativeHls ? null : await loadHls();
  if (myTurn !== turn) return;
  const muted = video.muted;
  hls?.destroy();
  hls = null;
  const mine = (gen = recovery.begin(lapsesAt(asked), Date.now(), position));
  currentUrl = answer.url;
  if (Hls) {
    hls = new Hls({ enableWorker: false, startPosition: position > 0 ? position : -1 });
    hls.on(Hls.Events.ERROR, (_event, data) => {
      if (data.fatal) act(recovery.failure(mine));
    });
    hls.loadSource(answer.url);
    hls.attachMedia(video);
  } else {
    nativeSrc = answer.url;
    video.src = answer.url;
    if (position > 0) {
      video.addEventListener("loadedmetadata", () => {
        if (myTurn === turn) video.currentTime = position;
      }, { once: true });
    }
  }
  video.muted = muted;
  if (resume) play();
}

function play() {
  const myTurn = turn;
  video.play().then(
    () => swap($("play"), $("pause")),
    (e) => {  // autoplay refused (Low Power Mode, say): a tap starts it; not once it has given up
      if (myTurn !== turn) return;
      if (e.name === "NotAllowedError" && !video.muted) {  // only the sound is refused: silent beats stopped
        video.muted = true;
        return play();
      }
      if ($("broken").hidden && $("unavailable").hidden) $("play").hidden = false;
    },
  );
}

// ---------------------------------------------------------------- recovery (R14)

function act(action) {
  if (action === "refresh" || action === "renew") refresh();
  else if (action === "check") check(gen, currentUrl);
  else if (action === "fail") broken();
}

/** A stall: has the URL died, or is the network slow? One HEAD to the CDN, as the app does. */
async function check(checkedGen, checkedUrl) {
  const myTurn = turn;
  let dead = false;
  try {
    const res = await fetch(checkedUrl, { method: "HEAD", credentials: "omit", cache: "no-store" });
    dead = Recovery.dead(res.status);
  } catch {
    dead = false;  // no answer: a fresh URL wouldn't help that
  }
  if (myTurn === turn) act(recovery.checked(checkedGen, dead, Date.now()));
}

async function refresh() {
  if (asking) return;  // whichever URL arrives first serves both
  asking = true;
  const myTurn = turn;
  try {
    const asked = Date.now();
    const answer = await ask(false);
    if (myTurn !== turn) return;
    const resume = playWhenFresh || (started && !video.paused && !video.ended);
    playWhenFresh = false;
    await attach(answer, asked, recovery.resumeAt(), resume);  // not currentTime: a failed swap left it at 0
  } catch (e) {
    if (myTurn !== turn) return;
    if (e instanceof NotAvailable) unavailable();
    else act(recovery.askFailed(Date.now()));
  } finally {
    if (myTurn === turn) asking = false;
  }
}

video.addEventListener("error", () => {
  // Natively, an error of the URL in place. (hls.js reports its own, above.)
  if (nativeHls && video.currentSrc === nativeSrc) act(recovery.failure(gen));
});
video.addEventListener("timeupdate", () => recovery.progress(gen, video.currentTime, Date.now()));
setInterval(() => {
  if (started) act(recovery.tick(Date.now(), !video.paused && !video.ended));
}, 1000);

// ---------------------------------------------------------------- the page

function show(panel) {
  for (const id of ["end", "unavailable", "broken"]) $(id).hidden = id !== panel;
  $("sound").hidden = panel !== null || !video.muted;  // a small phone's panel doesn't cover it
}

/** Take the video off the page. */
function clear() {
  hls?.destroy();
  hls = null;
  started = false;
  video.removeAttribute("src");
  video.removeAttribute("poster");
  video.load();
}

/** With the clip's words under it, or the player alone. */
function showOwn(yes) {
  onOwn = yes;
  document.body.classList.toggle("clip", yes);
}

function unavailable() {
  clear();
  showOwn(false);  // taken down, and the page not yet: its words and picture go too
  $("loading").hidden = true;
  $("info").hidden = true;
  $("sound").hidden = true;
  $("play").hidden = true;
  swap($("pause"), null);
  show("unavailable");
}

function broken() {
  video.pause();
  hls?.stopLoad();
  $("loading").hidden = true;
  $("play").hidden = true;
  show("broken");
}

function note(text) {
  $("copied").textContent = text;
  $("copied").hidden = false;
}

// ---------------------------------------------------------------- the creator's photo (R29)

// Drawn only while the database confirmed it in the last 5 minutes (freshness.js): an <img>
// on an open page outlives any cache rule, so a photo taken down meanwhile is removed here.
const freshness = new Freshness();
let photoId = null;
let photoExpiry = null;

function drawPhoto() {
  const img = $("creator-photo");
  const shown = photoId !== null && freshness.shown(photoId, Date.now());
  if (shown && !img.src) img.src = `${config.supabaseUrl}/functions/v1/photo?id=${encodeURIComponent(photoId)}`;
  if (!shown) img.removeAttribute("src");
  img.hidden = !shown;
  clearTimeout(photoExpiry);
  const end = photoId === null ? null : freshness.expiry(photoId, Date.now());
  if (end !== null) photoExpiry = setTimeout(drawPhoto, end - Date.now() + 50);
}

/** profile_check for the photo, with the publishable key only. A failure confirms nothing. */
async function checkPhoto() {
  if (photoId === null || document.visibilityState !== "visible") return;
  const id = photoId;
  const sentAt = Date.now();
  try {
    const res = await fetch(`${config.supabaseUrl}/rest/v1/rpc/profile_check`, {
      method: "POST",
      headers: { apikey: config.publishableKey, "content-type": "application/json" },
      body: JSON.stringify({ p_ids: [id] }),
      credentials: "omit",
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`profile_check answered ${res.status}`);
    freshness.answer([id], await res.json(), sentAt);
  } catch {
    // Nothing confirmed: it runs out on its own.
  }
  drawPhoto();
}

setInterval(() => void checkPhoto(), CHECK_EVERY_MS);
document.addEventListener("visibilitychange", () => {
  drawPhoto();
  if (document.visibilityState === "visible") void checkPhoto();
});
$("creator-photo").addEventListener("error", () => { $("creator-photo").hidden = true; });

/** Show a video: a turn of its own, with nothing left over from the last one. */
function open(newCode, ours = false) {
  turn += 1;
  code = newCode;
  picked = ours;
  if (code) seen.add(picks.clipOf(code));
  clear();
  showOwn(own.code !== null && location.pathname === own.path);
  if (onOwn) video.poster = own.poster;
  recovery = new Recovery();
  gen = 0;
  currentUrl = null;
  nativeSrc = null;
  opened = false;
  asking = false;
  playWhenFresh = false;
  photoId = null;
  drawPhoto();
  $("info").hidden = true;
  $("play").hidden = true;
  swap($("pause"), null);
  $("copied").hidden = true;
  $("sound").hidden = !video.muted;
  const more = picks.nextPick(seen) !== null;
  for (const b of document.querySelectorAll(".next")) b.hidden = !more;
  // Just after a publish this script can meet the page from before, which has no title there.
  const ending = $("end-title");
  if (ending) ending.textContent = more ? "Another one?" : "That's all we picked. There are more in the app.";
  start();
}

/** The next of our picks, under an address of its own, so Back and Send mean the one on screen.
 *  `instead`: of one that turned out to be gone, which then leaves no step behind. */
function next(instead = false) {
  const pick = picks.nextPick(seen);
  if (pick === null) return instead ? unavailable() : undefined;
  history[instead ? "replaceState" : "pushState"](null, "", `${PLAYER}?id=${pick}`);
  open(pick, true);
}

/** What the address asks for: this page's own clip, the link's video, or our opener where it names none. */
function openAddress() {
  // Next, a reload, then Back: this is the player's page, at the address of a clip's own. Fetch that one.
  if (location.pathname !== own.path && location.pathname !== PLAYER) return location.reload();
  if (own.code !== null && location.pathname === own.path) return open(own.code);
  open(picks.firstCode(location.search, picks.START), !new URLSearchParams(location.search).has("id"));
}

async function start() {
  const myTurn = turn;
  show(null);
  $("loading").hidden = false;
  if (!code || !config.supabaseUrl) return unavailable();
  if (!nativeHls) loadHls().catch(() => undefined);  // while the URL is asked for; attach says if it failed
  try {
    const asked = Date.now();  // the answer is news as of when it was asked for, not when it came
    const answer = await ask(!opened && !crawler);  // Try again after a failed start doesn't count twice
    if (myTurn !== turn) return;
    opened = true;
    $("title").textContent = answer.title;
    $("creator-name").textContent = answer.creator_name;
    $("creator-handle").textContent = `@${answer.creator_handle}`;
    if (typeof answer.creator_photo === "string") {
      photoId = answer.creator_photo;
      freshness.confirm([photoId], asked);
      drawPhoto();
    }
    $("ai").hidden = !answer.ai_made;
    $("info").hidden = false;
    if (!onOwn) video.poster = thumbnailUrl(answer.url) ?? "";
    document.title = onOwn ? own.title : `${answer.title} | Bameow Club`;
    await attach(answer, asked, 0, true);
    if (myTurn === turn) started = true;
  } catch (e) {
    if (myTurn !== turn) return;
    if (e instanceof NotAvailable) return picked ? next(true) : unavailable();
    $("loading").hidden = true;
    show("broken");
  }
}

const app = appLink(config, navigator.userAgent, navigator.maxTouchPoints, Intl.DateTimeFormat().resolvedOptions().timeZone);
for (const a of document.querySelectorAll(".get-app")) {
  a.href = app;
  if (app === config.homeUrl) {  // no app for this phone, here: say what there is
    a.href = `${config.homeUrl}ai-cat-drama/`;
    a.textContent = "See all our videos";
  }
}
// Only where this phone has the app to get. Not by its id: just after a publish this script can meet
// the page from before, which has none.
for (const a of document.querySelectorAll(".more")) a.hidden = app === config.homeUrl;
$("brand").href = config.homeUrl;

/** Swap one button for the other, which takes the keyboard's place if the first had it. */
function swap(from, to) {
  const held = from && document.activeElement === from;
  if (from) from.hidden = true;
  if (to) to.hidden = false;
  if (held) to?.focus({ preventScroll: true });
}

video.addEventListener("playing", () => { $("loading").hidden = true; swap($("play"), $("pause")); });
// Paused by a tap (not at the end, and not given up): the play button says so.
video.addEventListener("pause", () => {
  if (started && !video.ended && $("broken").hidden) swap($("pause"), $("play"));
  else swap($("pause"), null);
});
video.addEventListener("waiting", () => { $("loading").hidden = false; });
video.addEventListener("volumechange", () => { $("sound").hidden = !video.muted; });
video.addEventListener("ended", () => { if (video.ended) show("end"); });  // not one from before Next
video.addEventListener("click", () => {
  if (video.muted) video.muted = false;
  else if (video.paused) play();
  else video.pause();
});

$("sound").addEventListener("click", () => { video.muted = false; });
$("play").addEventListener("click", () => play());
$("pause")?.addEventListener("click", () => video.pause());  // the page from before has none
$("again").addEventListener("click", () => {
  show(null);
  recovery.restart();
  video.currentTime = 0;
  play();
});
$("try-again").addEventListener("click", () => {
  show(null);
  if (!started) return start();
  playWhenFresh = true;
  act(recovery.retry());
});
for (const b of document.querySelectorAll(".next")) b.addEventListener("click", () => next());
addEventListener("keydown", (e) => { if (e.key === "ArrowDown" && !e.repeat && !onOwn) next(); });
// A swipe up is how every app of short videos moves on. Over a clip's words, both are for reading.
let touchY = null;
addEventListener("touchstart", (e) => { touchY = e.touches.length === 1 ? e.touches[0].clientY : null; }, { passive: true });
addEventListener("touchend", (e) => {
  if (!onOwn && touchY !== null && touchY - e.changedTouches[0].clientY > 70) next();
  touchY = null;
}, { passive: true });
addEventListener("popstate", openAddress);
$("send-back").addEventListener("click", async () => {
  // From this phone's own share sheet, to send it on, or back: one of ours goes by its own page, which
  // shows its picture in a chat (R54), and anyone else's by the same link (decision 49).
  const page = picks.pageOf?.(code);
  const url = page ? location.origin + page : shareLink(location.origin, location.pathname, code);
  const myTurn = turn;
  const say = (text) => { if (myTurn === turn) note(text); };
  if (navigator.share) {
    try {
      await navigator.share({ url });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;  // closed without sharing
      // Refused (no sheet here, say): copy instead.
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    say("Link copied");
  } catch {
    say(url);
  }
});

openAddress();
