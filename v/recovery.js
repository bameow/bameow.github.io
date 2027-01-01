// When the web player asks for a fresh signed URL (R14), and when it gives up. No DOM:
// player.js reports what the video does and acts on the answer; recovery.test.js tests it.
//
// - Each URL is a generation. A failure of the current one asks for a fresh URL at most
//   once; more failures of the same URL, or any of an older one, are ignored.
// - A failure is a media error, or a stall whose URL the CDN refuses. iOS doesn't always
//   report a URL that dies mid-play as an error, so after 10 s without progress while it
//   should be playing, the page asks the CDN about the URL (one HEAD, as the app does): a
//   refusal is a failure; an answer means a slow network, which a fresh URL wouldn't help,
//   so it waits another 10 s.
// - The one ask comes back only once a fresh URL plays on: its time moves forward in small
//   steps past where the swap put it. A jump (the swap restoring the old position, Watch
//   again) isn't playing. A second failure before then gives up: "This video won't play
//   right now", with Try again.
// - A minute before a URL expires, a fresh one replaces it. If asking for it fails, the
//   URL in hand plays on until it lapses, and it asks again 10 s later. When it expires goes by
//   how long ago it was asked for (lapsesAt), never by the server's time against the viewer's
//   clock: on a phone 14 minutes fast every URL looked expired as it came, and the video was
//   loaded again every second.

export const STALL_MS = 10_000;
export const RENEW_LEAD_MS = 60_000;
export const RENEW_RETRY_MS = 10_000;
/** How long playback_url signs a URL for (R14). Made shorter there, it must be here first. */
export const URL_LIFE_MS = 15 * 60_000;
/** A bigger jump of the video's time is a seek, not playing (timeupdate comes ~4 times a second). */
export const MAX_STEP_S = 3;

/** When a URL asked for at `askedMs` lapses, by the clock that `askedMs` was read from. A little
 *  early, never late: the server signed it after it was asked. */
export function lapsesAt(askedMs) {
  return askedMs + URL_LIFE_MS;
}

export class Recovery {
  constructor({ stallMs = STALL_MS, renewLeadMs = RENEW_LEAD_MS, renewRetryMs = RENEW_RETRY_MS } = {}) {
    this.stallMs = stallMs;
    this.renewLeadMs = renewLeadMs;
    this.renewRetryMs = renewRetryMs;
    this.gen = 0;              // the URL in use; 0 until the first arrives
    this.asking = null;        // "refresh" or "renew" while a fresh URL is on its way
    this.mayRefresh = true;    // the one ask after a failure
    this.failedGen = 0;        // the generation whose failure spent it
    this.gaveUp = false;
    this.renewAt = Infinity;
    this.lastTime = null;      // the current URL's last reported position
    this.floor = 0;            // where a swap put the video: playing means passing it
    this.lastProgressAt = 0;
    this.wasPlaying = false;
    this.checking = 0;         // the generation whose stall is being checked
  }

  /** Does the CDN's answer to a HEAD mean the URL has died? (As the app's stall.ts.) */
  static dead(status) {
    return status === 401 || status === 403 || status === 404 || status === 410;
  }

  /** A URL is in place (the first, or a fresh one, restored at `startAt` seconds).
   *  Returns its generation. */
  begin(expiresAtMs, nowMs, startAt = 0) {
    this.gen += 1;
    this.asking = null;
    this.gaveUp = false;
    this.renewAt = expiresAtMs - this.renewLeadMs;
    this.lastTime = null;
    this.floor = startAt;
    this.lastProgressAt = nowMs;
    this.checking = 0;
    return this.gen;
  }

  /** The video's position, from `timeupdate`. A small step forward, past where the swap put
   *  it, is progress; the first report, a stand-still, a jump and the restore aren't. */
  progress(gen, currentTime, nowMs) {
    if (gen !== this.gen) return;
    const previous = this.lastTime;
    this.lastTime = currentTime;
    if (previous === null || currentTime <= previous || currentTime - previous > MAX_STEP_S) return;
    if (currentTime <= this.floor) return;
    this.floor = 0;  // it played: from now on, Watch again from 0 counts too
    this.lastProgressAt = nowMs;
    if (!this.mayRefresh && gen > this.failedGen) this.mayRefresh = true;
  }

  /** A media error of generation `gen`. Returns "refresh", "fail" or null. */
  failure(gen) {
    if (gen !== this.gen || this.gaveUp || this.asking === "refresh") return null;
    if (this.mayRefresh) {
      this.mayRefresh = false;
      this.failedGen = gen;
      this.asking = "refresh";
      return "refresh";
    }
    this.gaveUp = true;
    this.asking = null;
    return "fail";
  }

  /**
   * Called every second. `playing`: it should be playing (not paused, not ended).
   * Returns "check" for a stall (ask the CDN about the URL, then call checked()), "renew"
   * when the URL nears its expiry, or null.
   */
  tick(nowMs, playing) {
    if (this.gen === 0 || this.gaveUp) return null;
    if (playing && !this.wasPlaying) this.lastProgressAt = nowMs;  // a pause isn't a stall
    this.wasPlaying = playing;
    if (playing && this.asking !== "refresh" && !this.checking && nowMs - this.lastProgressAt >= this.stallMs) {
      this.checking = this.gen;
      return "check";
    }
    if (this.asking === null && nowMs >= this.renewAt) {
      this.asking = "renew";
      return "renew";
    }
    return null;
  }

  /** Where a fresh URL should start: where the video was, not where a swap that failed
   *  before restoring it left the element (at 0). */
  resumeAt() {
    return this.lastTime === null ? this.floor : Math.max(this.lastTime, this.floor);
  }

  /** Watch again: the video starts over, so neither the old position nor a restore holds. */
  restart() {
    this.floor = 0;
    this.lastTime = null;
  }

  /** The CDN's answer about a stalled URL. Returns "refresh" or "fail" if it died, else null. */
  checked(gen, dead, nowMs) {
    if (gen !== this.checking) return null;  // a fresh URL came meanwhile
    this.checking = 0;
    if (dead) return this.failure(gen);
    this.lastProgressAt = nowMs;  // it answers: a slow network. Wait another stretch.
    return null;
  }

  /** Asking for a fresh URL failed. Returns "fail" after a failure, or null for a renewal. */
  askFailed(nowMs) {
    if (this.asking === "renew") {
      this.asking = null;
      this.renewAt = nowMs + this.renewRetryMs;  // the URL in hand plays on
      return null;
    }
    if (this.asking === "refresh") {
      this.asking = null;
      this.gaveUp = true;
      return "fail";
    }
    return null;
  }

  /** Try again, after giving up: one more ask, spent until a fresh URL plays on. */
  retry() {
    this.gaveUp = false;
    this.mayRefresh = false;
    this.failedGen = this.gen;
    this.asking = "refresh";
    return "refresh";
  }
}
