// The 5-minute rule for the creator's photo (R29; profile-photos/plan.md, *Storage*), as
// the app keeps it (apps/mobile/src/lib/profile-freshness.ts). No DOM, so `node --test`
// runs it. A rendered <img> stays on an open page whatever its cache says, so the page
// draws the photo only while the database has confirmed it in the last 5 minutes:
// playback_url's answer confirms it as of the answer; profile_check every 4 minutes while
// the page is visible, and at once when it becomes visible, confirms or drops it. A check
// that fails confirms nothing, so the photo runs out: it fails closed. Older news never
// overwrites newer, but news from more than 5 minutes ahead is from before the viewer's clock was
// put right: it confirms nothing.

export const SHOWN_FOR_MS = 5 * 60_000;
export const CHECK_EVERY_MS = 4 * 60_000;

export class Freshness {
  constructor() {
    this.confirmed = new Map(); // id -> when last confirmed shown
    this.newest = new Map();    // id -> when the newest news about it is from
  }

  #news(id, at, shown) {
    const ahead = (this.newest.get(id) ?? -Infinity) - at;
    if (ahead > 0 && ahead < SHOWN_FOR_MS) return;
    this.newest.set(id, at);
    if (shown) this.confirmed.set(id, at);
    else this.confirmed.delete(id);
  }

  /** The database returned these ids at `at`: shown, as of then. */
  confirm(ids, at) {
    for (const id of ids) this.#news(id, at, true);
  }

  /** A profile_check sent at `sentAt` for `asked` answered `shown`; the rest are dropped. */
  answer(asked, shown, sentAt) {
    const yes = new Set(shown);
    for (const id of asked) this.#news(id, sentAt, yes.has(id));
  }

  shown(id, now) {
    const at = this.confirmed.get(id);
    return at !== undefined && Math.abs(now - at) < SHOWN_FOR_MS;
  }

  /** When this id runs out, or null if it isn't shown. */
  expiry(id, now) {
    return this.shown(id, now) ? this.confirmed.get(id) + SHOWN_FOR_MS : null;
  }
}
