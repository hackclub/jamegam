// Central env reader for the signup/auth backend. Uses $env/dynamic/private so
// secrets resolve at runtime on Vercel (no rebuild needed to rotate a key).
// $lib/server/* is server-only - SvelteKit refuses to bundle it into the client.
import { env } from '$env/dynamic/private';

export const config = {
  airtable: {
    token: env.AIRTABLE_TOKEN,
    baseId: env.AIRTABLE_BASE_ID,
    table: env.AIRTABLE_TABLE || 'Sign Ups'
  },
  loops: {
    apiKey: env.LOOPS_API_KEY,
    txHasAccount: env.LOOPS_TX_WELCOME_HAS_ACCOUNT, // low-key "come hang out"
    txNoAccount: env.LOOPS_TX_WELCOME_NO_ACCOUNT, // "[action needed]" create account
    // between-jams variants (jam ended, next one not announced yet). ids default
    // in code so no Vercel provisioning is needed; env can still override.
    txBetweenHasAccount: env.LOOPS_TX_BETWEEN_HAS_ACCOUNT || 'cmrdt6ljn00c20jzqrwzw3zlu',
    txBetweenNoAccount: env.LOOPS_TX_BETWEEN_NO_ACCOUNT || 'cmrdtc0w100ga0j0gwjpei2ip'
  },
  hca: {
    issuer: (env.HCA_ISSUER || 'https://auth.hackclub.com').replace(/\/$/, ''),
    clientId: env.HCA_CLIENT_ID,
    clientSecret: env.HCA_CLIENT_SECRET,
    scope: env.HCA_SCOPE || 'openid email name slack_id verification_status',
    // The submit flow steps up to address + birthdate + phone (prize shipping
    // + age; phone because shipping labels need one and HCA addresses often
    // lack their own - the account-level number is the fallback). Signups stay
    // on the minimal scope above; only submitters get the bigger consent.
    // NOTE: every scope here must also be ticked on the HCA app registration.
    submitScope:
      env.HCA_SCOPE_SUBMIT ||
      `${env.HCA_SCOPE || 'openid email name slack_id verification_status'} address birthdate phone`
  },
  slack: {
    botToken: env.SLACK_BOT_TOKEN,
    channelId: env.SLACK_JAMEGAM_CHANNEL_ID, // for conversations.invite; the channel URL lives in the Loops template
    // #jame-gam-announcements; signups get auto-added here too. id defaults in
    // code so no Vercel provisioning is needed; env can still override.
    announceChannelId: env.SLACK_JAMEGAM_ANNOUNCE_CHANNEL_ID || 'C0BBDUFF7K8',
    signingSecret: env.SLACK_SIGNING_SECRET, // verifies the Events API callbacks (/api/slack/events)
    nephthysEventsUrl: env.NEPHTHYS_EVENTS_URL, // https://<nephthys host>/slack/events; unset = no forwarding
    // The IDV gate's DMs (postDM) only really send when this is exactly 'on'.
    // Anything else, including unset, logs the DM text instead, so local dev and
    // previews can never message a jammer.
    idvDms: env.IDV_DMS === 'on'
  },
  shop: {
    sessionSecret: env.SESSION_SECRET, // HMAC key for the shop session cookie
    ordersTable: env.AIRTABLE_ORDERS_TABLE || 'Shop Orders',
    submissionsTable: env.AIRTABLE_SUBMISSIONS_TABLE || 'Submission Form',
    yswsTable: env.AIRTABLE_YSWS_TABLE || 'YSWS Project Submission', // the unified DB component
    jamsTable: env.AIRTABLE_JAMS_TABLE || 'Jams' // one row per jam; /gallery names its sections from it
  },
  // Shared with the Submission Form "resolve identity" Airtable automation
  // (input.secret), which sends it as a Bearer token to /api/submit/resolve.
  submitResolveSecret: env.SUBMIT_RESOLVE_SECRET,
  // Vercel sends it as a Bearer token on every cron invocation (/api/cron/idv).
  // Unset means the cron route rejects everything, dry runs included.
  cronSecret: env.CRON_SECRET,
  // The day 7 "you haven't picked a prize" reminder (/api/cron/pick). Only sends
  // when exactly 'on'. LOOPS_TX_REVIEW is the Loops template ari's review emails
  // use (subject + lines); unset means Slack only.
  pickReminders: env.PICK_REMINDERS === 'on',
  loopsReviewId: env.LOOPS_TX_REVIEW,
  origin: env.ORIGIN, // optional; otherwise derived from the request origin
  // Apliiq print-on-demand: used only by /prizes/track-shirt to look up a
  // t-shirt order's status. Absent creds just make that one page say tracking
  // is unavailable; nothing else on the site depends on it.
  apliiq: {
    appId: env.APLIIQ_APP_ID,
    sharedSecret: env.APLIIQ_SHARED_SECRET
  },
  // Printful: also only for /prizes/track-shirt (orders typed as p<id>). No
  // token just makes those lookups say tracking is unavailable.
  printful: {
    token: env.PRINTFUL_TOKEN,
    storeId: env.PRINTFUL_STORE_ID || '18774672'
  }
};

// Airtable field names, in one place so they track the actual "Sign Ups" schema.
// The Loops list/event fields are auto (formula + createdTime) - we never write them.
export const F = {
  email: 'email',
  firstName: 'first_name',
  lastName: 'last_name',
  slackId: 'slack_id',
  status: 'verification_status', // external/check result, then HCA verification_status
  slackInvited: 'is_slack_invited',
  hadAccount: 'had_account_at_signup', // did they already have an HCA account at signup (set once, immutable)
  signupOrigin: 'signup_origin', // request origin host - prod vs dev
  jam: 'jam', // link to the current jam's row in the "Jams" table (JAM.airtableRecordId)
  // Submit flow only: the HCA access token (~6mo) + its ISO expiry, kept so a
  // later manual pull (GET {issuer}/api/v1/me with the token as Bearer) can
  // fetch live identity data - e.g. an address added to HCA after submitting.
  // Don't clear them: /api/submit/resolve reads the token to fill submissions.
  hcaToken: 'hca_access_token',
  hcaTokenExpires: 'hca_token_expires_at'
};
