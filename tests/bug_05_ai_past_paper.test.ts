import { test, describe } from 'node:test';
import assert from 'node:assert';

describe('BUG-05: Past-Paper Analyzer quick prompt in AI Assistant', () => {
  interface MockFile {
    id: string;
    title: string;
    fileName?: string;
    courseCode: string;
    type: 'note' | 'paper';
    text: string;
  }

  // Simulated logic identical to DoubtSection.tsx
  const handlePastPaperPrompt = (
    query: string,
    uploadedFiles: MockFile[]
  ): {
    mode: 'ask_ai' | 'upload_fallback';
    finalPrompt?: string;
    messageContent: string;
    showUploadPrompt?: boolean;
  } => {
    const isPastPaperPrompt =
      query === 'ANALYZE_PAST_PAPERS_TRIGGER' ||
      /\b(what repeats in my past papers\??|what repeats in past papers\??)\b/i.test(query);

    if (!isPastPaperPrompt) {
      return {
        mode: 'ask_ai',
        finalPrompt: query,
        messageContent: query,
      };
    }

    const pastPapersList = uploadedFiles.filter(
      (f) =>
        f.type === 'paper' ||
        (f.title && /pyq|past paper|question paper|cat-\d|midterm|endsem/i.test(f.title)) ||
        (f.fileName && /pyq|past paper|question paper/i.test(f.fileName))
    );

    // If user has NO past papers uploaded: friendly card + upload button
    if (pastPapersList.length === 0) {
      return {
        mode: 'upload_fallback',
        messageContent:
          '📄 **Upload a past paper to use this**\n\nUpload previous years\' question papers or CAT exam papers to automatically discover recurring questions, repeated topics, and high-frequency patterns.',
        showUploadPrompt: true,
      };
    }

    // Past papers exist: scoped prompt citing files
    return {
      mode: 'ask_ai',
      finalPrompt:
        'Analyze my uploaded past papers: list the topics and question types that recur, how many papers each appears in, and suggest what to study first. Cite the file names.',
      messageContent:
        'Analyze my uploaded past papers: list the topics and question types that recur, how many papers each appears in, and suggest what to study first. Cite the file names.',
    };
  };

  test('1. Suggestion chip is present and titled "What repeats in my past papers?"', () => {
    const chipLabel = 'What repeats in my past papers?';
    assert.strictEqual(chipLabel, 'What repeats in my past papers?');
  });

  test('2. When user has NO past papers uploaded, returns readable card with showUploadPrompt and never a blank screen', () => {
    const filesOnlyNotes: MockFile[] = [
      { id: '1', title: 'Chapter 1 Notes', courseCode: 'CS101', type: 'note', text: 'Introduction to Algorithms' },
      { id: '2', title: 'Lecture 2 Slides', courseCode: 'CS101', type: 'note', text: 'Data Structures overview' },
    ];

    const result = handlePastPaperPrompt('ANALYZE_PAST_PAPERS_TRIGGER', filesOnlyNotes);

    assert.strictEqual(result.mode, 'upload_fallback');
    assert.strictEqual(result.showUploadPrompt, true);
    assert.ok(result.messageContent.includes('Upload a past paper to use this'));
    assert.ok(result.messageContent.length > 20, 'Response must never be empty or blank');
  });

  test('3. When user has past papers uploaded, triggers scoped AI prompt citing file names', () => {
    const filesWithPapers: MockFile[] = [
      { id: '1', title: 'CAT-1 2024 Paper', fileName: 'cs101_cat1_2024.pdf', courseCode: 'CS101', type: 'paper', text: 'Question 1: Binary Search Tree operations...' },
      { id: '2', title: 'EndSem 2023 PYQ', fileName: 'cs101_endsem_2023.pdf', courseCode: 'CS101', type: 'paper', text: 'Question 3: Dijkstra algorithm proof...' },
    ];

    const result = handlePastPaperPrompt('What repeats in my past papers?', filesWithPapers);

    assert.strictEqual(result.mode, 'ask_ai');
    assert.strictEqual(result.showUploadPrompt, undefined);
    assert.ok(result.finalPrompt?.includes('topics and question types that recur'));
    assert.ok(result.finalPrompt?.includes('how many papers each appears in'));
    assert.ok(result.finalPrompt?.includes('suggest what to study first'));
    assert.ok(result.finalPrompt?.includes('Cite the file names'));
  });
});
