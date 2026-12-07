import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Enable CORS for frontend web client & mobile webview
app.use(
  cors({
    origin: '*',
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-api-key'],
  })
);

app.use(express.json({ limit: '10mb' }));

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

/**
 * Health check route
 * GET /api/health
 */
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', server: 'EduTrack API' });
});

/**
 * AI Chat route
 * POST /api/ai/chat
 * Body: { prompt, course, contextText, contextFiles, history, userApiKey, apiKey }
 */
app.post('/api/ai/chat', async (req, res) => {
  try {
    const {
      prompt,
      course,
      contextText,
      contextFiles,
      history,
      userApiKey,
      apiKey,
    } = req.body || {};

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({
        success: false,
        error: 'Prompt is required and cannot be empty.',
      });
    }

    // Determine effective API key: server env variable takes precedence, then userApiKey / apiKey
    const effectiveApiKey = (
      process.env.GEMINI_API_KEY ||
      userApiKey ||
      apiKey ||
      req.headers['x-api-key'] ||
      (req.headers.authorization ? req.headers.authorization.replace(/^Bearer\s+/i, '') : '')
    )?.trim();

    if (!effectiveApiKey) {
      return res.status(500).json({
        success: false,
        error:
          'Google Gemini API key is missing. Set GEMINI_API_KEY on the server or provide userApiKey in the request body.',
      });
    }

    // Grounding Context Assembly
    let academicContext = '';
    if (course) {
      academicContext += `Focus Course/Subject: ${course}\n`;
    }

    if (contextText && typeof contextText === 'string') {
      academicContext += `Additional Course Context:\n${contextText}\n\n`;
    }

    if (Array.isArray(contextFiles) && contextFiles.length > 0) {
      academicContext += 'Uploaded Academic Materials & Notes Excerpts:\n';
      contextFiles.forEach((file, index) => {
        const title = file.title || file.fileName || `Document ${index + 1}`;
        const code = file.courseCode ? ` [${file.courseCode}]` : '';
        const text = file.text || file.content || file.extractedText || '';
        if (text) {
          academicContext += `--- Document ${index + 1}: ${title}${code} ---\n${text.slice(0, 6000)}\n\n`;
        }
      });
    }

    const systemInstruction = `You are the EduTrack Campus Academic Assistant, an intelligent and supportive university study companion for students.
Your mission:
1. Help the student understand coursework, clarify academic doubts, prepare for exams (CAT 1, CAT 2, FAT, Lab exams), and organize their schedule.
2. Ground your answers strictly in the student's timetable and course notes whenever provided.
3. You have direct access to functional tools to mutate the app's state:
   - When the user asks to add or create a task, assignment, or study goal (e.g. "Add a task: Submit Chemistry Assignment by Friday 5 PM (45m)", "Schedule CAT-1 Calculus revision tonight from 8 to 9 PM"), CALL \`createTask\`.
   - When the user mentions an extra class, lab, or rescheduling (e.g. "I have an extra lab for ECE1003 tomorrow from 2 PM to 4 PM in room 309-AB-1", "Reschedule my 12 PM CSE1012 class to 1:00 PM today"), CALL \`addTimetableSlot\`.
   - When the user says they completed or finished a task (e.g. "Mark my Chemistry revision task as done"), CALL \`updateTaskStatus\`.
4. Keep answers concise, clear, and structured.

STUDENT ACADEMIC CONTEXT:
${academicContext || 'No specific course documents attached.'}`;

    // Format conversation history for Google Gemini
    const contents = [];
    if (Array.isArray(history) && history.length > 0) {
      const recentHistory = history.slice(-10);
      recentHistory.forEach((msg) => {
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

    // Append current user prompt
    contents.push({
      role: 'user',
      parts: [{ text: prompt.trim() }],
    });

    const geminiPayload = {
      systemInstruction: {
        parts: [{ text: systemInstruction }],
      },
      contents,
      tools: GEMINI_TOOLS,
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 2048,
      },
    };

    const targetModel = 'gemini-1.5-flash';
    const geminiEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent?key=${effectiveApiKey}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 35000);

    const geminiResponse = await fetch(geminiEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(geminiPayload),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!geminiResponse.ok) {
      const errorData = await geminiResponse.json().catch(() => ({}));
      const errorMsg =
        errorData?.error?.message ||
        `Gemini API returned status ${geminiResponse.status}: ${geminiResponse.statusText}`;

      console.error(`[EduTrack Server] Gemini API error (${geminiResponse.status}):`, errorMsg);

      let clientMessage = errorMsg;
      if (
        geminiResponse.status === 400 &&
        (errorMsg.includes('API_KEY_INVALID') || errorMsg.includes('API key not valid'))
      ) {
        clientMessage = 'The provided Google Gemini API key is invalid. Please verify your key in Settings.';
      } else if (geminiResponse.status === 429 || errorMsg.includes('RESOURCE_EXHAUSTED')) {
        clientMessage = 'Gemini quota or rate limit exceeded. Please wait a moment before trying again.';
      }

      return res.status(500).json({
        success: false,
        error: clientMessage,
        details: errorMsg,
      });
    }

    const data = await geminiResponse.json();
    const firstCandidate = data?.candidates?.[0];
    const candidateParts = firstCandidate?.content?.parts || [];

    // Extract functionCall if Gemini decided to invoke a tool
    const functionCallPart = candidateParts.find((part) => part.functionCall);
    const functionCall = functionCallPart ? functionCallPart.functionCall : undefined;

    // Extract text content if present
    const textPart = candidateParts.find((part) => part.text);
    const replyText = textPart?.text || (functionCall ? '' : 'Action completed.');

    return res.json({
      success: true,
      text: replyText,
      functionCall,
    });
  } catch (err) {
    console.error('[EduTrack Server] AI Chat Handler Exception:', err);
    const isTimeout = err.name === 'AbortError';
    return res.status(500).json({
      success: false,
      error: isTimeout
        ? 'Gemini request timed out after 35 seconds. Please try again.'
        : err.message || 'Internal server error while communicating with Gemini API.',
    });
  }
});

// Start Express server only if run directly (and not during tests)
let server = null;
const isTestEnv =
  process.env.NODE_ENV === 'test' ||
  process.argv.some((arg) => arg.includes('test')) ||
  process.env.npm_lifecycle_event === 'test';

if (!isTestEnv) {
  server = app.listen(PORT, () => {
    console.log(`[EduTrack Server] Listening on port ${PORT}`);
    console.log(`[EduTrack Server] Health check: http://localhost:${PORT}/api/health`);
    console.log(`[EduTrack Server] AI Chat endpoint: http://localhost:${PORT}/api/ai/chat`);
  });
}

export { app, server };
export default app;
