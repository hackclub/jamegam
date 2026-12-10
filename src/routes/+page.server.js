// The landing page is rendered on Vercel with ISR instead of prerendered at
// build, so the hero's "[n] and counting" note ships inside the HTML and shows
// on first paint. Vercel serves the cached page and rebuilds it in the
// background at most every 5 minutes, so no visitor waits on the Airtable
// sweep (it pages through every signup row, hence the generous maxDuration).
import { countSignups } from '$lib/server/airtable.js';

export const prerender = false;
export const config = { isr: { expiration: 300 }, maxDuration: 60 };

const TTL_MS = 5 * 60 * 1000;
let cache = { count: null, at: 0 };

export async function load() {
  if (cache.count === null || Date.now() - cache.at >= TTL_MS) {
    try {
      cache = { count: await countSignups(), at: Date.now() };
    } catch (err) {
      // keep the last good count; with none, the hero falls back to fetching it
      console.error('[home] signup count failed:', err);
    }
  }
  return { signupCount: cache.count };
}
