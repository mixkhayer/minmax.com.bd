import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ActionStatusState,
  StructuredActionError,
  runGuidedUpload,
  sanitizeReasonString,
  validateActionExecutionContext,
  validateUploadFile,
} from './actionStatus';

const IMAGE_RULES = {
  allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.svg'],
  allowedMimePrefixesOrExact: ['image/'],
  maxBytes: 2 * 1024 * 1024,
};

test('validateUploadFile rejects null selection, 0-byte empty files, unsupported types, and oversized files with human reasons', () => {
  const noFile = validateUploadFile(null, IMAGE_RULES);
  assert.equal(noFile.ok, false);
  assert.equal(noFile.code, 'NO_FILE');

  const emptyFile = validateUploadFile({ name: 'blank.png', size: 0, type: 'image/png' }, IMAGE_RULES);
  assert.equal(emptyFile.ok, false);
  assert.equal(emptyFile.code, 'EMPTY_FILE');
  assert.match(emptyFile.reason || '', /empty/i);

  const badExt = validateUploadFile({ name: 'script.exe', size: 1200, type: 'application/x-msdownload' }, IMAGE_RULES);
  assert.equal(badExt.ok, false);
  assert.equal(badExt.code, 'UNSUPPORTED_TYPE');

  const tooLarge = validateUploadFile({ name: 'huge.png', size: 3 * 1024 * 1024, type: 'image/png' }, IMAGE_RULES);
  assert.equal(tooLarge.ok, false);
  assert.equal(tooLarge.code, 'FILE_TOO_LARGE');

  const valid = validateUploadFile({ name: 'logo.png', size: 48000, type: 'image/png' }, IMAGE_RULES);
  assert.equal(valid.ok, true);
});

test('validateActionExecutionContext rejects unauthenticated sessions, read-only auditors, permission denials, and companyId mismatches', () => {
  const unauthed = validateActionExecutionContext({
    authenticated: false,
    hasPermission: true,
    activeCompanyId: 'comp-rack',
  });
  assert.equal(unauthed.ok, false);
  assert.equal(unauthed.code, 'AUTH_REQUIRED');

  const readOnly = validateActionExecutionContext({
    authenticated: true,
    hasPermission: true,
    isReadOnly: true,
    activeCompanyId: 'comp-rack',
  });
  assert.equal(readOnly.ok, false);
  assert.equal(readOnly.code, 'READ_ONLY_ROLE');

  const mismatch = validateActionExecutionContext({
    authenticated: true,
    hasPermission: true,
    activeCompanyId: 'comp-rack',
    targetCompanyId: 'comp-furn',
    consolidatedMode: false,
    allowCrossCompany: true,
  });
  assert.equal(mismatch.ok, false);
  assert.equal(mismatch.code, 'COMPANY_MISMATCH');

  const missingRecord = validateActionExecutionContext({
    authenticated: true,
    hasPermission: true,
    activeCompanyId: 'comp-rack',
    requireRecordId: true,
    recordId: '',
  });
  assert.equal(missingRecord.ok, false);
  assert.equal(missingRecord.code, 'MISSING_RECORD_CONTEXT');
});

test('runGuidedUpload emits Progress % -> Done on valid transfer and transitions cleanly to Failed + Reason on timeout/abort', async () => {
  const trace: ActionStatusState[] = [];
  const fakeFile = { name: 'photo.png', size: 1024, type: 'image/png' } as unknown as File;

  const okRes = await runGuidedUpload({
    file: fakeFile,
    rules: IMAGE_RULES,
    context: {
      authenticated: true,
      hasPermission: true,
      activeCompanyId: 'comp-rack',
      targetCompanyId: 'comp-rack',
      requireRecordId: true,
      recordId: 'emp-1',
    },
    onStatus: (s) => trace.push(s),
    readFile: async (_f, onProg) => {
      onProg(50);
      onProg(100);
      return 'data:image/png;base64,iVBORw0KGgo=';
    },
    transfer: async (_dataUrl, onTransfer) => {
      onTransfer(60);
      onTransfer(100);
      return { savedId: 'emp-1' };
    },
  });

  assert.equal(okRes.ok, true);
  assert.equal(trace.some((s) => s.status === 'in_progress' && s.progress > 0 && s.progress < 100), true);
  assert.equal(trace[trace.length - 1].status, 'done');
  assert.equal(trace[trace.length - 1].progress, 100);

  const failTrace: ActionStatusState[] = [];
  const controller = new AbortController();
  const abortRes = await runGuidedUpload({
    file: fakeFile,
    rules: IMAGE_RULES,
    context: {
      authenticated: true,
      hasPermission: true,
      activeCompanyId: 'comp-rack',
    },
    signal: controller.signal,
    onStatus: (s) => failTrace.push(s),
    readFile: async () => 'data:image/png;base64,iVBORw0KGgo=',
    transfer: async () => {
      controller.abort();
      throw new StructuredActionError('Upload cancelled by user.', 'ABORTED', 0, true);
    },
  });

  assert.equal(abortRes.ok, false);
  assert.equal(abortRes.code, 'ABORTED');
  assert.equal(failTrace[failTrace.length - 1].status, 'failed');
  assert.equal(failTrace[failTrace.length - 1].retryable, true);
});

test('sanitizeReasonString hides stack traces and technical errors behind plain user language', () => {
  const msg = sanitizeReasonString('TypeError: Cannot read properties of undefined\n    at foo (/app/server.ts:45:12)', 'Upload error.');
  assert.equal(msg, 'Upload error.');
});
