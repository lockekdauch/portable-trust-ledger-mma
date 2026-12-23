/**
 * Pilot Study form helpers: validation, formatted summary, mailto link and
 * webhook payload. Pure functions only (no DOM) so they also run under
 * `node --test`.
 */

export const PILOT_EMAIL = 'lockekdauch@proton.me';
export const PILOT_SUBJECT = 'PTL MMA Pilot Study Submission';
export const PILOT_FORMAT = 'ptl-mma-pilot-submission';
export const PILOT_PRESET_VERSION = 'mma-v1';

export const PILOT_CONSENT_TEXT =
  'I agree to participate in the non-commercial pilot study and understand this is a verification prototype.';

export const PILOT_ROLES = [
  'Fight Manager',
  'Gym Owner / Coach',
  'Promoter / Matchmaker',
  'Fighter',
  'Other'
];

export const PILOT_PDF_ANSWERS = ['Yes', 'Mostly', 'No'];
export const PILOT_BUNDLE_ANSWERS = ['Yes', 'Maybe', 'Unlikely'];

const singleLine = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const multiLine = (value) =>
  String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, '').trim())
    .filter((line) => line.length > 0)
    .join('\n');

export function normalizePilotInput(input = {}) {
  return {
    role: singleLine(input.role),
    nameOrg: singleLine(input.nameOrg),
    contact: singleLine(input.contact),
    bouts: singleLine(input.bouts),
    q1: multiLine(input.q1),
    q2: multiLine(input.q2),
    q3: singleLine(input.q3),
    q3Note: multiLine(input.q3Note),
    q4: singleLine(input.q4),
    q4Why: multiLine(input.q4Why),
    q5: multiLine(input.q5),
    consent: Boolean(input.consent)
  };
}

/** Returns `{ field, message }` for the first invalid field, or null when valid. */
export function validatePilotInput(input = {}) {
  const clean = normalizePilotInput(input);
  if (!PILOT_ROLES.includes(clean.role)) {
    return { field: 'pilot-role', message: 'Choose your role.' };
  }
  if (!clean.nameOrg) {
    return { field: 'pilot-name-org', message: 'Enter your name or organization.' };
  }
  if (!clean.contact) {
    return {
      field: 'pilot-contact',
      message: 'Enter your preferred contact (email or Telegram/Line).'
    };
  }
  if (clean.bouts) {
    if (!/^\d+$/.test(clean.bouts) || Number(clean.bouts) < 1 || Number(clean.bouts) > 999) {
      return {
        field: 'pilot-bouts',
        message: 'Number of bouts/cards planned must be a whole number between 1 and 999.'
      };
    }
  }
  if (!clean.q1) {
    return { field: 'pilot-q1', message: 'Answer question 1: which MMA contract field was most useful?' };
  }
  if (!clean.q2) {
    return {
      field: 'pilot-q2',
      message: 'Answer question 2: was any important bout term or clause missing?'
    };
  }
  if (!PILOT_PDF_ANSWERS.includes(clean.q3)) {
    return {
      field: 'pilot-q3',
      message: 'Answer question 3: did the printable PDF match what you/your commission expect?'
    };
  }
  if (!PILOT_BUNDLE_ANSWERS.includes(clean.q4)) {
    return {
      field: 'pilot-q4',
      message: 'Answer question 4: would you save and verify the .json + .ots proof bundle cold?'
    };
  }
  if (!clean.q5) {
    return {
      field: 'pilot-q5',
      message: 'Answer question 5: what is the single biggest friction point or improvement needed?'
    };
  }
  if (!clean.consent) {
    return {
      field: 'pilot-consent',
      message: 'You must agree to participate in the non-commercial pilot study before submitting.'
    };
  }
  return null;
}

export function buildPilotWebhookPayload(input = {}, submittedAt = new Date().toISOString()) {
  const clean = normalizePilotInput(input);
  return {
    format: PILOT_FORMAT,
    version: 1,
    submitted_at: submittedAt,
    role: clean.role,
    name_organization: clean.nameOrg,
    contact: clean.contact,
    bouts_planned: clean.bouts ? Number(clean.bouts) : null,
    feedback: {
      most_useful_field: clean.q1,
      missing_bout_term_or_clause: clean.q2,
      printable_pdf_match: clean.q3,
      printable_pdf_note: clean.q3Note,
      cold_verify_proof_bundle: clean.q4,
      cold_verify_why: clean.q4Why,
      biggest_friction_or_improvement: clean.q5
    },
    consent: clean.consent,
    consent_text: PILOT_CONSENT_TEXT
  };
}

export function buildPilotFeedbackPayload(input = {}) {
  const clean = normalizePilotInput(input);
  return {
    agreed: clean.consent,
    role: clean.role,
    nameOrg: clean.nameOrg,
    contact: clean.contact,
    plannedBouts: clean.bouts,
    mostUseful: clean.q1,
    missingClause: clean.q2,
    pdfFit: [clean.q3, clean.q3Note].filter(Boolean).join(' — '),
    coldVerify: [clean.q4, clean.q4Why].filter(Boolean).join(' — '),
    biggestFriction: clean.q5,
    presetVersion: PILOT_PRESET_VERSION
  };
}

export function buildPilotSummary(input = {}, submittedAt = new Date().toISOString()) {
  const clean = normalizePilotInput(input);
  return [
    'PTL MMA PILOT STUDY SUBMISSION',
    `Submitted (UTC): ${submittedAt}`,
    '',
    `Role: ${clean.role}`,
    `Name / Organization: ${clean.nameOrg}`,
    `Preferred Contact: ${clean.contact}`,
    `Bouts / cards planned: ${clean.bouts || 'Not specified'}`,
    '',
    'FEEDBACK',
    '1) Which MMA contract field was most useful?',
    clean.q1,
    '',
    '2) Was any important bout term or clause missing?',
    clean.q2,
    '',
    '3) Did the printable PDF match what you/your commission expect?',
    `Answer: ${clean.q3}`,
    `Note: ${clean.q3Note || '—'}`,
    '',
    '4) Would you save and verify the .json + .ots proof bundle cold?',
    `Answer: ${clean.q4}`,
    `Why: ${clean.q4Why || '—'}`,
    '',
    '5) What is the single biggest friction point or improvement needed?',
    clean.q5,
    '',
    `Consent: ${PILOT_CONSENT_TEXT}`
  ].join('\n');
}

export function buildPilotMailto(summary) {
  return `mailto:${PILOT_EMAIL}?subject=${encodeURIComponent(PILOT_SUBJECT)}&body=${encodeURIComponent(summary)}`;
}
