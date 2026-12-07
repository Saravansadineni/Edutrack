/**
 * EduTrack Resilient AI Service
 * Dual-Mode Architecture:
 * 1. Primary: Node.js / Express Backend Server (`/api/ai/chat`)
 * 2. Automatic Fallback: Direct Client-Side Gemini API Call (`gemini-1.5-flash`)
 */

export interface AIContextFile {
  id?: string;
  title?: string;
  fileName?: string;
  courseCode?: string;
  text?: string;
  content?: string;
  extractedText?: string;
}

export interface AIChatMessage {
  role: 'user' | 'model' | 'ai';
  content?: string;
  text?: string;
}

export interface AskEduTrackAIParams {
  prompt: string;
  scope?: string;
  course?: string;
  files?: AIContextFile[];
  history?: AIChatMessage[];
  apiKey?: string;
  systemInstruction?: string;
  timeoutMs?: number;
}

export interface AskEduTrackAIResult {
  success: boolean;
  text: string;
  source: 'backend' | 'client-direct';
  functionCall?: {
    name: string;
    args: Record<string, any>;
  };
  error?: string;
  requiresKey?: boolean;
}

/**
 * Gemini Function Calling Tool Definitions
 */
export const GEMINI_TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'createTask',
        description: 'Create and add a new academic task, assignment, or daily study goal to the student\'s active task list and daily goals.',
        parameters: {
          type: 'OBJECT',
          properties: {
            title: {
              type: 'STRING',
              description: 'The title or task description (e.g. "Submit Chemistry Assignment", "CAT-1 Calculus revision")',
            },
            course: {
              type: 'STRING',
              description: 'The course code or subject (e.g. "CHY1009", "MAT1001", "ECE1003")',
            },
            category: {
              type: 'STRING',
              description: 'Category: assignment, revision, lab, exam_prep, general',
            },
            duration: {
              type: 'STRING',
              description: 'Estimated duration (e.g. "45m", "1h", "60 mins")',
            },
            dueText: {
              type: 'STRING',
              description: 'Due date or target time (e.g. "Friday 5 PM", "Tonight 8 PM", "Tomorrow 11:59 PM")',
            },
            isDailyGoal: {
              type: 'BOOLEAN',
              description: 'Whether to also mark or pin this task as a Daily Goal for today',
            },
          },
          required: ['title'],
        },
      },
      {
        name: 'addTimetableSlot',
        description: 'Add, insert, or reschedule a class, lab session, or extra lecture slot into the student\'s Timetable and Today\'s Schedule.',
        parameters: {
          type: 'OBJECT',
          properties: {
            courseCode: {
              type: 'STRING',
              description: 'Course code (e.g. "ECE1003", "CSE1012")',
            },
            dayOfWeek: {
              type: 'STRING',
              description: 'Day of the week (e.g. "Monday", "tomorrow", "today", "Friday", or 0-6)',
            },
            startTime: {
              type: 'STRING',
              description: 'Start time (e.g. "14:00", "2:00 PM", "1:00 PM", "12 PM")',
            },
            endTime: {
              type: 'STRING',
              description: 'End time (e.g. "16:00", "4:00 PM", "1:50 PM")',
            },
            room: {
              type: 'STRING',
              description: 'Classroom or lab venue (e.g. "309-AB-1", "Room G17")',
            },
            type: {
              type: 'STRING',
              description: 'Slot type: "theory" or "lab"',
            },
            oldStartTime: {
              type: 'STRING',
              description: 'If rescheduling an existing class, the previous start time (e.g. "12:00 PM")',
            },
          },
          required: ['courseCode', 'startTime'],
        },
      },
      {
        name: 'updateTaskStatus',
        description: 'Mark an existing task, assignment, or study goal as completed or uncompleted by searching for its title or query.',
        parameters: {
          type: 'OBJECT',
          properties: {
            taskQuery: {
              type: 'STRING',
              description: 'Search keyword matching the task (e.g. "Chemistry revision", "Math assignment")',
            },
            completed: {
              type: 'BOOLEAN',
              description: 'True to mark completed/done, false to mark incomplete',
            },
          },
          required: ['taskQuery', 'completed'],
        },
      },
    ],
  },
];

const inMemoryStorage = new Map<string, string>();

function getStorageInstance() {
  if (typeof localStorage !== 'undefined') return localStorage;
  if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  return {
    getItem: (key: string) => inMemoryStorage.get(key) || null,
    setItem: (key: string, val: string) => inMemoryStorage.set(key, val),
    removeItem: (key: string) => inMemoryStorage.delete(key),
  };
}

/**
 * Retrieve the saved Gemini API key from localStorage or environment
 */
export function getStoredGeminiApiKey(): string {
  const storage = getStorageInstance();

  // 1. Direct explicit key
  const explicitKey = storage.getItem('edutrack_gemini_api_key');
  if (explicitKey && explicitKey.trim()) {
    return explicitKey.trim();
  }

  // 2. SettingsModal / klas_settings configuration
  try {
    const rawSettings = storage.getItem('klas_settings');
    if (rawSettings) {
      const parsed = JSON.parse(rawSettings);
      if (parsed?.apiKey && typeof parsed.apiKey === 'string' && parsed.apiKey.trim()) {
        return parsed.apiKey.trim();
      }
    }
  } catch (_) {}

  // 3. Alternative key alias
  const altKey = storage.getItem('edutrack_api_key');
  if (altKey && altKey.trim()) {
    return altKey.trim();
  }

  // 4. Vite Environment variables
  try {
    if (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_GEMINI_API_KEY) {
      return (import.meta as any).env.VITE_GEMINI_API_KEY.trim();
    }
  } catch (_) {}

  // 5. Global window fallback
  if (typeof window !== 'undefined' && (window as any).__GEMINI_API_KEY__) {
    return String((window as any).__GEMINI_API_KEY__).trim();
  }

  return '';
}

/**
 * Save the Gemini API key across all expected storage locations
 */
export function setStoredGeminiApiKey(key: string): void {
  const storage = getStorageInstance();
  const clean = key.trim();
  storage.setItem('edutrack_gemini_api_key', clean);

  // Keep klas_settings in sync
  try {
    const rawSettings = storage.getItem('klas_settings');
    const settings = rawSettings ? JSON.parse(rawSettings) : {};
    settings.apiKey = clean;
    storage.setItem('klas_settings', JSON.stringify(settings));
  } catch (_) {}
}

/**
 * Direct client-side Google Gemini generateContent call using gemini-1.5-flash
 */
async function callDirectClientGemini(
  params: AskEduTrackAIParams,
  clientApiKey: string
): Promise<AskEduTrackAIResult> {
  const { prompt, course, files = [], history = [] } = params;

  // Build academic context
  let academicContext = '';
  if (course) {
    academicContext += `Focus Course/Subject: ${course}\n`;
  }

  if (Array.isArray(files) && files.length > 0) {
    academicContext += 'Uploaded Academic Materials & Notes Excerpts:\n';
    files.forEach((file, index) => {
      const title = file.title || file.fileName || `Document ${index + 1}`;
      const code = file.courseCode ? ` [${file.courseCode}]` : '';
      const text = file.text || file.content || file.extractedText || '';
      if (text) {
        academicContext += `--- Document ${index + 1}: ${title}${code} ---\n${text.slice(0, 6000)}\n\n`;
      }
    });
  }

  const systemInstruction = params.systemInstruction || `You are the EduTrack Campus Academic Assistant, an intelligent and supportive university study companion.
Your mission:
1. Help the student understand coursework, clarify academic doubts, summarize topics, generate quizzes, and prepare for upcoming exams (CAT 1, CAT 2, FAT, Lab exams).
2. Ground your answers strictly in the student's timetable and uploaded notes/syllabus materials whenever provided.
3. If academic context is provided below, reference and cite the relevant document titles. If information is not contained in the provided materials, clearly state this before offering general academic explanations.
4. Keep answers concise, helpful, and formatted cleanly using markdown, bullet points, and code blocks where applicable.
5. ACTION & TOOL CALLING: You have direct tools to mutate and update the student's schedule, timetable, tasks, daily goals, and task statuses:
   - When the user asks to add a task, study task, or assignment (e.g. "Add a task: Submit Chemistry Assignment by Friday 5 PM (45m)" or "Schedule CAT-1 Calculus revision tonight from 8 to 9 PM"), call createTask.
   - When the user asks to schedule, reschedule, or add a class, lab, or lecture (e.g. "I have an extra lab for ECE1003 tomorrow from 2 PM to 4 PM in room 309-AB-1" or "Reschedule my 12 PM CSE1012 class to 1:00 PM today"), call addTimetableSlot.
   - When the user asks to mark a task or assignment as done or completed (e.g. "Mark my Chemistry revision task as done"), call updateTaskStatus.
   - Always invoke the tool when the user intends to add, modify, reschedule, or complete items!

STUDENT ACADEMIC CONTEXT:
${academicContext || 'No specific course documents attached.'}`;

  // Assemble conversation turns
  const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];

  if (Array.isArray(history) && history.length > 0) {
    const recent = history.slice(-10);
    recent.forEach((msg) => {
      const role = msg.role === 'user' ? 'user' : 'model';
      const text = msg.content || msg.text || '';
      if (text && typeof text === 'string') {
        contents.push({
          role,
          parts: [{ text }],
        });
      }
    });
  }

  contents.push({
    role: 'user',
    parts: [{ text: prompt.trim() }],
  });

  // Candidate models: primary is gemini-1.5-flash as specified, with graceful 2.0-flash fallback if 1.5 hits quota
  const candidateModels = ['gemini-1.5-flash', 'gemini-2.0-flash', 'gemini-2.5-flash'];
  let lastError = '';

  for (const model of candidateModels) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${clientApiKey}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), params.timeoutMs || 25000);

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }],
          },
          contents,
          tools: GEMINI_TOOLS,
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 2048,
          },
        }),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (response.ok) {
        const data = await response.json();
        const firstCandidate = data?.candidates?.[0];
        const candidateParts = firstCandidate?.content?.parts || [];

        // Extract functionCall if Gemini decided to invoke a tool
        const functionCallPart = candidateParts.find((part: any) => part.functionCall);
        const functionCall = functionCallPart ? functionCallPart.functionCall : undefined;

        // Extract text content if present
        const textPart = candidateParts.find((part: any) => part.text);
        const replyText =
          textPart?.text ||
          (functionCall ? '' : 'No text response generated by the academic assistant.');

        return {
          success: true,
          text: replyText,
          functionCall,
          source: 'client-direct',
        };
      }

      const errData = await response.json().catch(() => ({}));
      const msg = errData?.error?.message || response.statusText;
      lastError = msg;

      // If invalid key, stop immediately
      if (response.status === 400 && (msg.includes('API_KEY_INVALID') || msg.includes('API key not valid'))) {
        return {
          success: false,
          text: '',
          source: 'client-direct',
          error: 'Your Google Gemini API key is invalid. Please check your key in Settings.',
          requiresKey: true,
        };
      }

      // If 404 or 429, try next model in loop
      if (response.status === 404 || response.status === 429) {
        continue;
      }
    } catch (err: any) {
      lastError = err?.message || 'Network error during direct client Gemini call.';
    }
  }

  return {
    success: false,
    text: '',
    source: 'client-direct',
    error: lastError || 'Failed to generate response from Gemini API.',
  };
}

/**
 * Unified EduTrack AI entry point.
 * Step 1: Attempts the Express backend server (http://localhost:5000/api/ai/chat)
 * Step 2: Automatically falls back to direct client-side Gemini if backend is offline or unreachable
 */
export async function askEduTrackAI(params: AskEduTrackAIParams): Promise<AskEduTrackAIResult> {
  const { prompt, course, files = [], history = [] } = params;

  if (!prompt || !prompt.trim()) {
    return {
      success: false,
      text: '',
      source: 'client-direct',
      error: 'Prompt cannot be empty.',
    };
  }

  const clientApiKey = (params.apiKey || getStoredGeminiApiKey())?.trim();

  // ══════════════════════════════════════════════════════════════
  // STEP 1: ATTEMPT BACKEND SERVER CALL
  // ══════════════════════════════════════════════════════════════
  const backendBaseUrl =
    (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_API_URL) ||
    'http://localhost:5000';
  const chatEndpoint = `${backendBaseUrl.replace(/\/+$/, '')}/api/ai/chat`;

  let backendFailed = false;

  try {
    const controller = new AbortController();
    // 6-second timeout for server responsiveness check before auto-fallback
    const timeout = setTimeout(() => controller.abort(), 6000);

    const backendResponse = await fetch(chatEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(clientApiKey ? { 'x-api-key': clientApiKey } : {}),
      },
      body: JSON.stringify({
        prompt: prompt.trim(),
        course,
        contextFiles: files,
        history,
        apiKey: clientApiKey,
      }),
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (backendResponse.ok) {
      const data = await backendResponse.json();
      if (data && data.success) {
        return {
          success: true,
          text: data.text || '',
          functionCall: data.functionCall,
          source: 'backend',
        };
      }
    } else {
      // Check if server returned a 500 error due to missing API key on both sides
      const errJson = await backendResponse.json().catch(() => ({}));
      if (backendResponse.status === 500 && errJson?.error?.includes('API key is missing')) {
        // Backend has no key, proceed to client fallback where user's key can be checked
        backendFailed = true;
      } else if (backendResponse.status === 400 || backendResponse.status === 500) {
        // If server is alive but reported specific Gemini error, we still attempt client fallback with user's key
        console.warn('[EduTrack AI] Backend server error:', errJson?.error);
        backendFailed = true;
      } else {
        backendFailed = true;
      }
    }
  } catch (backendErr: any) {
    // Network error, ERR_CONNECTION_REFUSED, or timeout
    console.warn(
      '[EduTrack AI] Backend server unreachable or timed out, executing direct client-side fallback:',
      backendErr?.message || backendErr
    );
    backendFailed = true;
  }

  // ══════════════════════════════════════════════════════════════
  // STEP 2: AUTO-FALLBACK TO DIRECT CLIENT-SIDE GEMINI
  // ══════════════════════════════════════════════════════════════
  if (backendFailed) {
    if (!clientApiKey) {
      return {
        success: false,
        text: '',
        source: 'client-direct',
        requiresKey: true,
        error:
          'Google Gemini API Key required. Please connect your free Google AI Studio key in Settings -> Gemini API Key.',
      };
    }

    return await callDirectClientGemini(params, clientApiKey);
  }

  return {
    success: false,
    text: '',
    source: 'backend',
    error: 'Unknown error occurred while contacting AI service.',
  };
}

export default askEduTrackAI;
