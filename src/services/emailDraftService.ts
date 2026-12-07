import { EmailDraftRequest, EmailDraft, EmailPurpose } from '../types';
import { generateWithGemini } from './geminiService';

export const EMAIL_PURPOSE_LABELS: Record<EmailPurpose, string> = {
  leave_request: 'Leave Request',
  assignment_extension: 'Assignment Extension',
  attendance_issue: 'Attendance Discrepancy',
  missed_class: 'Missed Class Explanation',
  meeting_help: 'Request for Meeting / Help',
  general_academic: 'General Academic Request',
};

/**
 * High-quality offline templates for instant generation without API key or network
 */
export function generateOfflineDraft(
  req: EmailDraftRequest,
  context?: { assignmentTitle?: string; dueDate?: string; attendanceInfo?: string; classDate?: string }
): EmailDraft {
  const faculty = req.facultyName
    ? req.facultyName.startsWith('Dr.') || req.facultyName.startsWith('Prof.')
      ? req.facultyName
      : `Prof. ${req.facultyName}`
    : 'Professor';
  const student = req.studentName || 'Student';
  const studentMeta = req.studentId ? `\nStudent ID: ${req.studentId}` : '';
  const courseStr = req.courseCode ? `${req.courseCode} (${req.courseName || 'Course'})` : req.courseName || 'your course';

  const assignmentSnippet = context?.assignmentTitle
    ? ` for "${context.assignmentTitle}"${context?.dueDate ? ` (due ${context.dueDate})` : ''}`
    : '';

  switch (req.purpose) {
    case 'leave_request':
      return {
        subject: `Leave of Absence Request - ${req.courseCode || 'Class'} - ${student}`,
        body: `Dear ${faculty},\n\nI am writing to formally request a leave of absence from ${courseStr}${context?.classDate ? ` on ${context.classDate}` : ''} due to ${req.details || 'unforeseen circumstances'}.\n\nI will make every effort to review the lecture slides, coordinate with peers for notes, and submit any assigned coursework on schedule.\n\nThank you for your understanding.\n\nSincerely,\n${student}${studentMeta}`,
      };

    case 'assignment_extension':
      return {
        subject: `Request for Deadline Extension: ${courseStr} - ${student}`,
        body: `Dear ${faculty},\n\nI am writing to respectfully request a short deadline extension for the upcoming assignment${assignmentSnippet} in ${courseStr}.\n\n${req.details ? `Reason: ${req.details}\n\n` : ''}I have already made substantial progress on the work and would deeply appreciate an additional 24 to 48 hours to ensure the submission meets the academic standards of the course.\n\nThank you for considering my request.\n\nBest regards,\n${student}${studentMeta}`,
      };

    case 'attendance_issue':
      return {
        subject: `Attendance Record Clarification - ${courseStr} - ${student}`,
        body: `Dear ${faculty},\n\nI hope this email finds you well. I am writing regarding my attendance record for ${courseStr}.\n\nAccording to my records, there may be a discrepancy regarding ${req.details || 'a recent lecture session'}. I was present and participated, but noticed it was marked absent on the portal.\n\nCould you kindly verify this when convenient? I would be glad to provide any details if needed.\n\nThank you for your time and assistance.\n\nSincerely,\n${student}${studentMeta}`,
      };

    case 'missed_class':
      return {
        subject: `Absence Notification & Notes Query - ${courseStr} - ${student}`,
        body: `Dear ${faculty},\n\nI am writing to sincerely apologize for missing our recent lecture in ${courseStr} on ${req.details || 'the scheduled date'}.\n\nI have reviewed the syllabus topics for this unit and am consulting class notes from my classmates to ensure I do not fall behind. Please let me know if there are any key references you recommend I study.\n\nThank you for your guidance.\n\nWarm regards,\n${student}${studentMeta}`,
      };

    case 'meeting_help':
      return {
        subject: `Request for Office Hours / Academic Guidance - ${courseStr} - ${student}`,
        body: `Dear ${faculty},\n\nI hope your week is going well. I am a student in your ${courseStr} lecture and would like to request a brief meeting during your office hours regarding ${req.details || 'difficult concepts in the current unit'}.\n\nCould you please let me know your availability for a 15-minute discussion this week? I am happy to meet either in person or via video call at your convenience.\n\nThank you for your time and support.\n\nRespectfully,\n${student}${studentMeta}`,
      };

    case 'general_academic':
    default:
      return {
        subject: `Academic Inquiry: ${courseStr} - ${student}`,
        body: `Dear ${faculty},\n\nI am writing to inquire regarding ${req.details || 'an academic query regarding our course'}.\n\n${req.courseCode ? `Course: ${req.courseCode} - ${req.courseName}\n\n` : ''}Please let me know if you need any additional context from my side.\n\nThank you for your support.\n\nSincerely,\n${student}${studentMeta}`,
      };
  }
}

/**
 * Draft an email using Gemini AI if available, or seamlessly fallback to offline templates
 */
export async function draftFacultyEmail(
  req: EmailDraftRequest,
  apiKey?: string
): Promise<EmailDraft> {
  const offlineDraft = generateOfflineDraft(req);

  if (!apiKey) {
    return offlineDraft;
  }

  const prompt = `You are an expert academic communications assistant for university students.
Draft a professional, concise, polite email from a student to their faculty member.

Information:
- Purpose: ${EMAIL_PURPOSE_LABELS[req.purpose]}
- Faculty Name: ${req.facultyName || 'Professor'}
- Course: ${req.courseCode} - ${req.courseName}
- Specific Details/Reason: ${req.details}
- Student Name: ${req.studentName || 'Student'}
${req.studentId ? `- Student Roll/ID: ${req.studentId}` : ''}

Strict Rules:
1. Subject line must be concise and professional with course code and student name.
2. Tone must be respectful, concise (under 120 words), and polite.
3. Include clear greeting and professional closing.
4. Output STRICT JSON only with keys "subject" and "body". No markdown wrappers outside JSON.`;

  try {
    const raw = await generateWithGemini(apiKey, {
      prompt,
      responseMimeType: 'application/json',
      temperature: 0.3,
      maxOutputTokens: 500,
      timeoutMs: 15000,
    });

    const parsed = JSON.parse(raw.replace(/```json\s*|```/g, '').trim());
    if (parsed.subject && parsed.body) {
      return {
        subject: String(parsed.subject).trim(),
        body: String(parsed.body).trim(),
      };
    }
    return offlineDraft;
  } catch (err) {
    console.warn('[EmailDraftService] AI generation failed, using offline fallback:', err);
    return offlineDraft;
  }
}

/**
 * Build a mailto: link for the user's default email client
 */
export function buildMailtoUrl(recipient: string, draft: EmailDraft): string {
  const cleanEmail = recipient.trim();
  const subject = encodeURIComponent(draft.subject);
  const body = encodeURIComponent(draft.body);
  return `mailto:${cleanEmail}?subject=${subject}&body=${body}`;
}
