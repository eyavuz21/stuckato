// Unit tests for api/agreement.js: what counts as a complete agreement, and the email the teacher receives.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkAgreement, agreementEmail } from '../api/agreement.js';

const ok = { who: 'parent', pupil: 'Sam', name: 'Alex Taylor', c1: true, c2: true, c3: false, version: '29 November 2026' };

test('a complete parent agreement passes, with recordings off unless ticked', () => {
  const r = checkAgreement(ok);
  assert.equal(r.error, undefined);
  assert.equal(r.row.pupil_name, 'Sam'); assert.equal(r.row.signer_name, 'Alex Taylor'); assert.equal(r.row.agree_sound, false);
  assert.equal(checkAgreement({ ...ok, c3: true }).row.agree_sound, true);
});
test('both required boxes must be ticked (true, not "true")', () => {
  assert.ok(checkAgreement({ ...ok, c1: false }).error);
  assert.ok(checkAgreement({ ...ok, c2: 'true' }).error);
});
test('a full name and, for a parent, the pupil name are required', () => {
  assert.ok(checkAgreement({ ...ok, name: 'Alex' }).error);
  assert.ok(checkAgreement({ ...ok, pupil: '  ' }).error);
});
test('an adult pupil needs no separate pupil name', () => {
  const r = checkAgreement({ ...ok, who: 'adult', pupil: '' });
  assert.equal(r.row.who, 'adult'); assert.equal(r.row.pupil_name, 'Alex Taylor');
});
test('long input is trimmed to the column limits', () => {
  const r = checkAgreement({ ...ok, pupil: 'x'.repeat(200), name: 'A ' + 'b'.repeat(200) });
  assert.ok(r.row.pupil_name.length <= 40); assert.ok(r.row.signer_name.length <= 80);
});
test('the email names the pupil and says no to recordings when box 3 is unticked', () => {
  const m = agreementEmail(checkAgreement(ok).row, '29 November 2026, 22:00');
  assert.match(m.subject, /Sam/); assert.match(m.subject, /no recordings/);
  assert.match(m.text, /Agreed by: Alex Taylor/); assert.match(m.text, /Sound recordings.*NO/);
});
