import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BOUTS_EXPORT_FORMAT,
  BOUTS_EXPORT_VERSION,
  BOUTS_STORAGE_KEY,
  BOUT_STATUSES,
  createBoutRecord,
  deleteBout,
  exportDashboardJson,
  isValidBoutStatus,
  mergeBouts,
  normalizeBoutStatus,
  parseDashboardImport,
  parseStoredBouts,
  sanitizeBoutRecord,
  summarizeBouts,
  updateBoutStatus,
  upsertBout
} from '../public/js/bouts.js';

const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);
const DIGEST_C = 'c'.repeat(64);

function sampleBundle(digest = DIGEST_A, timestamp = '2026-12-20T12:00:00.000Z') {
  return {
    format: 'ptl-simple-contract-v1',
    type: 'simple-contract',
    timestamp,
    digest_sha256: digest
  };
}

function sampleRecord(overrides = {}) {
  return createBoutRecord({
    bundle: sampleBundle(),
    eventName: 'Iron Fist 12 — Main Event',
    date: '2026-12-20',
    weightClass: '155 lb Lightweight',
    isMma: true,
    status: 'ANCHORED',
    now: '2026-12-20T12:05:00.000Z',
    ...overrides
  });
}

test('bouts storage key and status list match the dashboard contract', () => {
  assert.equal(BOUTS_STORAGE_KEY, 'ptl_mma_bouts_v1');
  assert.deepEqual(BOUT_STATUSES, ['DRAFTED', 'ANCHORED', 'WEIGH-IN', 'SETTLED', 'CANCELLED']);
  for (const status of BOUT_STATUSES) assert.equal(isValidBoutStatus(status.toLowerCase()), true);
  assert.equal(isValidBoutStatus('ARCHIVED'), false);
  assert.equal(normalizeBoutStatus('settled'), 'SETTLED');
  assert.equal(normalizeBoutStatus('nope', 'DRAFTED'), 'DRAFTED');
  assert.equal(normalizeBoutStatus('nope', ''), '');
});

test('createBoutRecord validates the digest and keeps expected metadata', () => {
  const record = sampleRecord({
    privateReceipt: { format: 'ptl-private-receipt-v1', public_bundle: sampleBundle() },
    proof: { kind: 'mock', receipt: { format: 'ptl-mock-ots-v1', digest_sha256: DIGEST_A } }
  });
  assert.equal(record.id, DIGEST_A);
  assert.equal(record.digest_sha256, DIGEST_A);
  assert.equal(record.eventName, 'Iron Fist 12 — Main Event');
  assert.equal(record.date, '2026-12-20');
  assert.equal(record.weightClass, '155 lb Lightweight');
  assert.equal(record.status, 'ANCHORED');
  assert.equal(record.isMma, true);
  assert.equal(record.createdAt, '2026-12-20T12:05:00.000Z');
  assert.equal(record.proof.kind, 'mock');
  assert.equal(record.privateReceipt.format, 'ptl-private-receipt-v1');

  assert.throws(() => createBoutRecord({ bundle: sampleBundle('not-a-digest') }), /valid SHA-256 digest/);
  assert.throws(() => createBoutRecord({}), /bundle is required/);
});

test('createBoutRecord falls back to bundle timestamp and Untitled Bout defaults', () => {
  const record = createBoutRecord({ bundle: sampleBundle(DIGEST_B), now: '2026-12-20T12:05:00.000Z' });
  assert.equal(record.eventName, 'Untitled Bout');
  assert.equal(record.date, '2026-12-20T12:00:00.000Z');
  assert.equal(record.weightClass, '—');
  assert.equal(record.status, 'ANCHORED');
});

test('sanitizeBoutRecord drops unusable records and unsafe proof shapes', () => {
  assert.equal(sanitizeBoutRecord(null), null);
  assert.equal(sanitizeBoutRecord([]), null);
  assert.equal(sanitizeBoutRecord({ publicBundle: {} }), null);
  assert.equal(sanitizeBoutRecord({ publicBundle: { digest_sha256: 'xyz' } }), null);

  const clean = sanitizeBoutRecord({
    eventName: '  Bout   Name ',
    status: 'weigh-in',
    publicBundle: sampleBundle(DIGEST_C),
    proof: { kind: 'real', base64: '', secret: 'ignored' }
  });
  assert.equal(clean.eventName, 'Bout Name');
  assert.equal(clean.status, 'WEIGH-IN');
  assert.equal(clean.proof, null);
  assert.equal(clean.privateReceipt, null);
});

test('parseStoredBouts safely reads local storage payloads', () => {
  assert.deepEqual(parseStoredBouts(''), []);
  assert.deepEqual(parseStoredBouts('not json'), []);
  assert.deepEqual(parseStoredBouts('{"bouts":[]}'), []);

  const stored = JSON.stringify([
    sampleRecord({ now: '2026-12-20T12:05:00.000Z' }),
    { bad: true },
    sampleRecord({ bundle: sampleBundle(DIGEST_B), eventName: 'Co-main', status: 'SETTLED' })
  ]);
  const parsed = parseStoredBouts(stored);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].eventName, 'Iron Fist 12 — Main Event');
  assert.equal(parsed[1].status, 'SETTLED');
});

test('upsertBout prepends new bouts and preserves workflow status on re-save', () => {
  const first = sampleRecord();
  let result = upsertBout([], first);
  assert.equal(result.created, true);
  assert.equal(result.bouts.length, 1);

  result = upsertBout(result.bouts, sampleRecord({ eventName: 'Updated name', status: 'DRAFTED' }));
  assert.equal(result.created, false);
  assert.equal(result.bouts.length, 1);
  assert.equal(result.bouts[0].eventName, 'Updated name');
  assert.equal(result.bouts[0].status, 'ANCHORED');
  assert.equal(result.bouts[0].createdAt, first.createdAt);

  const second = sampleRecord({ bundle: sampleBundle(DIGEST_B), now: '2026-12-21T12:05:00.000Z' });
  result = upsertBout(result.bouts, second);
  assert.equal(result.created, true);
  assert.equal(result.bouts.length, 2);
  assert.equal(result.bouts[0].id, DIGEST_B);
});

test('updateBoutStatus and deleteBout only touch the matching record', () => {
  const list = [
    sampleRecord({ now: '2026-12-20T12:05:00.000Z' }),
    sampleRecord({ bundle: sampleBundle(DIGEST_B), now: '2026-12-21T12:05:00.000Z' })
  ];
  const updated = updateBoutStatus(list, DIGEST_A, 'settled');
  assert.equal(updated[0].status, 'SETTLED');
  assert.equal(updated[1].status, 'ANCHORED');
  assert.throws(() => updateBoutStatus(list, DIGEST_A, 'BOGUS'), /Unknown bout status/);

  const removed = deleteBout(list, DIGEST_B);
  assert.equal(removed.length, 1);
  assert.equal(removed[0].id, DIGEST_A);
});

test('summarizeBouts counts total, anchored and settled bouts', () => {
  const list = [
    sampleRecord({ status: 'ANCHORED' }),
    sampleRecord({ bundle: sampleBundle(DIGEST_B), status: 'SETTLED' }),
    sampleRecord({ bundle: sampleBundle(DIGEST_C), status: 'WEIGH-IN' })
  ];
  assert.deepEqual(summarizeBouts(list), { total: 3, anchored: 1, settled: 1 });
  assert.deepEqual(summarizeBouts(null), { total: 0, anchored: 0, settled: 0 });
});

test('exportDashboardJson wraps records with format and version metadata', () => {
  const exportedAt = '2026-12-23T09:00:00.000Z';
  const parsed = JSON.parse(exportDashboardJson([sampleRecord()], exportedAt));
  assert.equal(parsed.format, BOUTS_EXPORT_FORMAT);
  assert.equal(parsed.version, BOUTS_EXPORT_VERSION);
  assert.equal(parsed.exported_at, exportedAt);
  assert.equal(parsed.bouts.length, 1);
  assert.equal(parsed.bouts[0].id, DIGEST_A);
});

test('parseDashboardImport accepts exports and raw arrays and rejects bad files', () => {
  const exported = exportDashboardJson([sampleRecord()]);
  assert.equal(parseDashboardImport(exported).length, 1);
  assert.equal(parseDashboardImport(JSON.stringify([sampleRecord({ bundle: sampleBundle(DIGEST_B) })])).length, 1);
  assert.deepEqual(parseDashboardImport(JSON.stringify([])), []);

  assert.throws(() => parseDashboardImport('not json'), /not valid JSON/);
  assert.throws(() => parseDashboardImport('{}'), /Not a PTL My Bouts dashboard export/);
  assert.throws(
    () => parseDashboardImport(JSON.stringify({ format: BOUTS_EXPORT_FORMAT, bouts: [{ bad: true }] })),
    /No valid bout records/
  );
});

test('mergeBouts adds new imports and restores imported status on existing records', () => {
  const existing = [sampleRecord({ now: '2026-12-20T12:05:00.000Z' })];
  const incoming = [
    sampleRecord({
      eventName: 'Restored event name',
      status: 'SETTLED',
      now: '2026-12-22T12:05:00.000Z'
    }),
    sampleRecord({ bundle: sampleBundle(DIGEST_B), eventName: 'Newly imported bout', status: 'WEIGH-IN' })
  ];
  const merged = mergeBouts(existing, incoming);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, DIGEST_A);
  assert.equal(merged[0].eventName, 'Restored event name');
  assert.equal(merged[0].status, 'SETTLED');
  assert.equal(merged[0].createdAt, '2026-12-20T12:05:00.000Z');
  assert.equal(merged[1].id, DIGEST_B);
  assert.equal(merged[1].status, 'WEIGH-IN');
});
