export type ActionStatusKind = 'idle' | 'in_progress' | 'done' | 'failed';

export interface ActionStatusState<T = unknown> {
  status: ActionStatusKind;
  progress: number;
  step: string;
  reason?: string;
  code?: string;
  retryable?: boolean;
  updatedAt: string;
  data?: T;
}

export interface UploadValidationRules {
  allowedExtensions: string[];
  allowedMimePrefixesOrExact: string[];
  maxBytes: number;
  minBytes?: number;
  label?: string;
}

export interface FileLikeInput {
  name: string;
  size: number;
  type: string;
}

export interface FileValidationResult {
  ok: boolean;
  reason?: string;
  code?: string;
}

export interface ActionExecutionContext {
  authenticated: boolean;
  hasPermission: boolean;
  permissionReason?: string;
  activeCompanyId?: string | null;
  targetCompanyId?: string | null;
  consolidatedMode?: boolean;
  allowCrossCompany?: boolean;
  requireRecordId?: boolean;
  recordId?: string | null;
  isReadOnly?: boolean;
}

export function createIdleStatus<T = unknown>(): ActionStatusState<T> {
  return {
    status: 'idle',
    progress: 0,
    step: '',
    updatedAt: new Date().toISOString(),
  };
}

export function createProgressStatus<T = unknown>(
  progress: number,
  step: string
): ActionStatusState<T> {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  return {
    status: 'in_progress',
    progress: clamped,
    step,
    updatedAt: new Date().toISOString(),
  };
}

export function createDoneStatus<T = unknown>(
  step: string,
  data?: T
): ActionStatusState<T> {
  return {
    status: 'done',
    progress: 100,
    step,
    updatedAt: new Date().toISOString(),
    data,
  };
}

export function createFailedStatus<T = unknown>(
  reason: string,
  code = 'ACTION_FAILED',
  retryable = true
): ActionStatusState<T> {
  return {
    status: 'failed',
    progress: 0,
    step: 'Failed',
    reason: sanitizeReasonString(reason),
    code,
    retryable,
    updatedAt: new Date().toISOString(),
  };
}

export function sanitizeReasonString(raw: string, fallback = 'Operation could not be completed. Please try again.'): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return fallback;
  // Strip any accidental stack trace lines or file paths
  const firstLine = trimmed.split('\n')[0].trim();
  if (/at\s+\S+\s+\(.+\)|SyntaxError:|TypeError:|ReferenceError:/i.test(firstLine)) {
    return fallback;
  }
  return firstLine.slice(0, 260);
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateUploadFile(
  file: FileLikeInput | null | undefined,
  rules: UploadValidationRules
): FileValidationResult {
  if (!file) {
    return {
      ok: false,
      code: 'NO_FILE',
      reason: 'No file was selected. Choose a valid file to upload.',
    };
  }
  const minBytes = rules.minBytes ?? 1;
  if (!Number.isFinite(file.size) || file.size < minBytes) {
    return {
      ok: false,
      code: 'EMPTY_FILE',
      reason: `"${file.name || 'Selected file'}" is empty (0 bytes) and cannot be uploaded.`,
    };
  }
  if (file.size > rules.maxBytes) {
    return {
      ok: false,
      code: 'FILE_TOO_LARGE',
      reason: `"${file.name}" (${formatBytesCompact(file.size)}) exceeds the ${formatBytesCompact(rules.maxBytes)} upload limit.`,
    };
  }

  const lowerName = String(file.name || '').toLowerCase();
  const ext = lowerName.includes('.') ? '.' + lowerName.split('.').pop() : '';
  const extAllowed =
    rules.allowedExtensions.length === 0 ||
    rules.allowedExtensions.some((allowed) => allowed.toLowerCase() === ext);

  const mime = String(file.type || '').toLowerCase();
  const mimeAllowed =
    !mime ||
    mime === 'application/octet-stream' ||
    rules.allowedMimePrefixesOrExact.length === 0 ||
    rules.allowedMimePrefixesOrExact.some((allowed) =>
      allowed.endsWith('/') ? mime.startsWith(allowed.toLowerCase()) : mime === allowed.toLowerCase()
    );

  if (!extAllowed || !mimeAllowed) {
    const allowedText = rules.allowedExtensions.join(', ').toUpperCase() || 'permitted';
    return {
      ok: false,
      code: 'UNSUPPORTED_TYPE',
      reason: `"${file.name}" is not a supported file type. Allowed formats: ${allowedText}.`,
    };
  }

  return { ok: true };
}

export function validateActionExecutionContext(ctx: ActionExecutionContext): FileValidationResult {
  if (!ctx.authenticated) {
    return {
      ok: false,
      code: 'AUTH_REQUIRED',
      reason: 'Your ERP session is not active or has expired. Please sign in and retry.',
    };
  }
  if (ctx.isReadOnly) {
    return {
      ok: false,
      code: 'READ_ONLY_ROLE',
      reason: 'Read-only auditor role cannot create, edit, or upload records.',
    };
  }
  if (!ctx.hasPermission) {
    return {
      ok: false,
      code: 'FORBIDDEN',
      reason: ctx.permissionReason || 'Your current role does not have permission for this action.',
    };
  }

  const activeCompany = String(ctx.activeCompanyId || '').trim();
  const targetCompany = String(ctx.targetCompanyId || '').trim();

  if (!activeCompany) {
    return {
      ok: false,
      code: 'MISSING_COMPANY_CONTEXT',
      reason: 'No active company entity selected. Select a MinMax Family company before continuing.',
    };
  }

  if (
    targetCompany &&
    targetCompany !== activeCompany &&
    !(ctx.allowCrossCompany && ctx.consolidatedMode)
  ) {
    return {
      ok: false,
      code: 'COMPANY_MISMATCH',
      reason: `Company context mismatch: active entity is "${activeCompany}", but target record belongs to "${targetCompany}". Switch to that company first.`,
    };
  }

  if (ctx.requireRecordId && !String(ctx.recordId || '').trim()) {
    return {
      ok: false,
      code: 'MISSING_RECORD_CONTEXT',
      reason: 'No target record is selected. Select or save a target record before attaching files.',
    };
  }

  return { ok: true };
}

export function mapErrorToActionReason(
  err: unknown,
  fallback = 'Action failed due to an unexpected error.'
): { reason: string; code: string; retryable: boolean } {
  if (err && typeof err === 'object') {
    const maybe = err as { name?: string; code?: string; status?: number; message?: string };
    if (maybe.name === 'AbortError' || maybe.code === 'ABORTED') {
      return {
        code: 'ABORTED',
        reason: 'Operation was cancelled by user before completion.',
        retryable: true,
      };
    }
    if (maybe.name === 'TimeoutError' || maybe.code === 'TIMEOUT') {
      return {
        code: 'TIMEOUT',
        reason: 'Request timed out waiting for server response. Check connection and retry.',
        retryable: true,
      };
    }
    if (maybe.code === 'NETWORK_ERROR') {
      return {
        code: 'NETWORK_ERROR',
        reason: 'Network connection interrupted during upload. Verify connectivity and retry.',
        retryable: true,
      };
    }
    if (maybe.status === 401 || maybe.code === 'AUTH_REQUIRED') {
      return {
        code: 'AUTH_REQUIRED',
        reason: sanitizeReasonString(maybe.message || '', 'Authentication expired. Please sign in again.'),
        retryable: false,
      };
    }
    if (maybe.status === 403 || maybe.code === 'FORBIDDEN' || maybe.code === 'COMPANY_MISMATCH') {
      return {
        code: maybe.code || 'FORBIDDEN',
        reason: sanitizeReasonString(maybe.message || '', 'Permission or company scope denied.'),
        retryable: false,
      };
    }
    if (maybe.status === 413 || maybe.code === 'FILE_TOO_LARGE') {
      return {
        code: 'FILE_TOO_LARGE',
        reason: sanitizeReasonString(maybe.message || '', 'Uploaded file exceeds server size limit.'),
        retryable: false,
      };
    }
    if (maybe.message) {
      return {
        code: maybe.code || 'REQUEST_FAILED',
        reason: sanitizeReasonString(maybe.message, fallback),
        retryable: (maybe.status ?? 500) >= 500 || !maybe.status,
      };
    }
  }
  return {
    code: 'REQUEST_FAILED',
    reason: sanitizeReasonString(typeof err === 'string' ? err : '', fallback),
    retryable: true,
  };
}

export class StructuredActionError extends Error {
  code: string;
  status?: number;
  retryable: boolean;

  constructor(message: string, code = 'REQUEST_FAILED', status?: number, retryable = true) {
    super(message);
    this.name = 'StructuredActionError';
    this.code = code;
    this.status = status;
    this.retryable = retryable;
  }
}

export async function readFileAsDataUrlWithProgress(
  file: File,
  onReadProgress: (pct: number) => void,
  signal?: AbortSignal
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new StructuredActionError('Upload cancelled by user.', 'ABORTED', undefined, true));
      return;
    }
    const reader = new FileReader();
    const onAbort = () => {
      try {
        reader.abort();
      } catch {
        // ignore
      }
      reject(new StructuredActionError('File reading was cancelled.', 'ABORTED', undefined, true));
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    reader.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        onReadProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };
    reader.onload = () => {
      signal?.removeEventListener('abort', onAbort);
      const res = String(reader.result || '');
      if (!res || !res.startsWith('data:')) {
        reject(new StructuredActionError(`Could not parse "${file.name}" data.`, 'READ_FAILED', 400, true));
        return;
      }
      onReadProgress(100);
      resolve(res);
    };
    reader.onerror = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(new StructuredActionError(`Failed to read "${file.name}" from disk.`, 'READ_FAILED', 400, true));
    };
    reader.readAsDataURL(file);
  });
}

export interface XhrUploadOptions {
  url: string;
  body: unknown;
  token?: string | null;
  activeCompanyId?: string | null;
  timeoutMs?: number;
  signal?: AbortSignal;
  onUploadProgress?: (pct: number) => void;
}

export async function xhrPostJsonWithProgress<T>({
  url,
  body,
  token,
  activeCompanyId,
  timeoutMs = 25000,
  signal,
  onUploadProgress,
}: XhrUploadOptions): Promise<T> {
  if (signal?.aborted) {
    throw new StructuredActionError('Upload cancelled by user.', 'ABORTED', undefined, true);
  }
  if (typeof XMLHttpRequest === 'undefined') {
    throw new StructuredActionError('Upload transport unavailable in this environment.', 'TRANSPORT_UNAVAILABLE', 500, false);
  }

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;

    const cleanup = () => {
      signal?.removeEventListener('abort', handleAbort);
    };

    const fail = (err: StructuredActionError) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const handleAbort = () => {
      try {
        xhr.abort();
      } catch {
        // ignore
      }
      fail(new StructuredActionError('Upload cancelled by user.', 'ABORTED', undefined, true));
    };

    signal?.addEventListener('abort', handleAbort, { once: true });

    xhr.open('POST', url, true);
    xhr.timeout = timeoutMs;
    xhr.setRequestHeader('Content-Type', 'application/json');
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    if (activeCompanyId) xhr.setRequestHeader('X-Company-Id', activeCompanyId);

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0 && onUploadProgress) {
        onUploadProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };

    xhr.onload = () => {
      if (settled) return;
      settled = true;
      cleanup();
      const raw = xhr.responseText || '';
      let parsed: Record<string, unknown> | null = null;
      if (raw) {
        try {
          parsed = JSON.parse(raw) as Record<string, unknown>;
        } catch {
          parsed = null;
        }
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        const msg =
          parsed && typeof parsed.error === 'string' && parsed.error
            ? parsed.error
            : `Server rejected upload (${xhr.status}).`;
        const code =
          parsed && typeof parsed.code === 'string' && parsed.code
            ? parsed.code
            : xhr.status === 401
            ? 'AUTH_REQUIRED'
            : xhr.status === 403
            ? 'FORBIDDEN'
            : xhr.status === 413
            ? 'FILE_TOO_LARGE'
            : 'SERVER_ERROR';
        reject(new StructuredActionError(msg, code, xhr.status, xhr.status >= 500));
        return;
      }
      if (!parsed || typeof parsed !== 'object') {
        reject(new StructuredActionError('Unexpected non-JSON server response.', 'INVALID_RESPONSE', xhr.status, true));
        return;
      }
      onUploadProgress?.(100);
      resolve(parsed as T);
    };

    xhr.onerror = () => {
      fail(
        new StructuredActionError(
          'Network error interrupted the upload. Check your connection and retry.',
          'NETWORK_ERROR',
          0,
          true
        )
      );
    };

    xhr.ontimeout = () => {
      fail(
        new StructuredActionError(
          `Upload timed out after ${Math.round(timeoutMs / 1000)}s. Please retry.`,
          'TIMEOUT',
          408,
          true
        )
      );
    };

    xhr.onabort = () => {
      fail(new StructuredActionError('Upload cancelled before completion.', 'ABORTED', 0, true));
    };

    try {
      xhr.send(JSON.stringify(body));
    } catch {
      fail(new StructuredActionError('Failed to serialize upload payload.', 'SERIALIZE_ERROR', 400, false));
    }
  });
}

export async function runGuidedUpload<T>({
  file,
  rules,
  context,
  signal,
  onStatus,
  transfer,
  readFile = readFileAsDataUrlWithProgress,
}: {
  file: File | null | undefined;
  rules: UploadValidationRules;
  context: ActionExecutionContext;
  signal?: AbortSignal;
  onStatus: (next: ActionStatusState<T>) => void;
  transfer: (dataUrl: string, reportTransferPct: (pct: number) => void) => Promise<T>;
  readFile?: (file: File, onReadProgress: (pct: number) => void, signal?: AbortSignal) => Promise<string>;
}): Promise<{ ok: boolean; data?: T; reason?: string; code?: string }> {
  const ctxCheck = validateActionExecutionContext(context);
  if (!ctxCheck.ok) {
    const failed = createFailedStatus<T>(ctxCheck.reason!, ctxCheck.code, false);
    onStatus(failed);
    return { ok: false, reason: failed.reason, code: failed.code };
  }

  const fileCheck = validateUploadFile(file, rules);
  if (!fileCheck.ok || !file) {
    const failed = createFailedStatus<T>(fileCheck.reason!, fileCheck.code, false);
    onStatus(failed);
    return { ok: false, reason: failed.reason, code: failed.code };
  }

  onStatus(createProgressStatus<T>(8, `Validating ${file.name}...`));

  try {
    const dataUrl = await readFile(
      file,
      (pct) => {
        const mapped = 10 + Math.round(pct * 0.25); // 10% -> 35%
        onStatus(createProgressStatus<T>(mapped, `Reading ${file.name} (${pct}%)...`));
      },
      signal
    );

    onStatus(createProgressStatus<T>(38, 'Uploading to company workspace...'));

    const result = await transfer(dataUrl, (netPct) => {
      const mapped = 40 + Math.round(netPct * 0.52); // 40% -> 92%
      onStatus(createProgressStatus<T>(mapped, `Transferring (${netPct}%)...`));
    });

    onStatus(createProgressStatus<T>(96, 'Finalizing record & audit trail...'));
    const done = createDoneStatus<T>(`${file.name} uploaded and verified.`, result);
    onStatus(done);
    return { ok: true, data: result };
  } catch (err) {
    const mapped = mapErrorToActionReason(err, `Upload failed for "${file.name}".`);
    const failed = createFailedStatus<T>(mapped.reason, mapped.code, mapped.retryable);
    onStatus(failed);
    return { ok: false, reason: failed.reason, code: failed.code };
  }
}
