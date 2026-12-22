// The day 7 prize reminder's rules. bun test scripts/pick-reminder.test.js
import { test, expect } from 'bun:test';
import { dueForReminder, reminderText } from '../src/lib/server/pickreminder.js';

const SENT = '2026-12-24T20:00:00Z'; // 3pm ET on dec 24: closes 11:59pm ET jan 3
const row = (extra = {}, id = 'rec1') => ({
  id,
  fields: { email: 'a@x.test', slack_id: 'U1', jam: '2026-12', review_status: 'Approved', approved_dm_sent_at: SENT, ...extra }
});
const at = (iso) => Date.parse(iso);
const DAY7 = at('2026-12-31T14:10:00Z');
const ids = (rows, orders = [], now = DAY7) => dueForReminder(rows, orders, now).map((r) => r.id);

test('goes out on day 7, even when the DM was sent later in the day than the cron runs', () => {
  expect(ids([row()], [], at('2026-12-30T14:10:00Z'))).toEqual([]);
  expect(ids([row()])).toEqual(['rec1']);
  expect(ids([row()], [], at('2027-01-03T14:10:00Z'))).toEqual(['rec1']); // a missed run catches up
  expect(ids([row()], [], at('2027-01-04T14:10:00Z'))).toEqual([]); // closed
});
test('not when they ordered, by email or slack id', () => {
  expect(ids([row()], [{ fields: { jam: '2026-12', email: 'A@x.test' } }])).toEqual([]);
  expect(ids([row()], [{ fields: { jam: '2026-12', email: 'b@x.test', slack_id: 'U1' } }])).toEqual([]);
  expect(ids([row()], [{ fields: { jam: '2026-10', email: 'a@x.test' } }])).toEqual(['rec1']);
});
test('once per person, and not without a prize', () => {
  expect(ids([row(), row({}, 'rec2')])).toEqual(['rec1']);
  expect(ids([row(), row({ pick_reminder_sent_at: SENT }, 'rec2')])).toEqual([]);
  expect(ids([row({ review_status: 'No Prize' })])).toEqual([]);
  expect(ids([row({ approved_dm_sent_at: undefined })])).toEqual([]);
  expect(ids([row({ jam: '2026-10' })])).toEqual([]); // 4 day window
});
test('quotes the shop deadline', () => {
  expect(reminderText(row().fields)).toContain('sunday, january 3 at 11:59pm ET');
});
