import {
  ChatMessageLite,
  ChatSpaceSummary,
  computeUtcDayBoundsForLocalDate,
  detectChatAppNotConfiguredError,
  detectInsufficientScopeError,
  encodeRfc2822Email,
  ErpDocumentPlan,
  extractGmailMessageDetail,
  extractGoogleDocsPlainText,
  ParsedGmailMessageDetail,
  ParsedGmailMessageSummary,
  parseGmailMessageSummary,
  sanitizeSheetRangeInput,
  summarizeChatMessages,
  transformSheetRowsToObjects,
  WorkspaceLinkType,
} from './workspaceValidation';

export interface WorkspaceApiError extends Error {
  isChatNotConfigured?: boolean;
  isInsufficientScope?: boolean;
  httpStatus?: number;
}

export interface CreatedDocResult {
  documentId: string;
  title: string;
  webViewUrl: string;
}

export interface CreatedPresentationResult {
  presentationId: string;
  title: string;
  webViewUrl: string;
}

export interface CreatedFormResult {
  formId: string;
  title: string;
  responderUri: string;
  editUrl: string;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheets: Array<{ sheetId: number; title: string }>;
}

export interface CalendarEventItem {
  id: string;
  summary: string;
  location?: string;
  start: string;
  end: string;
  htmlLink?: string;
  hangoutLink?: string;
}

export interface TaskListItem {
  id: string;
  title: string;
}

export interface GoogleTaskItem {
  id: string;
  title: string;
  notes?: string;
  status: 'needsAction' | 'completed';
  due?: string;
}

export interface GoogleContactItem {
  resourceName: string;
  displayName: string;
  email: string;
  phone: string;
  organization: string;
}

export interface GoogleMeetSpaceItem {
  name: string;
  meetingUri: string;
  meetingCode: string;
}

export interface ClassroomCourseItem {
  id: string;
  name: string;
  section?: string;
  courseState?: string;
  alternateLink?: string;
}

export interface ClassroomCourseDetails {
  courseWork: Array<{ id: string; title: string; state?: string; alternateLink?: string }>;
  studentCount: number;
}

export interface ChatSpaceItem {
  name: string;
  displayName: string;
  spaceType?: string;
}

export interface PickedDriveFile {
  id: string;
  name: string;
  mimeType: string;
  url: string;
  workspaceType: WorkspaceLinkType;
  isFolder: boolean;
}

let pickerScriptPromise: Promise<void> | null = null;

function inferWorkspaceTypeFromMime(mimeType: string): WorkspaceLinkType {
  if (mimeType === 'application/vnd.google-apps.document') return 'doc';
  if (mimeType === 'application/vnd.google-apps.presentation') return 'slide';
  if (mimeType === 'application/vnd.google-apps.form') return 'form';
  if (mimeType === 'application/vnd.google-apps.spreadsheet') return 'sheet';
  return 'drive_file';
}

export function loadGooglePickerLibrary(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('Browser required.'));
  const w = window as unknown as {
    gapi?: { load: (name: string, opts: { callback: () => void; onerror?: () => void }) => void };
    google?: { picker?: unknown };
  };
  if (w.google?.picker) return Promise.resolve();
  if (pickerScriptPromise) return pickerScriptPromise;

  pickerScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector('script[src="https://apis.google.com/js/api.js"]');
    const loadPickerModule = () => {
      if (!w.gapi) {
        reject(new Error('Google API loader failed to initialize.'));
        return;
      }
      w.gapi.load('picker', {
        callback: () => resolve(),
        onerror: () => reject(new Error('Failed to load Google Picker library.')),
      });
    };

    if (existing) {
      if (w.gapi) loadPickerModule();
      else existing.addEventListener('load', loadPickerModule, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.async = true;
    script.onload = loadPickerModule;
    script.onerror = () => reject(new Error('Could not load https://apis.google.com/js/api.js'));
    document.head.appendChild(script);
  });

  return pickerScriptPromise;
}

export async function openGoogleDrivePicker(
  accessToken: string,
  mode: 'all' | 'folders' = 'all'
): Promise<PickedDriveFile | null> {
  await loadGooglePickerLibrary();

  const w = window as unknown as {
    google: {
      picker: {
        PickerBuilder: new () => {
          addView: (view: unknown) => any;
          setOAuthToken: (token: string) => any;
          setCallback: (cb: (data: any) => void) => any;
          setOrigin: (origin: string) => any;
          build: () => { setVisible: (visible: boolean) => void };
        };
        DocsView: new (viewId?: unknown) => {
          setIncludeFolders: (include: boolean) => any;
          setSelectFolderEnabled: (enable: boolean) => any;
          setMimeTypes: (mimes: string) => any;
        };
        ViewId: { DOCS: unknown; FOLDERS: unknown };
        Action: { PICKED: string; CANCEL: string };
      };
    };
  };

  const pickerOrigin =
    window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0
      ? window.location.ancestorOrigins[window.location.ancestorOrigins.length - 1]
      : window.location.origin;

  const docsView =
    mode === 'folders'
      ? new w.google.picker.DocsView(w.google.picker.ViewId.FOLDERS)
          .setIncludeFolders(true)
          .setSelectFolderEnabled(true)
      : new w.google.picker.DocsView(w.google.picker.ViewId.DOCS).setIncludeFolders(true);

  return new Promise<PickedDriveFile | null>((resolve) => {
    const picker = new w.google.picker.PickerBuilder()
      .addView(docsView)
      .setOAuthToken(accessToken)
      .setOrigin(pickerOrigin)
      .setCallback(
        (data: {
          action: string;
          docs?: Array<{ id: string; name: string; mimeType: string; url?: string }>;
        }) => {
          if (data.action === w.google.picker.Action.PICKED && data.docs?.[0]) {
            const picked = data.docs[0];
            const isFolder = picked.mimeType === 'application/vnd.google-apps.folder';
            const fallbackUrl = isFolder
              ? `https://drive.google.com/drive/folders/${encodeURIComponent(picked.id)}`
              : `https://drive.google.com/file/d/${encodeURIComponent(picked.id)}/view`;
            const url = picked.url || fallbackUrl;
            resolve({
              id: picked.id,
              name: picked.name,
              mimeType: picked.mimeType,
              url,
              workspaceType: inferWorkspaceTypeFromMime(picked.mimeType),
              isFolder,
            });
          } else if (data.action === w.google.picker.Action.CANCEL) {
            resolve(null);
          }
        }
      )
      .build();

    picker.setVisible(true);
  });
}

async function workspaceFetch<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const text = await res.text();
  if (!res.ok) {
    if (detectChatAppNotConfiguredError(res.status, text)) {
      const err = new Error(
        'Google Chat app not configured for this Cloud project. Configure Chat API app metadata in Google Cloud Console.'
      ) as WorkspaceApiError;
      err.isChatNotConfigured = true;
      err.httpStatus = res.status;
      throw err;
    }

    let parsedMsg = text;
    try {
      const json = JSON.parse(text) as { error?: { message?: string } };
      parsedMsg = json.error?.message || text;
    } catch {
      // keep raw text
    }

    const err = new Error(`Workspace API (${res.status}): ${parsedMsg}`) as WorkspaceApiError;
    err.httpStatus = res.status;
    if (detectInsufficientScopeError(res.status, text)) {
      err.isInsufficientScope = true;
    }
    throw err;
  }
  return (text ? JSON.parse(text) : {}) as T;
}

// ---------- GOOGLE DRIVE ----------

export async function listDriveFilesAndFolders(
  accessToken: string,
  searchQuery = ''
): Promise<DriveFileItem[]> {
  const safeQ = searchQuery.trim().replace(/['\\]/g, '');
  const qParts = ['trashed = false'];
  if (safeQ) {
    qParts.push(`name contains '${safeQ}'`);
  }
  const params = new URLSearchParams({
    pageSize: '20',
    orderBy: 'modifiedTime desc',
    q: qParts.join(' and '),
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink)',
  });
  const res = await workspaceFetch<{ files?: DriveFileItem[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    accessToken
  );
  return res.files ?? [];
}

export async function createDriveFolder(
  accessToken: string,
  folderName: string,
  parentFolderId?: string
): Promise<DriveFileItem> {
  const body: Record<string, unknown> = {
    name: folderName.trim(),
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentFolderId?.trim()) {
    body.parents = [parentFolderId.trim()];
  }
  return workspaceFetch<DriveFileItem>(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,mimeType,modifiedTime,webViewLink',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
}

export async function uploadDriveFile(
  accessToken: string,
  input: { name: string; content: string | Blob; mimeType: string; parentFolderId?: string }
): Promise<DriveFileItem> {
  const boundary = `minmax_boundary_${Date.now().toString(36)}`;
  const metadata: Record<string, unknown> = {
    name: input.name.trim(),
    mimeType: input.mimeType || 'text/plain',
  };
  if (input.parentFolderId?.trim()) {
    metadata.parents = [input.parentFolderId.trim()];
  }

  const headPart =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${input.mimeType || 'text/plain'}\r\n\r\n`;
  const tailPart = `\r\n--${boundary}--`;

  const bodyBlob = new Blob([headPart, input.content, tailPart]);
  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: bodyBlob,
    }
  );
  const text = await res.text();
  if (!res.ok) {
    const err = new Error(`Drive Upload (${res.status}): ${text}`) as WorkspaceApiError;
    err.httpStatus = res.status;
    err.isInsufficientScope = detectInsufficientScopeError(res.status, text);
    throw err;
  }
  return JSON.parse(text) as DriveFileItem;
}

// ---------- GOOGLE DOCS ----------

export async function createGoogleDocSpec(
  accessToken: string,
  title: string,
  bodyText: string
): Promise<CreatedDocResult> {
  const created = await workspaceFetch<{ documentId: string; title: string }>(
    'https://docs.googleapis.com/v1/documents',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ title }),
    }
  );

  if (bodyText.trim()) {
    await workspaceFetch(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(created.documentId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [
            {
              insertText: {
                location: { index: 1 },
                text: bodyText,
              },
            },
          ],
        }),
      }
    );
  }

  return {
    documentId: created.documentId,
    title: created.title,
    webViewUrl: `https://docs.google.com/document/d/${encodeURIComponent(created.documentId)}/edit`,
  };
}

export async function readGoogleDoc(
  accessToken: string,
  documentId: string
): Promise<{ title: string; text: string }> {
  const safeId = encodeURIComponent(documentId.trim());
  const data = await workspaceFetch<{ title?: string; body?: unknown }>(
    `https://docs.googleapis.com/v1/documents/${safeId}`,
    accessToken
  );
  return {
    title: data.title || documentId,
    text: extractGoogleDocsPlainText(data),
  };
}

export async function appendGoogleDocText(
  accessToken: string,
  documentId: string,
  appendText: string
): Promise<{ title: string; text: string }> {
  const safeId = encodeURIComponent(documentId.trim());
  const docMeta = await workspaceFetch<{
    title?: string;
    body?: { content?: Array<{ endIndex?: number }> };
  }>(`https://docs.googleapis.com/v1/documents/${safeId}`, accessToken);
  const contentArr = docMeta.body?.content ?? [];
  const lastEnd = contentArr[contentArr.length - 1]?.endIndex ?? 2;
  const insertAt = Math.max(1, lastEnd - 1);

  await workspaceFetch(
    `https://docs.googleapis.com/v1/documents/${safeId}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            insertText: {
              location: { index: insertAt },
              text: `\n${appendText.trim()}`,
            },
          },
        ],
      }),
    }
  );

  return readGoogleDoc(accessToken, documentId);
}

export interface GeneratedDocPdfResult {
  documentId: string;
  title: string;
  webViewUrl: string;
  pdfFilename: string;
  pdfBlob: Blob | null;
  pdfExportError?: string;
}

export async function exportGoogleDocAsPdf(
  accessToken: string,
  documentId: string
): Promise<Blob> {
  const safeId = encodeURIComponent(documentId.trim());
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${safeId}/export?mimeType=application%2Fpdf`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  if (!res.ok) {
    const text = await res.text();
    const err = new Error(`Drive PDF Export (${res.status}): ${text}`) as WorkspaceApiError;
    err.httpStatus = res.status;
    err.isInsufficientScope = detectInsufficientScopeError(res.status, text);
    throw err;
  }
  return res.blob();
}

export async function generateErpGoogleDocAndPdf(
  accessToken: string,
  plan: ErpDocumentPlan
): Promise<GeneratedDocPdfResult> {
  const created = await workspaceFetch<{ documentId: string; title: string }>(
    'https://docs.googleapis.com/v1/documents',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ title: plan.title }),
    }
  );

  if (plan.docsBatchRequests.length > 0) {
    await workspaceFetch(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(created.documentId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: plan.docsBatchRequests,
        }),
      }
    );
  }

  let pdfBlob: Blob | null = null;
  let pdfExportError: string | undefined;
  try {
    pdfBlob = await exportGoogleDocAsPdf(accessToken, created.documentId);
  } catch (err) {
    pdfExportError = (err as Error).message;
  }

  return {
    documentId: created.documentId,
    title: created.title,
    webViewUrl: `https://docs.google.com/document/d/${encodeURIComponent(created.documentId)}/edit`,
    pdfFilename: plan.pdfFilename,
    pdfBlob,
    pdfExportError,
  };
}

// ---------- GOOGLE SLIDES ----------

export async function createGoogleSlidesProposal(
  accessToken: string,
  title: string,
  subtitleText: string
): Promise<CreatedPresentationResult> {
  const created = await workspaceFetch<{
    presentationId: string;
    title: string;
    slides?: Array<{ objectId: string; pageElements?: Array<{ objectId: string }> }>;
  }>('https://slides.googleapis.com/v1/presentations', accessToken, {
    method: 'POST',
    body: JSON.stringify({ title }),
  });

  const firstSlideElements = created.slides?.[0]?.pageElements ?? [];
  const requests: Array<Record<string, unknown>> = [];
  if (firstSlideElements[0]?.objectId) {
    requests.push({
      insertText: { objectId: firstSlideElements[0].objectId, text: title },
    });
  }
  if (firstSlideElements[1]?.objectId && subtitleText.trim()) {
    requests.push({
      insertText: { objectId: firstSlideElements[1].objectId, text: subtitleText },
    });
  }
  if (requests.length > 0) {
    await workspaceFetch(
      `https://slides.googleapis.com/v1/presentations/${encodeURIComponent(created.presentationId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({ requests }),
      }
    );
  }

  return {
    presentationId: created.presentationId,
    title: created.title,
    webViewUrl: `https://docs.google.com/presentation/d/${encodeURIComponent(created.presentationId)}/edit`,
  };
}

export async function readGooglePresentation(
  accessToken: string,
  presentationId: string
): Promise<{ title: string; slideCount: number }> {
  const safeId = encodeURIComponent(presentationId.trim());
  const data = await workspaceFetch<{ title?: string; slides?: Array<unknown> }>(
    `https://slides.googleapis.com/v1/presentations/${safeId}`,
    accessToken
  );
  return {
    title: data.title || presentationId,
    slideCount: data.slides?.length ?? 0,
  };
}

// ---------- GOOGLE SHEETS ----------

export async function createGoogleSpreadsheet(
  accessToken: string,
  title: string,
  firstTabTitle = 'MinMax BOM & Inventory'
): Promise<SpreadsheetMetadata> {
  const created = await workspaceFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  }>('https://sheets.googleapis.com/v4/spreadsheets', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: title.trim() },
      sheets: [{ properties: { title: firstTabTitle.trim() || 'Data' } }],
    }),
  });

  const tabName = created.sheets?.[0]?.properties?.title || firstTabTitle;
  const headerRange = sanitizeSheetRangeInput(tabName, 'A1:E1');
  await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(created.spreadsheetId)}/values/${encodeURIComponent(headerRange)}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: [['Item Code', 'Rack Specification', 'Department', 'Unit Cost (BDT)', 'Status']],
      }),
    }
  );

  return {
    spreadsheetId: created.spreadsheetId,
    title: created.properties?.title || title,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${encodeURIComponent(created.spreadsheetId)}/edit`,
    sheets: (created.sheets ?? []).map((s, idx) => ({
      sheetId: s.properties?.sheetId ?? idx,
      title: s.properties?.title ?? tabName,
    })),
  };
}

export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  const safeId = encodeURIComponent(spreadsheetId.trim());
  const meta = await workspaceFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${safeId}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title)`,
    accessToken
  );

  return {
    spreadsheetId: meta.spreadsheetId,
    title: meta.properties?.title || spreadsheetId,
    spreadsheetUrl:
      meta.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${safeId}/edit`,
    sheets: (meta.sheets ?? []).map((s, idx) => ({
      sheetId: s.properties?.sheetId ?? idx,
      title: s.properties?.title ?? `Tab_${idx + 1}`,
    })),
  };
}

export async function readSheetValues(
  accessToken: string,
  spreadsheetId: string,
  tabTitle: string,
  cellRange = 'A1:H25'
): Promise<{
  range: string;
  headers: string[];
  rows: Array<Record<string, string>>;
}> {
  const safeId = encodeURIComponent(spreadsheetId.trim());
  const a1Range = sanitizeSheetRangeInput(tabTitle, cellRange);
  const res = await workspaceFetch<{ range?: string; values?: unknown }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${safeId}/values/${encodeURIComponent(a1Range)}`,
    accessToken
  );
  const parsed = transformSheetRowsToObjects(res.values);
  return {
    range: res.range || a1Range,
    headers: parsed.headers,
    rows: parsed.rows,
  };
}

export async function appendSheetRow(
  accessToken: string,
  spreadsheetId: string,
  tabTitle: string,
  rowValues: string[]
): Promise<{ updatedRange: string }> {
  const safeId = encodeURIComponent(spreadsheetId.trim());
  const a1Range = sanitizeSheetRangeInput(tabTitle, 'A1:Z1');
  const res = await workspaceFetch<{ updates?: { updatedRange?: string } }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${safeId}/values/${encodeURIComponent(a1Range)}:append?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ values: [rowValues] }),
    }
  );
  return { updatedRange: res.updates?.updatedRange || a1Range };
}

// ---------- GOOGLE FORMS ----------

export async function createGoogleSurveyForm(
  accessToken: string,
  title: string
): Promise<CreatedFormResult> {
  const created = await workspaceFetch<{
    formId: string;
    info?: { title?: string };
    responderUri?: string;
  }>('https://forms.googleapis.com/v1/forms', accessToken, {
    method: 'POST',
    body: JSON.stringify({ info: { title } }),
  });

  await workspaceFetch(
    `https://forms.googleapis.com/v1/forms/${encodeURIComponent(created.formId)}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            createItem: {
              item: {
                title: 'Facility / Warehouse Clear Height & Target Pallet Load (kg)',
                questionItem: {
                  question: {
                    required: true,
                    textQuestion: { paragraph: false },
                  },
                },
              },
              location: { index: 0 },
            },
          },
          {
            createItem: {
              item: {
                title: 'Preferred Site Survey Window (Uttara / Gazipur / Nationwide)',
                questionItem: {
                  question: {
                    required: false,
                    textQuestion: { paragraph: false },
                  },
                },
              },
              location: { index: 1 },
            },
          },
        ],
      }),
    }
  );

  return {
    formId: created.formId,
    title: created.info?.title || title,
    responderUri:
      created.responderUri ||
      `https://docs.google.com/forms/d/${encodeURIComponent(created.formId)}/viewform`,
    editUrl: `https://docs.google.com/forms/d/${encodeURIComponent(created.formId)}/edit`,
  };
}

export async function readGoogleFormDetails(
  accessToken: string,
  formId: string
): Promise<{ title: string; questionCount: number; responseCount: number }> {
  const safeId = encodeURIComponent(formId.trim());
  const [formMeta, respData] = await Promise.all([
    workspaceFetch<{ info?: { title?: string }; items?: Array<unknown> }>(
      `https://forms.googleapis.com/v1/forms/${safeId}`,
      accessToken
    ),
    workspaceFetch<{ responses?: Array<unknown> }>(
      `https://forms.googleapis.com/v1/forms/${safeId}/responses`,
      accessToken
    ).catch(() => ({ responses: [] })),
  ]);
  return {
    title: formMeta.info?.title || formId,
    questionCount: formMeta.items?.length ?? 0,
    responseCount: respData.responses?.length ?? 0,
  };
}

// ---------- GMAIL ----------

export async function listGmailMessages(
  accessToken: string,
  queryText = ''
): Promise<ParsedGmailMessageSummary[]> {
  const params = new URLSearchParams({ maxResults: '15' });
  if (queryText.trim()) params.set('q', queryText.trim());
  const listRes = await workspaceFetch<{ messages?: Array<{ id: string }> }>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
    accessToken
  );
  const refs = (listRes.messages ?? []).slice(0, 15);
  if (refs.length === 0) return [];
  const details = await Promise.all(
    refs.map((ref) =>
      workspaceFetch<unknown>(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(ref.id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Reply-To&metadataHeaders=Date&metadataHeaders=Message-ID`,
        accessToken
      )
    )
  );
  return details.map(parseGmailMessageSummary);
}

export async function getGmailThreadMessages(
  accessToken: string,
  threadId: string
): Promise<ParsedGmailMessageDetail[]> {
  const safeThreadId = encodeURIComponent(threadId.trim());
  const thread = await workspaceFetch<{ messages?: unknown[] }>(
    `https://gmail.googleapis.com/gmail/v1/users/me/threads/${safeThreadId}?format=full`,
    accessToken
  );
  return (thread.messages ?? []).map(extractGmailMessageDetail);
}

export async function sendGmailMessage(
  accessToken: string,
  input: {
    to: string;
    subject: string;
    body: string;
    threadId?: string;
    inReplyTo?: string;
    references?: string;
  }
): Promise<{ id: string; threadId?: string }> {
  const raw = encodeRfc2822Email(input);
  const payload: Record<string, string> = { raw };
  if (input.threadId?.trim()) {
    payload.threadId = input.threadId.trim();
  }
  return workspaceFetch<{ id: string; threadId?: string }>(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

// ---------- GOOGLE CALENDAR ----------

export async function listCalendarEvents(
  accessToken: string,
  maxResults = 15,
  startFromIso?: string
): Promise<CalendarEventItem[]> {
  const defaultTodayStart = new Date();
  defaultTodayStart.setHours(0, 0, 0, 0);
  const params = new URLSearchParams({
    maxResults: String(maxResults),
    singleEvents: 'true',
    orderBy: 'startTime',
    timeMin: startFromIso || defaultTodayStart.toISOString(),
  });
  const res = await workspaceFetch<{
    items?: Array<{
      id: string;
      summary?: string;
      location?: string;
      htmlLink?: string;
      hangoutLink?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    }>;
  }>(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`, accessToken);

  return (res.items ?? []).map((ev) => ({
    id: ev.id,
    summary: ev.summary || '(Untitled Event)',
    location: ev.location,
    start: ev.start?.dateTime || ev.start?.date || '',
    end: ev.end?.dateTime || ev.end?.date || '',
    htmlLink: ev.htmlLink,
    hangoutLink: ev.hangoutLink,
  }));
}

export async function listCalendarEventsForDay(
  accessToken: string,
  ymd: string,
  maxResults = 25
): Promise<CalendarEventItem[]> {
  const { timeMin, timeMax } = computeUtcDayBoundsForLocalDate(ymd);
  const params = new URLSearchParams({
    maxResults: String(maxResults),
    singleEvents: 'true',
    orderBy: 'startTime',
    timeMin,
    timeMax,
  });
  const res = await workspaceFetch<{
    items?: Array<{
      id: string;
      summary?: string;
      location?: string;
      htmlLink?: string;
      hangoutLink?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    }>;
  }>(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`, accessToken);

  return (res.items ?? []).map((ev) => ({
    id: ev.id,
    summary: ev.summary || '(Untitled Event)',
    location: ev.location,
    start: ev.start?.dateTime || ev.start?.date || '',
    end: ev.end?.dateTime || ev.end?.date || '',
    htmlLink: ev.htmlLink,
    hangoutLink: ev.hangoutLink,
  }));
}

export async function createCalendarEvent(
  accessToken: string,
  input: {
    summary: string;
    location?: string;
    description?: string;
    startIso: string;
    endIso: string;
    includeMeetLink?: boolean;
  }
): Promise<CalendarEventItem> {
  const payload: Record<string, unknown> = {
    summary: input.summary.trim(),
    location: input.location?.trim() || undefined,
    description: input.description?.trim() || undefined,
    start: { dateTime: new Date(input.startIso).toISOString() },
    end: { dateTime: new Date(input.endIso).toISOString() },
  };
  if (input.includeMeetLink) {
    payload.conferenceData = {
      createRequest: {
        requestId: `minmax-${Date.now()}`,
        conferenceSolutionKey: { type: 'hangoutsMeet' },
      },
    };
  }
  const ev = await workspaceFetch<{
    id: string;
    summary?: string;
    location?: string;
    htmlLink?: string;
    hangoutLink?: string;
    start?: { dateTime?: string; date?: string };
    end?: { dateTime?: string; date?: string };
  }>(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return {
    id: ev.id,
    summary: ev.summary || input.summary,
    location: ev.location,
    start: ev.start?.dateTime || ev.start?.date || input.startIso,
    end: ev.end?.dateTime || ev.end?.date || input.endIso,
    htmlLink: ev.htmlLink,
    hangoutLink: ev.hangoutLink,
  };
}

// ---------- GOOGLE TASKS ----------

export async function listTaskLists(accessToken: string): Promise<TaskListItem[]> {
  const res = await workspaceFetch<{ items?: TaskListItem[] }>(
    'https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=20',
    accessToken
  );
  return res.items ?? [];
}

export async function listGoogleTasks(
  accessToken: string,
  taskListId: string
): Promise<GoogleTaskItem[]> {
  const res = await workspaceFetch<{ items?: GoogleTaskItem[] }>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks?showCompleted=true&maxResults=25`,
    accessToken
  );
  return res.items ?? [];
}

export async function createGoogleTask(
  accessToken: string,
  taskListId: string,
  input: { title: string; notes?: string }
): Promise<GoogleTaskItem> {
  return workspaceFetch<GoogleTaskItem>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        title: input.title.trim(),
        notes: input.notes?.trim() || undefined,
      }),
    }
  );
}

export async function toggleGoogleTaskStatus(
  accessToken: string,
  taskListId: string,
  taskId: string,
  completed: boolean
): Promise<GoogleTaskItem> {
  return workspaceFetch<GoogleTaskItem>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify({
        status: completed ? 'completed' : 'needsAction',
      }),
    }
  );
}

// ---------- GOOGLE MEET ----------

export async function createGoogleMeetSpace(accessToken: string): Promise<GoogleMeetSpaceItem> {
  const res = await workspaceFetch<{
    name?: string;
    meetingUri?: string;
    meetingCode?: string;
  }>('https://meet.googleapis.com/v2/spaces', accessToken, {
    method: 'POST',
    body: JSON.stringify({}),
  });
  return {
    name: res.name || '',
    meetingUri: res.meetingUri || '',
    meetingCode: res.meetingCode || '',
  };
}

// ---------- GOOGLE CONTACTS / PEOPLE ----------

export async function listGoogleContacts(accessToken: string): Promise<GoogleContactItem[]> {
  const res = await workspaceFetch<{
    connections?: Array<{
      resourceName: string;
      names?: Array<{ displayName?: string }>;
      emailAddresses?: Array<{ value?: string }>;
      phoneNumbers?: Array<{ value?: string }>;
      organizations?: Array<{ name?: string }>;
    }>;
  }>(
    'https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers,organizations&pageSize=25',
    accessToken
  );

  return (res.connections ?? []).map((c) => ({
    resourceName: c.resourceName,
    displayName: c.names?.[0]?.displayName || 'Unnamed Contact',
    email: c.emailAddresses?.[0]?.value || '',
    phone: c.phoneNumbers?.[0]?.value || '',
    organization: c.organizations?.[0]?.name || '',
  }));
}

export async function createGoogleContact(
  accessToken: string,
  input: { givenName: string; familyName?: string; email?: string; phone?: string; organization?: string }
): Promise<GoogleContactItem> {
  const body: Record<string, unknown> = {
    names: [{ givenName: input.givenName.trim(), familyName: input.familyName?.trim() || '' }],
  };
  if (input.email?.trim()) body.emailAddresses = [{ value: input.email.trim() }];
  if (input.phone?.trim()) body.phoneNumbers = [{ value: input.phone.trim() }];
  if (input.organization?.trim()) body.organizations = [{ name: input.organization.trim() }];

  const c = await workspaceFetch<{
    resourceName: string;
    names?: Array<{ displayName?: string }>;
    emailAddresses?: Array<{ value?: string }>;
    phoneNumbers?: Array<{ value?: string }>;
    organizations?: Array<{ name?: string }>;
  }>('https://people.googleapis.com/v1/people:createContact', accessToken, {
    method: 'POST',
    body: JSON.stringify(body),
  });

  return {
    resourceName: c.resourceName,
    displayName: c.names?.[0]?.displayName || input.givenName,
    email: c.emailAddresses?.[0]?.value || input.email || '',
    phone: c.phoneNumbers?.[0]?.value || input.phone || '',
    organization: c.organizations?.[0]?.name || input.organization || '',
  };
}

// ---------- GOOGLE CHAT ----------

export async function listGoogleChatSpaces(accessToken: string): Promise<ChatSpaceItem[]> {
  const data = await workspaceFetch<{ spaces?: ChatSpaceItem[] }>(
    'https://chat.googleapis.com/v1/spaces?pageSize=25',
    accessToken
  );
  return data.spaces ?? [];
}

export async function listGoogleChatMessages(
  accessToken: string,
  spaceName: string
): Promise<{ messages: ChatMessageLite[]; summary: ChatSpaceSummary }> {
  const cleanSpace = spaceName.startsWith('spaces/') ? spaceName : `spaces/${spaceName}`;
  const encodedSpace = cleanSpace
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const res = await workspaceFetch<{ messages?: ChatMessageLite[] }>(
    `https://chat.googleapis.com/v1/${encodedSpace}/messages?pageSize=25`,
    accessToken
  );
  const messages = res.messages ?? [];
  return {
    messages,
    summary: summarizeChatMessages(messages),
  };
}

export async function sendGoogleChatMessage(
  accessToken: string,
  spaceName: string,
  text: string
): Promise<{ name: string }> {
  const cleanSpace = spaceName.startsWith('spaces/') ? spaceName : `spaces/${spaceName}`;
  const encodedSpace = cleanSpace
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return workspaceFetch<{ name: string }>(
    `https://chat.googleapis.com/v1/${encodedSpace}/messages`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ text }),
    }
  );
}

// ---------- GOOGLE CLASSROOM ----------

export async function listClassroomCourses(accessToken: string): Promise<ClassroomCourseItem[]> {
  const res = await workspaceFetch<{ courses?: ClassroomCourseItem[] }>(
    'https://classroom.googleapis.com/v1/courses?pageSize=20',
    accessToken
  );
  return res.courses ?? [];
}

export async function createClassroomCourse(
  accessToken: string,
  input: { name: string; section?: string; descriptionHeading?: string }
): Promise<ClassroomCourseItem> {
  return workspaceFetch<ClassroomCourseItem>(
    'https://classroom.googleapis.com/v1/courses',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        name: input.name.trim(),
        section: input.section?.trim() || undefined,
        descriptionHeading: input.descriptionHeading?.trim() || undefined,
        ownerId: 'me',
      }),
    }
  );
}

export async function getClassroomCourseDetails(
  accessToken: string,
  courseId: string
): Promise<ClassroomCourseDetails> {
  const safeId = encodeURIComponent(courseId.trim());
  const [workRes, studentsRes] = await Promise.all([
    workspaceFetch<{
      courseWork?: Array<{ id: string; title: string; state?: string; alternateLink?: string }>;
    }>(`https://classroom.googleapis.com/v1/courses/${safeId}/courseWork?pageSize=20`, accessToken).catch(
      () => ({ courseWork: [] })
    ),
    workspaceFetch<{ students?: Array<unknown> }>(
      `https://classroom.googleapis.com/v1/courses/${safeId}/students?pageSize=30`,
      accessToken
    ).catch(() => ({ students: [] })),
  ]);
  return {
    courseWork: workRes.courseWork ?? [],
    studentCount: studentsRes.students?.length ?? 0,
  };
}

export async function createClassroomCourseWork(
  accessToken: string,
  courseId: string,
  input: { title: string; description: string }
): Promise<{ id: string; title: string }> {
  const safeId = encodeURIComponent(courseId.trim());
  return workspaceFetch<{ id: string; title: string }>(
    `https://classroom.googleapis.com/v1/courses/${safeId}/courseWork`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        title: input.title.trim(),
        description: input.description.trim(),
        workType: 'ASSIGNMENT',
        state: 'PUBLISHED',
      }),
    }
  );
}
