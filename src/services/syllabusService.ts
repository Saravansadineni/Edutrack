/**
 * Syllabus Extraction and Module Parsing Service
 * Parses raw text or PDF content into structured SyllabusSubject and SyllabusModule items.
 */

import { SyllabusModule, SyllabusSubject } from '../types';
import { generateWithGemini } from './geminiService';

/**
 * Heuristic fallback parser that parses raw syllabus text into units/modules and topics
 */
export function parseSyllabusLocally(rawText: string, defaultSubjectTitle = 'Course'): SyllabusModule[] {
  const lines = rawText.split('\n').map((l) => l.trim()).filter(Boolean);
  const modules: SyllabusModule[] = [];
  let currentModule: SyllabusModule | null = null;

  const unitRegex = /^(?:unit|module|chapter|part|section)[\s_.:-]*([0-9ivx]+)?[:\s.-]*(.*)$/i;

  for (const line of lines) {
    const match = line.match(unitRegex);
    if (match) {
      if (currentModule && currentModule.topics && currentModule.topics.length > 0) {
        modules.push(currentModule);
      }
      const num = match[1] || `${modules.length + 1}`;
      const titleText = match[2] || `Unit ${num}`;
      currentModule = {
        id: `mod-${Date.now()}-${modules.length}`,
        title: `Module ${num}: ${titleText.charAt(0).toUpperCase() + titleText.slice(1)}`,
        completed: false,
        topics: [],
      };
    } else if (currentModule) {
      // Split subtopics by comma, semicolon, or bullets
      const subtopics = line
        .split(/[,;•\t]+/)
        .map((s) => s.replace(/^[-*•\d.)\s]+/, '').trim())
        .filter((s) => s.length > 2 && s.length < 80);

      if (subtopics.length > 0) {
        currentModule.topics = [...(currentModule.topics || []), ...subtopics];
      }
    }
  }

  if (currentModule && currentModule.topics && currentModule.topics.length > 0) {
    modules.push(currentModule);
  }

  // If local parsing couldn't find unit markers, split into 4-5 default modules
  if (modules.length === 0) {
    const sentences = rawText
      .split(/[.\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 5 && s.length < 100);

    const chunkSize = Math.max(2, Math.ceil(sentences.length / 4));
    for (let i = 0; i < Math.min(5, Math.ceil(sentences.length / chunkSize)); i++) {
      const chunk = sentences.slice(i * chunkSize, (i + 1) * chunkSize);
      modules.push({
        id: `mod-${Date.now()}-${i}`,
        title: `Module ${i + 1}: ${defaultSubjectTitle} Part ${i + 1}`,
        completed: false,
        topics: chunk.length > 0 ? chunk : ['Fundamentals', 'Key Principles'],
      });
    }
  }

  return modules.length > 0
    ? modules
    : [
        {
          id: `mod-${Date.now()}-1`,
          title: 'Module 1: Foundations & Core Concepts',
          completed: false,
          topics: ['Introduction', 'Core Architecture', 'Key Terminology'],
        },
        {
          id: `mod-${Date.now()}-2`,
          title: 'Module 2: Advanced Topics & Applications',
          completed: false,
          topics: ['Implementation', 'Analysis & Techniques', 'Case Studies'],
        },
      ];
}

export interface SyllabusExtractionResult {
  modules: SyllabusModule[];
  confidence: 'high' | 'medium' | 'uncertain';
  method: 'ai_multimodal' | 'ai_text' | 'local_rules' | 'fallback_chunking';
  message?: string;
}

/**
 * Deduplicates topics ignoring case and whitespace
 */
export function deduplicateTopics(topics: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of topics) {
    const clean = t.trim();
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      out.push(clean);
    }
  }
  return out;
}

/**
 * Merges new syllabus modules into existing modules without duplicating subjects or topics
 */
export function mergeSyllabusModules(
  existingModules: SyllabusModule[],
  newModules: SyllabusModule[]
): SyllabusModule[] {
  const result: SyllabusModule[] = existingModules.map((m) => ({
    ...m,
    topics: [...(m.topics || [])],
  }));

  for (const newMod of newModules) {
    const normNewTitle = newMod.title.toLowerCase().replace(/[^a-z0-9]/g, '');
    const match = result.find((m) => {
      const normExisting = m.title.toLowerCase().replace(/[^a-z0-9]/g, '');
      return (
        normExisting === normNewTitle ||
        (normExisting.startsWith('module') &&
          normNewTitle.startsWith('module') &&
          normExisting.slice(0, 7) === normNewTitle.slice(0, 7)) ||
        (normExisting.startsWith('unit') &&
          normNewTitle.startsWith('unit') &&
          normExisting.slice(0, 5) === normNewTitle.slice(0, 5))
      );
    });

    if (match) {
      match.topics = deduplicateTopics([...(match.topics || []), ...(newMod.topics || [])]);
    } else {
      result.push({
        ...newMod,
        id: `mod-${Date.now()}-${result.length}`,
        topics: deduplicateTopics(newMod.topics || []),
      });
    }
  }

  return result;
}

/**
 * Extracts and structures syllabus modules from text or file content.
 * Uses Gemini AI (multimodal or text) if apiKey is present, with instant local heuristic fallback.
 */
export async function extractSyllabusModules(
  rawContent: string,
  subjectName: string,
  courseCode: string,
  apiKey?: string,
  fileData?: { mimeType: string; base64: string }
): Promise<SyllabusExtractionResult> {
  const cleanKey = apiKey ? apiKey.trim() : '';

  // 1. Multimodal AI Extraction (PDF or Image)
  if (cleanKey && fileData && fileData.base64) {
    try {
      const prompt = `You are an expert academic curriculum parser for university courses.
Read the attached syllabus document/image for the course "${subjectName}" (Code: ${courseCode}).
Identify every Unit, Module, Chapter, or Topic section in the syllabus and extract its title and all subtopics/key concepts.

Output ONLY valid JSON in this exact structure without markdown backticks:
[
  {
    "title": "Module 1: Title of Unit",
    "topics": ["Topic 1", "Topic 2", "Topic 3"]
  }
]`;

      const aiResponse = await generateWithGemini(cleanKey, {
        prompt,
        inlineData: [{ mimeType: fileData.mimeType, data: fileData.base64 }],
        temperature: 0.1,
        maxOutputTokens: 2500,
        responseMimeType: 'application/json',
      });

      const cleanJson = aiResponse.replace(/^```json/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(cleanJson);

      if (Array.isArray(parsed) && parsed.length > 0) {
        const modules: SyllabusModule[] = parsed.map((m: any, index: number) => ({
          id: `mod-${Date.now()}-${index}`,
          title: String(m.title || `Module ${index + 1}`),
          completed: false,
          topics: deduplicateTopics(Array.isArray(m.topics) ? m.topics.map(String) : []),
        }));
        return {
          modules,
          confidence: 'high',
          method: 'ai_multimodal',
        };
      }
    } catch (err) {
      console.warn('[EduTrack Syllabus] Multimodal extraction failed, falling back:', err);
    }
  }

  // 2. Text-based AI Extraction
  if (cleanKey && rawContent.length > 20 && !rawContent.startsWith('[Attached Document:')) {
    try {
      const prompt = `You are an academic curriculum parser for university courses.
Given the following syllabus text for "${subjectName}" (${courseCode}), extract and organize the syllabus into a list of modules/units with their specific subtopics.

Syllabus Text:
${rawContent.slice(0, 10000)}

Output ONLY valid JSON in this exact structure without markdown backticks:
[
  {
    "title": "Module 1: Title of Unit",
    "topics": ["Topic 1", "Topic 2", "Topic 3"]
  }
]`;

      const aiResponse = await generateWithGemini(cleanKey, {
        prompt,
        temperature: 0.1,
        maxOutputTokens: 2000,
        responseMimeType: 'application/json',
      });

      const cleanJson = aiResponse.replace(/^```json/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(cleanJson);

      if (Array.isArray(parsed) && parsed.length > 0) {
        const modules: SyllabusModule[] = parsed.map((m: any, index: number) => ({
          id: `mod-${Date.now()}-${index}`,
          title: String(m.title || `Module ${index + 1}`),
          completed: false,
          topics: deduplicateTopics(Array.isArray(m.topics) ? m.topics.map(String) : []),
        }));
        return {
          modules,
          confidence: 'high',
          method: 'ai_text',
        };
      }
    } catch (err) {
      console.warn('[EduTrack Syllabus] Gemini text extraction failed, using local parser:', err);
    }
  }

  // 3. Local Heuristic Parser
  const localModules = parseSyllabusLocally(rawContent, subjectName);
  const hasUnitHeading = /^(?:unit|module|chapter|part|section)/im.test(rawContent);

  return {
    modules: localModules,
    confidence: hasUnitHeading ? 'medium' : 'uncertain',
    method: hasUnitHeading ? 'local_rules' : 'fallback_chunking',
    message: hasUnitHeading
      ? 'Extracted using local curriculum rules.'
      : 'We could not detect clear unit headings. Please review the topics below and make any necessary adjustments.',
  };
}
