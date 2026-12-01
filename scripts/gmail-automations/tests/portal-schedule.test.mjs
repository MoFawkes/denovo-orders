import test from 'node:test';
import assert from 'node:assert/strict';
import { scheduledSubmissionEnabled } from '../lib/portal-schedule.mjs';

test('scheduled submission is on by default', () => {
  assert.equal(scheduledSubmissionEnabled({}), true);
  assert.equal(scheduledSubmissionEnabled({ PORTAL_SCHEDULED_ENABLED: '' }), true);
  assert.equal(scheduledSubmissionEnabled({ PORTAL_SCHEDULED_ENABLED: '1' }), true);
});

test("'0' is the kill switch", () => {
  assert.equal(scheduledSubmissionEnabled({ PORTAL_SCHEDULED_ENABLED: '0' }), false);
  assert.equal(scheduledSubmissionEnabled({ PORTAL_SCHEDULED_ENABLED: ' 0 ' }), false);
});
