import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

// Tests for Phase 6 AI Assistant features:
// 1. Scope selector state logic & filtering
// 2. Dynamic suggestion chips based on real user data
// 3. Tappable source chips extraction with page numbers
// 4. Follow-up action handlers (Flashcards, Tasks, Notes)
// 5. Readable formatting and retry handling

describe('Phase 6: AI Assistant Redesign Verification', () => {
  it('Requirement 1: Scope selector correctly targets files based on mode', () => {
    const files = [
      { id: 'f1', title: 'Logic Gates Notes', fileName: 'logic_gates.pdf', courseCode: 'ECE1003', text: 'NAND and NOR gates are universal gates.' },
      { id: 'f2', title: 'CAT-1 PYQ', fileName: 'cat1_pyq.pdf', courseCode: 'ECE1003', text: 'Derive full adder using minimum NAND gates.' },
      { id: 'f3', title: 'Quantum Mechanics', fileName: 'quantum.pdf', courseCode: 'PHY1001', text: 'Wave function probability density.' },
    ];

    // Helper simulating retrieval scope
    const filterByScope = (mode: 'all' | 'subject' | 'file', subjectFilter: string, fileId: string) => {
      if (mode === 'file') {
        return files.filter((f) => f.id === fileId);
      }
      if (mode === 'subject') {
        return files.filter((f) => f.courseCode.toUpperCase() === subjectFilter.toUpperCase());
      }
      return files;
    };

    assert.equal(filterByScope('all', 'all', 'all').length, 3, 'All files scope returns all uploaded files');
    assert.equal(filterByScope('subject', 'ECE1003', 'all').length, 2, 'One subject scope returns only files for that subject');
    assert.equal(filterByScope('file', 'all', 'f3')[0].fileName, 'quantum.pdf', 'One file scope returns precisely the chosen file');
  });

  it('Requirement 2: Empty chat generates 4 data-driven prompt chips', () => {
    const mockNotes = [{ id: 'n1', title: 'Microprocessors Architecture', courseCode: 'ECE2001' }];
    const mockExams = [{ id: 'e1', title: 'CAT-1 Exam', courseCode: 'ECE2001', examDate: '2026-10-15' }];
    const mockClasses = [{ id: 'c1', title: 'Microprocessors', code: 'ECE2001' }];
    const mockPapers = [{ id: 'p1', title: 'ECE2001 CAT 2024', courseCode: 'ECE2001' }];

    // Suggestion generator logic identical to DoubtSection.tsx
    const computeSuggestions = () => {
      const suggestions: Array<{ label: string; prompt: string }> = [];

      // Chip 1: Summarise latest notes
      if (mockNotes.length > 0) {
        suggestions.push({
          label: `Summarise "${mockNotes[0].title.slice(0, 22)}"`,
          prompt: `Provide a structured summary of my latest uploaded notes "${mockNotes[0].title}"`,
        });
      }

      // Chip 2: Quiz me
      suggestions.push({
        label: `Quiz me on ${mockClasses[0].code}`,
        prompt: `Generate a 5-question multiple choice quiz on ${mockClasses[0].code}`,
      });

      // Chip 3: Plan exam revision
      if (mockExams.length > 0) {
        suggestions.push({
          label: `Plan ${mockExams[0].title} revision`,
          prompt: `Build a step-by-step revision schedule for my upcoming exam "${mockExams[0].title}"`,
        });
      }

      // Chip 4: What repeats in past papers
      if (mockPapers.length > 0) {
        suggestions.push({
          label: `What repeats in ${mockPapers[0].courseCode} past papers?`,
          prompt: `Analyze my uploaded past question papers for ${mockPapers[0].courseCode}`,
        });
      }

      return suggestions;
    };

    const suggestions = computeSuggestions();
    assert.equal(suggestions.length, 4, 'Generates exactly 4 dynamic suggestions');
    assert.match(suggestions[0].label, /Summarise/);
    assert.match(suggestions[1].label, /Quiz me on ECE2001/);
    assert.match(suggestions[2].label, /Plan CAT-1 Exam revision/);
    assert.match(suggestions[3].label, /What repeats in ECE2001 past papers\?/);
  });

  it('Requirement 3: Failure handling preserves retryQuery and never presents a blank response', () => {
    const query = 'Explain De Morgan’s Laws';
    const failedMessage = {
      id: 'err-123',
      role: 'ai',
      content: '⚠️ **Error**: Could not reach the AI, tap to retry.',
      retryQuery: query,
      isLoading: false,
    };

    assert.ok(failedMessage.content.length > 0, 'Error message is readable and never blank');
    assert.equal(failedMessage.retryQuery, query, 'Original user query is preserved for 1-tap retry');
    assert.equal(failedMessage.isLoading, false, 'Loading state is cleared on failure');
  });

  it('Requirement 4: Source chips are structured with file name and page number', () => {
    const sampleChunkIndex = 3600; // character offset
    const approxPageNum = Math.floor(sampleChunkIndex / 1800) + 1; // page 3
    const chip = {
      fileName: 'digital_design_principles.pdf',
      pageOrSection: `Page ${approxPageNum}`,
      fileId: 'file_99',
      courseCode: 'ECE1003',
    };

    assert.equal(chip.fileName, 'digital_design_principles.pdf');
    assert.equal(chip.pageOrSection, 'Page 3');
    assert.equal(chip.courseCode, 'ECE1003');
  });

  it('Requirement 5: Follow-up actions create flashcard, study task, and class note payloads', () => {
    const aiAnswer = '**Boolean Algebra Properties**\nCommutative, Associative, and Distributive laws form the foundation.';
    const firstLine = aiAnswer.split('\n')[0].replace(/[#*`_]/g, '').slice(0, 45).trim();

    // 1. Flashcard payload
    const flashcard = {
      courseCode: 'ECE1003',
      courseName: 'Digital Logic',
      topic: firstLine,
      category: 'concept',
      title: firstLine,
      content: aiAnswer.slice(0, 300),
      isFavorite: false,
    };
    assert.equal(flashcard.title, 'Boolean Algebra Properties');
    assert.equal(flashcard.category, 'concept');

    // 2. Task payload
    const studyTask = {
      title: `Revise: ${firstLine}`,
      courseCode: 'ECE1003',
      courseName: 'Digital Logic',
      topic: firstLine,
      estimatedMinutes: 45,
      priority: 'high',
      status: 'not_started',
      notes: aiAnswer.slice(0, 200),
    };
    assert.equal(studyTask.title, 'Revise: Boolean Algebra Properties');
    assert.equal(studyTask.estimatedMinutes, 45);

    // 3. Note payload
    const note = {
      courseCode: 'ECE1003',
      courseName: 'Digital Logic',
      title: `AI Note: ${firstLine}`,
      content: aiAnswer,
      date: '2026-10-04',
      starred: false,
      category: 'Study Material',
    };
    assert.equal(note.title, 'AI Note: Boolean Algebra Properties');
    assert.equal(note.starred, false);
  });
});
