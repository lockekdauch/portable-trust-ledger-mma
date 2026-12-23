import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEVELOPER_EMAIL,
  DEVELOPER_FOCUS_OPTIONS,
  DEVELOPER_ROLE,
  DEVELOPER_SUBJECT,
  buildDeveloperFeedbackPayload,
  buildDeveloperMailto,
  buildDeveloperSummary,
  normalizeDeveloperInput,
  validateDeveloperInput
} from '../public/js/developer.js';

function validInput(overrides = {}) {
  return {
    name: 'Alex Rivera',
    focus: 'Technical Partner',
    contact: '@alexbuilds',
    message: 'Interested in automated cold-verification tooling.',
    ...overrides
  };
}

test('developer focus options expose the expected four choices', () => {
  assert.deepEqual(DEVELOPER_FOCUS_OPTIONS, [
    'Contract Work',
    'Technical Partner',
    'Audit',
    'Commercial License'
  ]);
});

test('developer validation accepts a complete inquiry and normalizes whitespace', () => {
  const input = validInput({ name: '  Alex   Rivera ', message: '  Line one\r\nLine two  ' });
  assert.equal(validateDeveloperInput(input), null);
  const clean = normalizeDeveloperInput(input);
  assert.equal(clean.name, 'Alex Rivera');
  assert.equal(clean.message, 'Line one\nLine two');
});

test('developer validation requires name, focus, contact and message', () => {
  assert.equal(validateDeveloperInput(validInput({ name: ' ' })).field, 'dev-name');
  assert.equal(validateDeveloperInput(validInput({ focus: '' })).field, 'dev-focus');
  assert.equal(validateDeveloperInput(validInput({ focus: 'Other' })).field, 'dev-focus');
  assert.equal(validateDeveloperInput(validInput({ contact: '' })).field, 'dev-contact');
  assert.equal(validateDeveloperInput(validInput({ message: '  ' })).field, 'dev-message');
});

test('developer summary contains all inquiry fields and timestamp', () => {
  const summary = buildDeveloperSummary(validInput(), '2026-12-23T12:00:00.000Z');
  assert.match(summary, /^PTL MMA DEVELOPER INQUIRY/);
  assert.match(summary, /Submitted \(UTC\): 2026-12-23T12:00:00\.000Z/);
  assert.match(summary, /Name \/ Handle: Alex Rivera/);
  assert.match(summary, /Focus: Technical Partner/);
  assert.match(summary, /Contact: @alexbuilds/);
  assert.match(summary, /Message:\nInterested in automated cold-verification tooling\./);
});

test('developer mailto targets the author with the required subject and encoded body', () => {
  const summary = buildDeveloperSummary(validInput({ message: 'Audit & review + report' }), '2026-12-23T12:00:00.000Z');
  const link = buildDeveloperMailto(summary);
  assert.equal(DEVELOPER_SUBJECT, 'PTL MMA Developer Inquiry');
  assert.equal(DEVELOPER_EMAIL, 'lockekdauch@proton.me');
  assert.ok(link.startsWith(`mailto:${DEVELOPER_EMAIL}?subject=${encodeURIComponent(DEVELOPER_SUBJECT)}&body=`));
  assert.equal(decodeURIComponent(link.split('&body=')[1]), summary);
});

test('developer feedback payload reuses pilot feedback fields with developer role and agreement', () => {
  const payload = buildDeveloperFeedbackPayload(validInput());
  assert.equal(payload.agreed, true);
  assert.equal(payload.role, 'Developer / Partner');
  assert.equal(DEVELOPER_ROLE, 'Developer / Partner');
  assert.equal(payload.nameOrg, 'Alex Rivera');
  assert.equal(payload.contact, '@alexbuilds');
  assert.equal(payload.mostUseful, 'Focus: Technical Partner');
  assert.equal(payload.biggestFriction, 'Interested in automated cold-verification tooling.');
  assert.equal(payload.presetVersion, 'mma-v1');
});
