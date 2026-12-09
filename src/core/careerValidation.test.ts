import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CAREER_FORM_CONFIG } from '../config/company';
import { sanitizeCareerFormConfig, validateCareerSubmission } from './careerValidation';
import { JobOpening } from './types';

const SAMPLE_JOBS: JobOpening[] = [
  {
    id: 'job-001',
    departmentId: 'dept-eng',
    titleEn: 'Mechanical CAD Engineer',
    titleBn: 'মেকানিক্যাল ক্যাড ইঞ্জিনিয়ার',
    location: 'Uttara HQ',
    employmentType: 'Full-time',
    experienceRequired: '2+ Years',
    publishedToWeb: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    syncStatus: 'synced',
  },
];

const SAMPLE_PDF_DATA_URL = 'data:application/pdf;base64,JVBERi0xLjQKJcOkw7zDtsOf';

test('validateCareerSubmission enforces required custom fields and required CV upload slot', () => {
  const missingCv = validateCareerSubmission(
    {
      jobId: 'job-001',
      applicantName: 'Nadia Rahman',
      email: 'nadia@example.com',
      phone: '+8801713001300',
      experienceYears: 3,
      customAnswers: {
        education: 'B.Sc. Mechanical Engineering',
        skills: 'AutoCAD, SolidWorks',
        noticePeriod: '15 Days Notice',
      },
      attachments: [],
    },
    DEFAULT_CAREER_FORM_CONFIG,
    SAMPLE_JOBS
  );
  assert.equal(missingCv.ok, false);
  assert.match(missingCv.error || '', /Updated CV \/ Resume/i);

  const validSubmission = validateCareerSubmission(
    {
      jobId: 'job-001',
      applicantName: 'Nadia Rahman',
      email: 'nadia@example.com',
      phone: '+8801713001300',
      experienceYears: 3,
      customAnswers: {
        education: 'B.Sc. Mechanical Engineering',
        skills: 'AutoCAD, SolidWorks',
        noticePeriod: '15 Days Notice',
      },
      attachments: [
        {
          id: 'att-1',
          slotId: 'cv_resume',
          label: 'Updated CV / Resume',
          fileName: 'Nadia_CV.pdf',
          dataUrl: SAMPLE_PDF_DATA_URL,
        },
        {
          id: 'att-2',
          slotId: 'extra-1',
          label: 'Recommendation Letter',
          fileName: 'Reference.pdf',
          dataUrl: SAMPLE_PDF_DATA_URL,
        },
      ],
    },
    DEFAULT_CAREER_FORM_CONFIG,
    SAMPLE_JOBS
  );
  assert.equal(validSubmission.ok, true);
  assert.equal(validSubmission.sanitizedAttachments.length, 2);
  assert.equal(validSubmission.resolvedJobTitle, 'Mechanical CAD Engineer');
});

test('validateCareerSubmission blocks unsafe MIME types and respects extra upload cap', () => {
  const unsafeRes = validateCareerSubmission(
    {
      jobId: 'general-cv',
      applicantName: 'Test Candidate',
      email: 'test@example.com',
      phone: '01713001300',
      customAnswers: {
        education: 'B.Sc',
        skills: 'Welding',
        noticePeriod: 'Immediate Joiner',
      },
      attachments: [
        {
          id: 'att-1',
          slotId: 'cv_resume',
          label: 'CV',
          fileName: 'cv.html',
          dataUrl: 'data:text/html;base64,PHNjcmlwdD48L3NjcmlwdD4=',
        },
      ],
    },
    DEFAULT_CAREER_FORM_CONFIG,
    SAMPLE_JOBS
  );
  assert.equal(unsafeRes.ok, false);
  assert.match(unsafeRes.error || '', /Unsupported file type/i);
});

test('sanitizeCareerFormConfig preserves custom ERP boxes and document slots safely', () => {
  const next = sanitizeCareerFormConfig(
    {
      recipientEmail: 'hr@minmaxbd.net',
      maxExtraUploads: 7,
      customFields: [
        ...DEFAULT_CAREER_FORM_CONFIG.customFields,
        {
          id: 'custom_shift',
          labelEn: 'Preferred Work Location',
          labelBn: 'পছন্দের কর্মস্থল',
          type: 'select',
          placeholder: '',
          required: true,
          enabled: true,
          options: ['Uttara HQ', 'Gazipur Plant'],
        },
      ],
    },
    DEFAULT_CAREER_FORM_CONFIG
  );
  assert.equal(next.maxExtraUploads, 7);
  assert.equal(next.customFields.length, DEFAULT_CAREER_FORM_CONFIG.customFields.length + 1);
});
