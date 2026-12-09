import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildErpDailyTaskItems,
  buildErpDocumentPlan,
  buildProjectEmailQuery,
  buildReplySubject,
  computeRemainingScopesAfterRevoke,
  computeScopeStatus,
  computeUtcDayBoundsForLocalDate,
  describeWorkspaceScope,
  detectChatAppNotConfiguredError,
  detectInsufficientScopeError,
  encodeRfc2822Email,
  extractEmailAddressFromHeader,
  extractGmailMessageDetail,
  extractGoogleDocsPlainText,
  formatCalendarEventDateAndRange,
  parseGmailMessageSummary,
  sanitizeExternalWorkspaceUrl,
  sanitizeRackNoteInput,
  sanitizeSafeHttpUrl,
  sanitizeSheetRangeInput,
  sanitizeWorkspaceLinkInput,
  stripHtmlSafelyToText,
  summarizeChatMessages,
  transformSheetRowsToObjects,
  validateGmailSendInput,
} from './workspaceValidation';

test('sanitizeWorkspaceLinkInput enforces ID regex, title truncation, and Google Workspace HTTPS allowlist', () => {
  const badUrl = sanitizeWorkspaceLinkInput({
    workspaceType: 'doc',
    googleFileId: '1AbC_dEf-123',
    title: 'Q4 Rack Quote',
    erpModule: 'sales',
    webViewUrl: 'javascript:alert(1)',
  });
  assert.equal(badUrl.ok, false);

  const badId = sanitizeWorkspaceLinkInput({
    workspaceType: 'slide',
    googleFileId: '../etc/passwd',
    title: 'Deck',
    erpModule: 'documents',
    webViewUrl: 'https://docs.google.com/presentation/d/abc/edit',
  });
  assert.equal(badId.ok, false);

  const valid = sanitizeWorkspaceLinkInput({
    workspaceType: 'slide',
    googleFileId: '1AbC_dEf-123',
    title: '  MinMax Export Rack Proposal  ',
    erpModule: 'sales',
    webViewUrl: 'https://docs.google.com/presentation/d/1AbC_dEf-123/edit',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.title, 'MinMax Export Rack Proposal');
  }

  assert.equal(sanitizeSafeHttpUrl('https://docs.google.com/document/d/abc/edit') !== null, true);
  assert.equal(sanitizeSafeHttpUrl('https://evil.example.com/phish'), null);
  assert.equal(sanitizeExternalWorkspaceUrl('https://meet.google.com/abc-defg-hij') !== null, true);
});

test('sanitizeRackNoteInput validates summary bounds and linkedDocId characters', () => {
  const longSummary = 'A'.repeat(1200);
  const valid = sanitizeRackNoteInput({
    title: 'Gazipur Bay Spec',
    concernCode: 'comp-rack',
    summary: longSummary,
    linkedDocId: 'doc_123-xyz',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.summary.length, 1000);
  }

  const invalidLinkedId = sanitizeRackNoteInput({
    title: 'Test',
    concernCode: 'comp-corp',
    summary: 'Notes',
    linkedDocId: 'bad id with spaces!',
  });
  assert.equal(invalidLinkedId.ok, false);
});

test('extractGoogleDocsPlainText extracts body paragraphs cleanly and detects Chat 404 unconfigured state', () => {
  const payload = {
    body: {
      content: [
        { paragraph: { elements: [{ textRun: { content: 'MinMax Rack Spec v1\n' } }] } },
        { paragraph: { elements: [{ textRun: { content: 'Bay Load: 2000 kg\n' } }] } },
      ],
    },
  };
  assert.equal(extractGoogleDocsPlainText(payload), 'MinMax Rack Spec v1\nBay Load: 2000 kg');

  assert.equal(
    detectChatAppNotConfiguredError(
      404,
      'Google Chat app not found. To create a Chat app, you must turn on the Chat API and configure the app in the Google Cloud console.'
    ),
    true
  );
  assert.equal(detectChatAppNotConfiguredError(200, 'ok'), false);
});

test('Gmail validation, RFC-2822 base64url encoding, and message header summary parsing', () => {
  const badHeader = validateGmailSendInput({
    to: 'client@example.com\r\nBcc: evil@attacker.com',
    subject: 'Quote',
    body: 'Hello',
  });
  assert.equal(badHeader.ok, false);

  const encoded = encodeRfc2822Email({
    to: 'buyer@dhakacoldstorage.com',
    subject: 'MinMax Quotation — উত্তরা অফিস',
    body: 'Please review the attached pallet rack schedule.',
  });
  assert.equal(/[+/=]/.test(encoded), false);

  const summary = parseGmailMessageSummary({
    id: 'msg-1',
    threadId: 'thr-1',
    snippet: 'Confirming site visit on Thursday...',
    payload: {
      headers: [
        { name: 'From', value: 'Buyer <buyer@example.com>' },
        { name: 'Subject', value: 'Re: Warehouse Rack Survey' },
        { name: 'Date', value: 'Mon, 8 Dec 2026 10:15:00 +0600' },
      ],
    },
  });
  assert.equal(summary.subject, 'Re: Warehouse Rack Survey');
  assert.equal(summary.from, 'Buyer <buyer@example.com>');
});

test('Sheets range quoting, row transformation, Chat summarizer, and scope readiness', () => {
  assert.equal(sanitizeSheetRangeInput("BOM '2026' Q4", 'a1:e20'), "'BOM ''2026'' Q4'!A1:E20");

  const table = transformSheetRowsToObjects([
    ['SKU', 'Description', 'CapacityKg'],
    ['MM-PR-2000', 'Selective Upright', '2000'],
    ['MM-HV-500', 'Heavy Duty Shelf'],
  ]);
  assert.deepEqual(table.headers, ['SKU', 'Description', 'CapacityKg']);
  assert.equal(table.rows[0].SKU, 'MM-PR-2000');
  assert.equal(table.rows[1].CapacityKg, '');

  const chatSummary = summarizeChatMessages([
    {
      sender: { displayName: 'Rafiq' },
      createTime: '2026-12-08T08:00:00Z',
      text: 'Gazipur coating batch 42 passed QA.',
    },
    {
      sender: { displayName: 'Nadia' },
      createTime: '2026-12-08T09:30:00Z',
      text: 'Client signed off 6000mm beam spec.',
    },
  ]);
  assert.equal(chatSummary.messageCount, 2);
  assert.deepEqual(chatSummary.participants, ['Rafiq', 'Nadia']);
  assert.equal(chatSummary.latestTimestamp, '2026-12-08T09:30:00Z');

  assert.equal(detectInsufficientScopeError(403, 'Request had insufficient authentication scopes.'), true);
  assert.equal(detectInsufficientScopeError(401, 'Invalid Credentials'), true);
  assert.equal(detectInsufficientScopeError(400, 'Bad Request'), false);

  const scopeReport = computeScopeStatus(
    ['https://www.googleapis.com/auth/gmail.readonly'],
    true,
    false
  );
  const gmailStatus = scopeReport.find((s) => s.key === 'gmail');
  assert.equal(gmailStatus?.status, 'partial');
  assert.deepEqual(gmailStatus?.missingScopes, ['https://www.googleapis.com/auth/gmail.send']);
  const keepStatus = scopeReport.find((s) => s.key === 'keep');
  assert.equal(keepStatus?.status, 'enterprise_only');
});

test('buildErpDocumentPlan formats Docs batchUpdate indices and scope revoke helpers strip target API scopes', () => {
  const plan = buildErpDocumentPlan({
    templateType: 'quote',
    referenceCode: 'QT-2026-009',
    customerOrClientName: 'Walton Hi-Tech Industries PLC',
    contactEmail: 'procurement@waltonbd.com',
    projectTitle: 'Gazipur Heavy-Duty Pallet Rack Expansion',
    concernName: 'MinMax Rack Industry Ltd.',
    departmentName: 'Sales & Marketing',
    preparedBy: 'Risalath Islam Tipu',
    preparedByRole: 'Department Head',
    companyLegalName: 'MinMax Rack Industry Ltd.',
    hqAddress: 'House # 06, Road # 11, Sector # 12, Uttara, Dhaka',
    factoryAddress: 'Hotapara, Gazipur, Dhaka',
    hotline: '+880 1955 576980',
    isoCertification: 'ISO 9001:2015',
    stageOrStatus: 'Quoted',
    totalAmountBdt: 2450000,
    validityDays: 30,
    products: [
      {
        sku: 'MM-PR-2000',
        nameEn: 'Heavy Duty Selective Pallet Rack',
        shortDescEn: 'Seismic-braced 2000 kg/level cold-rolled upright system.',
        specs: [{ parameter: 'Bay Capacity', value: '2000', unit: 'kg/level' }],
      },
    ],
    generatedDateLabel: '08-12-2026',
  });

  assert.equal(plan.title.includes('QT-2026-009'), true);
  assert.equal(plan.pdfFilename.endsWith('.pdf'), true);
  assert.equal(plan.previewText.includes('2,450,000'), true);
  assert.equal(plan.previewText.includes('MM-PR-2000'), true);

  const firstInsert = plan.docsBatchRequests[0] as { insertText: { location: { index: number }; text: string } };
  assert.equal(firstInsert.insertText.location.index, 1);
  assert.equal(firstInsert.insertText.text, plan.previewText);

  const maxEndIndex = 1 + plan.previewText.length;
  for (const req of plan.docsBatchRequests.slice(1)) {
    const styleReq = (req.updateParagraphStyle || req.updateTextStyle) as {
      range: { startIndex: number; endIndex: number };
    };
    assert.equal(styleReq.range.startIndex >= 1, true);
    assert.equal(styleReq.range.endIndex <= maxEndIndex, true);
    assert.equal(styleReq.range.startIndex < styleReq.range.endIndex, true);
  }

  const desc = describeWorkspaceScope('https://www.googleapis.com/auth/calendar.events');
  assert.equal(desc.api, 'Calendar');

  const revoked = computeRemainingScopesAfterRevoke(
    [
      'https://www.googleapis.com/auth/calendar.events',
      'https://www.googleapis.com/auth/calendar.readonly',
      'https://www.googleapis.com/auth/gmail.send',
    ],
    [
      'https://www.googleapis.com/auth/calendar.events',
      'https://www.googleapis.com/auth/calendar.readonly',
    ]
  );
  assert.deepEqual(revoked.remainingScopes, ['https://www.googleapis.com/auth/gmail.send']);
  assert.equal(revoked.removedScopes.length, 2);
});

test('Gmail thread MIME detail extraction, safe HTML stripping, reply headers, and project queries', () => {
  const sampleHtml = '<style>.x{color:red}</style><div>Hello MinMax,<br>Please send <b>QT-2026-009</b></div><script>alert(1)</script>';
  const plainFromHtml = stripHtmlSafelyToText(sampleHtml);
  assert.equal(plainFromHtml.includes('alert(1)'), false);
  assert.equal(plainFromHtml.includes('QT-2026-009'), true);

  const b64Plain = btoa('Site visit confirmed for Gazipur Plant.')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const detail = extractGmailMessageDetail({
    id: 'msg-99',
    threadId: 'thr-99',
    snippet: 'Site visit confirmed...',
    payload: {
      mimeType: 'multipart/alternative',
      headers: [
        { name: 'From', value: 'Tariqul Islam <tariq@bdlogistics.example>' },
        { name: 'To', value: 'sales@minmaxbd.net' },
        { name: 'Subject', value: 'Gazipur Rack Site Survey' },
        { name: 'Message-ID', value: '<msg-99@mail.gmail.com>' },
      ],
      parts: [{ mimeType: 'text/plain', body: { data: b64Plain } }],
    },
  });

  assert.equal(detail.replyToAddress, 'tariq@bdlogistics.example');
  assert.equal(detail.messageIdHeader, '<msg-99@mail.gmail.com>');
  assert.equal(detail.bodyText, 'Site visit confirmed for Gazipur Plant.');
  assert.equal(buildReplySubject(detail.subject), 'Re: Gazipur Rack Site Survey');
  assert.equal(buildReplySubject('Re: Already Prefixed'), 'Re: Already Prefixed');
  assert.equal(extractEmailAddressFromHeader('buyer@example.com'), 'buyer@example.com');
  assert.equal(buildProjectEmailQuery('QT-2026-009', 'Gazipur'), '"QT-2026-009" Gazipur');

  const replyRaw = encodeRfc2822Email({
    to: detail.replyToAddress,
    subject: buildReplySubject(detail.subject),
    body: 'Confirmed for 10:00 AM.',
    inReplyTo: detail.messageIdHeader,
    references: detail.messageIdHeader,
  });
  const decodedReply = atob(replyRaw.replace(/-/g, '+').replace(/_/g, '/'));
  assert.equal(decodedReply.includes('In-Reply-To: <msg-99@mail.gmail.com>'), true);
  assert.equal(decodedReply.includes('References: <msg-99@mail.gmail.com>'), true);
});

test('Daily task schedules combine Google Tasks, ERP pending approvals, and quote dispatch bounds', () => {
  const bounds = computeUtcDayBoundsForLocalDate('2026-12-08');
  assert.equal(bounds.timeMin < bounds.timeMax, true);

  const items = buildErpDailyTaskItems({
    selectedDateYmd: '2026-12-08',
    googleTasks: [
      { id: 't1', title: 'Inspect 7-tank paint batch', status: 'needsAction', due: '2026-12-08T00:00:00Z' },
      { id: 't2', title: 'Future next-week task', status: 'needsAction', due: '2026-12-18T00:00:00Z' },
    ],
    requests: [
      {
        id: 'r1',
        requestNumber: 'REQ-101',
        title: 'Steel Coil Purchase',
        status: 'pending',
        priority: 'high',
        steps: [{ status: 'pending', slaDeadline: '2026-12-09T12:00:00Z', roleLabel: 'MD' }],
      },
    ],
    quoteTrackers: [
      {
        id: 'q1',
        quoteNumber: 'QT-2026-009',
        customerName: 'Walton',
        projectTitle: 'Selective Racking',
        currentStage: 'Production',
        estimatedDispatchDate: '2026-12-10',
      },
    ],
  });

  assert.equal(items.some((i) => i.id === 'gtask-t1'), true);
  assert.equal(items.some((i) => i.id === 'gtask-t2'), false);
  assert.equal(items.some((i) => i.source === 'erp_approval'), true);
  assert.equal(items.some((i) => i.source === 'erp_dispatch'), true);

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 10, 0, 0);
  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 11, 30, 0);
  const formattedToday = formatCalendarEventDateAndRange(
    todayStart.toISOString(),
    todayEnd.toISOString()
  );
  assert.equal(formattedToday.dateBadge, 'Today');
  assert.equal(formattedToday.timeRange.includes('–'), true);
});

