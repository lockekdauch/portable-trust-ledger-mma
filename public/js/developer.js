/**
 * Developer Tools inquiry helpers: validation, formatted summary, mailto link
 * and feedback payload. Pure functions only (no DOM) so they also run under
 * `node --test`.
 */

export const DEVELOPER_EMAIL = 'lockekdauch@proton.me';
export const DEVELOPER_SUBJECT = 'PTL MMA Developer Inquiry';
export const DEVELOPER_ROLE = 'Developer / Partner';
export const DEVELOPER_PRESET_VERSION = 'mma-v1';

export const DEVELOPER_FOCUS_OPTIONS = [
  'Contract Work',
  'Technical Partner',
  'Audit',
  'Commercial License'
];

const singleLine = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const multiLine = (value) =>
  String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, '').trim())
    .filter((line) => line.length > 0)
    .join('\n');

export function normalizeDeveloperInput(input = {}) {
  return {
    name: singleLine(input.name),
    focus: singleLine(input.focus),
    contact: singleLine(input.contact),
    message: multiLine(input.message)
  };
}

/** Returns `{ field, message }` for the first invalid field, or null when valid. */
export function validateDeveloperInput(input = {}) {
  const clean = normalizeDeveloperInput(input);
  if (!clean.name) {
    return { field: 'dev-name', message: 'Enter your name or handle.' };
  }
  if (!DEVELOPER_FOCUS_OPTIONS.includes(clean.focus)) {
    return { field: 'dev-focus', message: 'Choose a focus area.' };
  }
  if (!clean.contact) {
    return { field: 'dev-contact', message: 'Enter your email or Telegram/Line contact.' };
  }
  if (!clean.message) {
    return { field: 'dev-message', message: 'Add a short message.' };
  }
  return null;
}

export function buildDeveloperSummary(input = {}, submittedAt = new Date().toISOString()) {
  const clean = normalizeDeveloperInput(input);
  return [
    'PTL MMA DEVELOPER INQUIRY',
    `Submitted (UTC): ${submittedAt}`,
    '',
    `Name / Handle: ${clean.name}`,
    `Focus: ${clean.focus}`,
    `Contact: ${clean.contact}`,
    '',
    'Message:',
    clean.message
  ].join('\n');
}

export function buildDeveloperMailto(summary) {
  return `mailto:${DEVELOPER_EMAIL}?subject=${encodeURIComponent(DEVELOPER_SUBJECT)}&body=${encodeURIComponent(summary)}`;
}

export function buildDeveloperFeedbackPayload(input = {}) {
  const clean = normalizeDeveloperInput(input);
  return {
    agreed: true,
    role: DEVELOPER_ROLE,
    nameOrg: clean.name,
    contact: clean.contact,
    mostUseful: `Focus: ${clean.focus}`,
    biggestFriction: clean.message,
    presetVersion: DEVELOPER_PRESET_VERSION
  };
}
