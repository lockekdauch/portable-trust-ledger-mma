import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PILOT_CONSENT_TEXT,
  PILOT_EMAIL,
  PILOT_PRESET_VERSION,
  PILOT_SUBJECT,
  buildPilotFeedbackPayload,
  buildPilotMailto,
  buildPilotSummary,
  buildPilotWebhookPayload,
  normalizePilotInput,
  validatePilotInput
} from '../public/js/pilot.js';

function validInput(overrides = {}) {
  return {
    role: 'Fight Manager',
    nameOrg: 'Rivera Fight Management',
    contact: 'coach@example.com',
    bouts: '1',
    q1: 'Weigh-in allowance and missed weight penalty.',
    q2: 'Travel and lodging terms.',
    q3: 'Mostly',
    q3Note: 'Needs a commission stamp box.',
    q4: 'Maybe',
    q4Why: 'Need offline verification steps.',
    q5: 'Reduce the number of required fields.',
    consent: true,
    ...overrides
  };
}

test('pilot validation accepts a complete submission and normalizes whitespace', () => {
  const input = validInput({
    nameOrg: '  Rivera   Fight Management ',
    q1: '  Clause A\r\nClause B  '
  });
  assert.equal(validatePilotInput(input), null);
  const clean = normalizePilotInput(input);
  assert.equal(clean.nameOrg, 'Rivera Fight Management');
  assert.equal(clean.q1, 'Clause A\nClause B');
  assert.equal(clean.consent, true);
});

test('pilot validation requires role, contact, feedback and consent', () => {
  assert.equal(validatePilotInput(validInput({ role: 'Referee' })).field, 'pilot-role');
  assert.equal(validatePilotInput(validInput({ nameOrg: '   ' })).field, 'pilot-name-org');
  assert.equal(validatePilotInput(validInput({ contact: '' })).field, 'pilot-contact');
  assert.equal(validatePilotInput(validInput({ q1: '' })).field, 'pilot-q1');
  assert.equal(validatePilotInput(validInput({ q2: '' })).field, 'pilot-q2');
  assert.equal(validatePilotInput(validInput({ q3: 'Almost' })).field, 'pilot-q3');
  assert.equal(validatePilotInput(validInput({ q4: 'Never' })).field, 'pilot-q4');
  assert.equal(validatePilotInput(validInput({ q5: '' })).field, 'pilot-q5');
  assert.equal(validatePilotInput(validInput({ consent: false })).field, 'pilot-consent');
});

test('pilot bouts count is optional but must be a positive whole number when present', () => {
  assert.equal(validatePilotInput(validInput({ bouts: '' })), null);
  assert.equal(validatePilotInput(validInput({ bouts: '12' })), null);
  assert.equal(validatePilotInput(validInput({ bouts: '0' })).field, 'pilot-bouts');
  assert.equal(validatePilotInput(validInput({ bouts: '2.5' })).field, 'pilot-bouts');
  assert.equal(validatePilotInput(validInput({ bouts: '-1' })).field, 'pilot-bouts');
  assert.equal(validatePilotInput(validInput({ bouts: '1000' })).field, 'pilot-bouts');
});

test('pilot summary contains all answers and the consent text', () => {
  const summary = buildPilotSummary(validInput(), '2026-12-23T10:00:00.000Z');
  assert.match(summary, /^PTL MMA PILOT STUDY SUBMISSION/);
  assert.match(summary, /Submitted \(UTC\): 2026-12-23T10:00:00\.000Z/);
  assert.match(summary, /Role: Fight Manager/);
  assert.match(summary, /Name \/ Organization: Rivera Fight Management/);
  assert.match(summary, /Preferred Contact: coach@example\.com/);
  assert.match(summary, /Bouts \/ cards planned: 1/);
  assert.match(summary, /Answer: Mostly/);
  assert.match(summary, /Note: Needs a commission stamp box\./);
  assert.match(summary, /Answer: Maybe/);
  assert.match(summary, /Why: Need offline verification steps\./);
  assert.match(summary, /Reduce the number of required fields\./);
  assert.ok(summary.includes(`Consent: ${PILOT_CONSENT_TEXT}`));
});

test('pilot mailto link targets the author with the required subject and encoded body', () => {
  const summary = buildPilotSummary(validInput({ q1: 'Weight & purse + bonus' }), '2026-12-23T10:00:00.000Z');
  const link = buildPilotMailto(summary);
  assert.ok(link.startsWith(`mailto:${PILOT_EMAIL}?subject=${encodeURIComponent(PILOT_SUBJECT)}&body=`));
  assert.equal(PILOT_SUBJECT, 'PTL MMA Pilot Study Submission');
  const body = decodeURIComponent(link.split('&body=')[1]);
  assert.equal(body, summary);
});

test('pilot feedback payload maps form fields for /api/pilot-feedback', () => {
  const payload = buildPilotFeedbackPayload(validInput());
  assert.equal(payload.agreed, true);
  assert.equal(payload.role, 'Fight Manager');
  assert.equal(payload.nameOrg, 'Rivera Fight Management');
  assert.equal(payload.contact, 'coach@example.com');
  assert.equal(payload.plannedBouts, '1');
  assert.equal(payload.mostUseful, 'Weigh-in allowance and missed weight penalty.');
  assert.equal(payload.missingClause, 'Travel and lodging terms.');
  assert.equal(payload.pdfFit, 'Mostly — Needs a commission stamp box.');
  assert.equal(payload.coldVerify, 'Maybe — Need offline verification steps.');
  assert.equal(payload.biggestFriction, 'Reduce the number of required fields.');
  assert.equal(payload.presetVersion, 'mma-v1');
  assert.equal(PILOT_PRESET_VERSION, 'mma-v1');
});

test('pilot webhook payload is structured JSON with optional bouts null when absent', () => {
  const payload = buildPilotWebhookPayload(validInput({ bouts: '' }), '2026-12-23T10:00:00.000Z');
  assert.equal(payload.format, 'ptl-mma-pilot-submission');
  assert.equal(payload.version, 1);
  assert.equal(payload.submitted_at, '2026-12-23T10:00:00.000Z');
  assert.equal(payload.role, 'Fight Manager');
  assert.equal(payload.name_organization, 'Rivera Fight Management');
  assert.equal(payload.contact, 'coach@example.com');
  assert.equal(payload.bouts_planned, null);
  assert.equal(payload.feedback.most_useful_field, 'Weigh-in allowance and missed weight penalty.');
  assert.equal(payload.feedback.missing_bout_term_or_clause, 'Travel and lodging terms.');
  assert.equal(payload.feedback.printable_pdf_match, 'Mostly');
  assert.equal(payload.feedback.printable_pdf_note, 'Needs a commission stamp box.');
  assert.equal(payload.feedback.cold_verify_proof_bundle, 'Maybe');
  assert.equal(payload.feedback.cold_verify_why, 'Need offline verification steps.');
  assert.equal(payload.feedback.biggest_friction_or_improvement, 'Reduce the number of required fields.');
  assert.equal(payload.consent, true);
  assert.equal(payload.consent_text, PILOT_CONSENT_TEXT);
  assert.equal(JSON.parse(JSON.stringify(payload)).bouts_planned, null);
});
