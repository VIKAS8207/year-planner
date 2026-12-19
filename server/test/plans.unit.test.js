import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIcs, escapeText, fold, stableUid } from '../src/calendar/ics.js';
import { validatePlan, sanitiseUserSteps, parseDue, MAX_STEPS } from '../src/plans/validate.js';

const window = { from: new Date(2027, 2, 1), to: new Date(2027, 3, 1) };
const good = (over = {}) => ({ text: 'Go for a run', why: 'Meetings leave no daytime [S]', dueAt: '2027-03-06', ...over });

test('ICS: structure, alarm, CRLF endings and deterministic UID', () => {
  const ev = { uid: stableUid('a', 'b'), start: new Date(Date.UTC(2027, 2, 6, 9)), summary: 'Run', description: 'From YearReflector plan' };
  const ics = buildIcs([ev], { now: new Date(Date.UTC(2026, 0, 1)) });
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /END:VCALENDAR\r\n$/);
  assert.match(ics, /DTSTART:20270306T090000Z/);
  assert.match(ics, /TRIGGER:-PT10M/);
  assert.match(ics, /SUMMARY:Run/);
  assert.equal(stableUid('a', 'b'), ev.uid);
  assert.equal(buildIcs([ev], { now: new Date(0) }), buildIcs([ev], { now: new Date(0) }));
  assert.ok(!ics.replaceAll('\r\n', '').includes('\n'));
});

test('ICS: user text cannot inject new lines or properties', () => {
  assert.equal(escapeText('a,b;c\\d\nBEGIN:VEVENT'), 'a\\,b\\;c\\\\d\\nBEGIN:VEVENT');
  const ics = buildIcs([{ uid: 'u', start: new Date(0), summary: 'x\r\nATTENDEE:evil' }]);
  assert.ok(!/^ATTENDEE:/m.test(ics));
});

test('ICS: long lines fold at 75 octets without splitting characters', () => {
  const folded = fold(`SUMMARY:${'é'.repeat(80)}`);
  for (const line of folded.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75);
  assert.equal(folded.replaceAll('\r\n ', ''), `SUMMARY:${'é'.repeat(80)}`);
});

test('validatePlan keeps good steps and reports why others were dropped', () => {
  const raw = { title: 'Better March', steps: [good(), good({ text: '' }), good({ dueAt: '2028-01-01' }), good({ dueAt: 'someday' }), good({ why: '' }), good({ text: 'Sleep', dueAt: '2027-03-02' })] };
  const { steps, dropped } = validatePlan(raw, window);
  assert.deepEqual(steps.map((s) => s.text), ['Sleep', 'Go for a run']); // sorted by date
  assert.deepEqual(dropped.map((d) => d.reason), ['empty text', 'date outside the planning window', 'no valid date', 'no rationale']);
});

test('validatePlan rejects a plan with nothing usable and caps the step count', () => {
  assert.throws(() => validatePlan({ title: 't', steps: [good({ text: '' })] }, window), /None of the suggested steps/);
  assert.throws(() => validatePlan({ steps: [good()] }, window), /no title/);
  assert.throws(() => validatePlan({ title: 't' }, window), /no steps/);
  const many = { title: 't', steps: Array.from({ length: MAX_STEPS + 3 }, () => good()) };
  assert.equal(validatePlan(many, window).steps.length, MAX_STEPS);
});

test('sanitiseUserSteps validates edits and parseDue handles bare dates', () => {
  assert.equal(parseDue('2027-03-06').getHours(), 9);
  assert.equal(parseDue('nope'), null);
  assert.throws(() => sanitiseUserSteps([]), /at least one/);
  assert.throws(() => sanitiseUserSteps([{ text: 'x', dueAt: 'bad' }]), /valid date/);
  const [s] = sanitiseUserSteps([{ text: '  Walk\n now ', dueAt: '2030-01-01', source: 'manual' }]);
  assert.equal(s.text, 'Walk now');
  assert.equal(s.source, 'manual');
});
