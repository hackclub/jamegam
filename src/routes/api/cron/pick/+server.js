// GET /api/cron/pick: daily (vercel.json, about 10am ET). Reminds approved
// people who haven't picked a prize by day 7, by Slack DM and email. Who is due
// lives in $lib/server/pickreminder.js. Same auth as /api/cron/idv.
//
// Sends only with PICK_REMINDERS=on; otherwise, or with `?dry=1`, it reports who
// it would remind. Needs Submission Form.pick_reminder_sent_at: the row is
// stamped before anything is sent, so a missing field means nothing goes out
// and nobody is ever reminded twice.
import { json } from '@sveltejs/kit';
import { timingSafeEqual } from 'node:crypto';
import { config as app } from '$lib/server/config.js';
import { listAll, patchRecord } from '$lib/server/shopdb.js';
import { postDM } from '$lib/server/slack.js';
import { sendTransactional } from '$lib/server/loops.js';
import { SHOP_JAMS, pickWindowDays } from '$lib/shop.js';
import { dueForReminder, reminderText, REMINDER_SUBJECT, REMIND_ON_DAY } from '$lib/server/pickreminder.js';

export const prerender = false;
export const config = { maxDuration: 60 };

function authorized(request) {
  if (!app.cronSecret) return false;
  const given = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${app.cronSecret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET({ request, url }) {
  if (!authorized(request)) return json({ ok: false, error: 'unauthorized' }, { status: 401 });
  const dry = url.searchParams.get('dry') === '1' || !app.pickReminders;

  const jams = SHOP_JAMS.filter((j) => pickWindowDays(j) > REMIND_ON_DAY);
  if (!jams.length) return json({ ok: true, dry, reminded: [] });
  const inJams = `OR(${jams.map((j) => `{jam}='${j}'`).join(', ')})`;
  const [rows, orders] = await Promise.all([
    listAll(app.shop.submissionsTable, `AND(${inJams}, {approved_dm_sent_at})`),
    listAll(app.shop.ordersTable, inJams)
  ]);

  const reminded = [];
  for (const r of dueForReminder(rows, orders, Date.now())) {
    const f = r.fields;
    if (dry) {
      reminded.push({ row: r.id, sent: [] });
      continue;
    }
    try {
      await patchRecord(app.shop.submissionsTable, r.id, { pick_reminder_sent_at: new Date().toISOString() });
    } catch (err) {
      console.error(`[pick-cron] ${r.id} not stamped, so not sent:`, err?.message ?? err);
      continue;
    }
    const text = reminderText(f);
    const sends = {
      slack: f.slack_id && (() => postDM(f.slack_id, text, { on: true })),
      email:
        f.email &&
        app.loopsReviewId &&
        (() =>
          sendTransactional({
            transactionalId: app.loopsReviewId,
            email: f.email,
            dataVariables: { subject: REMINDER_SUBJECT, lines: [{ text }] }
          }))
    };
    const sent = [];
    for (const [how, send] of Object.entries(sends)) {
      if (!send) continue;
      try {
        await send();
        sent.push(how);
      } catch (err) {
        console.error(`[pick-cron] ${how} failed for ${r.id}:`, err?.message ?? err);
      }
    }
    // neither went out: clear the stamp so tomorrow's run tries again
    if (!sent.length)
      await patchRecord(app.shop.submissionsTable, r.id, { pick_reminder_sent_at: null }).catch((err) =>
        console.error(`[pick-cron] ${r.id} could not be un-stamped:`, err?.message ?? err)
      );
    reminded.push({ row: r.id, sent });
  }
  console.log(`[pick-cron] ${dry ? 'dry run: ' : ''}${rows.length} approved rows, ${reminded.length} due`);
  return json({ ok: true, dry, reminded });
}
