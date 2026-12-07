import {
  ClassNote,
  QuestionPaper,
  BankQuestion,
  Assignment,
  RevisionCard,
  ClassItem,
} from '../types';

export interface LinkedKnowledgeItems {
  tag: string;
  notes: ClassNote[];
  papers: QuestionPaper[];
  questions: BankQuestion[];
  assignments: Assignment[];
  revisionCards: RevisionCard[];
  classes: ClassItem[];
  relatedTags: string[];
}

/**
 * Find all entities across the entire app associated with a specific tag or topic keyword
 */
export function getLinkedKnowledgeForTag(
  tag: string,
  data: {
    notes: ClassNote[];
    questionPapers: QuestionPaper[];
    bankQuestions: BankQuestion[];
    assignments: Assignment[];
    revisionCards: RevisionCard[];
    classes: ClassItem[];
  }
): LinkedKnowledgeItems {
  const cleanTag = tag.trim().toLowerCase();
  const relatedTagsSet = new Set<string>();

  const matches = (text?: string, tagsList?: string[]): boolean => {
    if (!text && (!tagsList || tagsList.length === 0)) return false;
    if (tagsList && tagsList.some((t) => t.toLowerCase() === cleanTag || t.toLowerCase().includes(cleanTag))) {
      return true;
    }
    if (text && text.toLowerCase().includes(cleanTag)) {
      return true;
    }
    return false;
  };

  // 1. Matched Notes
  const matchedNotes = data.notes.filter((n) => {
    const isHit =
      matches(n.title, n.tags) ||
      matches(n.courseCode) ||
      matches(n.courseName) ||
      matches(n.content);
    if (isHit && n.tags) {
      n.tags.forEach((t) => {
        if (t.toLowerCase() !== cleanTag) relatedTagsSet.add(t);
      });
    }
    return isHit;
  });

  // 2. Matched Question Papers
  const matchedPapers = data.questionPapers.filter((p) => {
    return matches(p.title) || matches(p.courseCode) || matches(p.courseName) || matches(p.topics);
  });

  // 3. Matched Bank Questions
  const matchedQuestions = data.bankQuestions.filter((q) => {
    const isHit =
      matches(q.topic, q.tags) ||
      matches(q.questionText) ||
      matches(q.module) ||
      matches(q.courseCode);
    if (isHit && q.tags) {
      q.tags.forEach((t) => {
        if (t.toLowerCase() !== cleanTag) relatedTagsSet.add(t);
      });
    }
    return isHit;
  });

  // 4. Matched Assignments
  const matchedAssignments = data.assignments.filter((a) => {
    return matches(a.title) || matches(a.courseCode) || matches(a.notes);
  });

  // 5. Matched Revision Cards
  const matchedRevisionCards = data.revisionCards.filter((r) => {
    const isHit =
      matches(r.title, r.tags) ||
      matches(r.topic) ||
      matches(r.courseCode) ||
      matches(r.content);
    if (isHit && r.tags) {
      r.tags.forEach((t) => {
        if (t.toLowerCase() !== cleanTag) relatedTagsSet.add(t);
      });
    }
    return isHit;
  });

  // 6. Matched Classes
  const matchedClasses = data.classes.filter((c) => {
    return matches(c.title) || matches(c.code) || matches(c.notes);
  });

  return {
    tag,
    notes: matchedNotes,
    papers: matchedPapers,
    questions: matchedQuestions,
    assignments: matchedAssignments,
    revisionCards: matchedRevisionCards,
    classes: matchedClasses,
    relatedTags: Array.from(relatedTagsSet).slice(0, 8),
  };
}

/**
 * Gather all unique tags in the system
 */
export function getAllUniqueTags(data: {
  notes: ClassNote[];
  bankQuestions: BankQuestion[];
  revisionCards: RevisionCard[];
}): string[] {
  const set = new Set<string>();

  data.notes.forEach((n) => {
    n.tags?.forEach((t) => set.add(t.trim()));
  });

  data.bankQuestions.forEach((q) => {
    if (q.topic) set.add(q.topic.trim());
    q.tags?.forEach((t) => set.add(t.trim()));
  });

  data.revisionCards.forEach((r) => {
    if (r.topic) set.add(r.topic.trim());
    r.tags?.forEach((t) => set.add(t.trim()));
  });

  return Array.from(set).filter(Boolean).sort();
}
