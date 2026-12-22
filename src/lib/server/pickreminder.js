// Who gets the "you haven't picked a prize yet" reminder, as a pure function so
// it can be tested without Airtable or Slack. /api/cron/pick does the I/O.
import { SHOP_STATUSES, closesAtFor, closesTextFor, pickWindowDays } from '../shop.js';

const DAY = 86400000;
export const REMIND_ON_DAY = 7;

const key = (v) => String(v ?? '').trim().toLowerCase();

/** Rows to remind now: from day 7 (ET) until the shop closes for them, once per person per jam. */
export function dueForReminder(rows, orders, now) {
  const seen = new Set();
  const mark = (f) => {
    for (const who of [key(f.email), key(f.slack_id)]) if (who) seen.add(`${f.jam}|${who}`);
  };
  const has = (f) => [key(f.email), key(f.slack_id)].some((who) => who && seen.has(`${f.jam}|${who}`));
  // any order counts, canceled ones too: they did pick
  for (const o of orders) mark(o.fields);
  for (const r of rows) if (r.fields.pick_reminder_sent_at) mark(r.fields);

  const due = [];
  for (const r of rows) {
    const f = r.fields;
    const days = pickWindowDays(f.jam);
    if (days <= REMIND_ON_DAY || !f.approved_dm_sent_at || !SHOP_STATUSES.includes(f.review_status)) continue;
    const closes = closesAtFor(f.approved_dm_sent_at, f.jam);
    if (now >= closes || now <= closes - (days - REMIND_ON_DAY + 1) * DAY || has(f)) continue;
    mark(f);
    due.push(r);
  }
  return due;
}

// PLACEHOLDER COPY, for Augie to rewrite before PICK_REMINDERS goes on.
export const REMINDER_SUBJECT = 'pick your jame gam prize!';
export const reminderText = (f) =>
  `hey! you haven't picked your jame gam prize yet. you have until ${closesTextFor(f.approved_dm_sent_at, f.jam)}: https://jamegam.hackclub.com/prizes`;
