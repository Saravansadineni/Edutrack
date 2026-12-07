import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Search, X, ArrowLeft, Book, Hash, FileText, FileBadge, 
  CheckSquare, Calendar, HelpCircle, Layers, BookOpen, BarChart3,
  Clock
} from 'lucide-react';
import { 
  ClassItem, Assignment, ExamItem, AttendanceSubject, ClassNote, 
  QuestionPaper, BankQuestion, RevisionCard, StudyTask, Mark, 
  SyllabusSubject, TabType 
} from '../types';

interface GlobalSearchViewProps {
  classes: ClassItem[];
  assignments: Assignment[];
  exams: ExamItem[];
  attendanceSubjects: AttendanceSubject[];
  notes: ClassNote[];
  questionPapers: QuestionPaper[];
  bankQuestions: BankQuestion[];
  revisionCards: RevisionCard[];
  studyTasks: StudyTask[];
  marks: Mark[];
  syllabus: SyllabusSubject[];
  onNavigate: (tab: TabType) => void;
  onOpenSubjectHub: (courseCode: string) => void;
  onOpenTopic: (tag: string) => void;
  onBack: () => void;
}

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

// Highlight helper component
const Highlight = ({ text, highlight }: { text: string; highlight: string }) => {
  if (!highlight || !text) {
    return <span>{text}</span>;
  }
  
  const h = highlight.trim();
  if (!h) {
    return <span>{text}</span>;
  }
  
  const escapedHighlight = h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escapedHighlight})`, 'gi');
  const parts = text.split(regex);
  
  return (
    <span>
      {parts.map((part, i) => 
        regex.test(part) ? (
          <span key={i} className="text-neu-accent font-semibold bg-klas-soft px-0.5 rounded">
            {part}
          </span>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </span>
  );
};

export const GlobalSearchView: React.FC<GlobalSearchViewProps> = ({
  classes,
  assignments,
  exams,
  notes,
  questionPapers,
  bankQuestions,
  revisionCards,
  studyTasks,
  marks,
  syllabus,
  onNavigate,
  onOpenSubjectHub,
  onOpenTopic,
  onBack
}) => {
  const [query, setQuery] = useState(() => {
    return sessionStorage.getItem('klas_active_search_query') || '';
  });
  const [activeFilter, setActiveFilter] = useState<string | null>(null);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('klas_recent_searches');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const debouncedQuery = useDebounce(query, 300);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    sessionStorage.setItem('klas_active_search_query', query);
  }, [query]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim() && !recentSearches.includes(query.trim())) {
      const updated = [query.trim(), ...recentSearches].slice(0, 5);
      setRecentSearches(updated);
      try {
        localStorage.setItem('klas_recent_searches', JSON.stringify(updated));
      } catch {}
    }
    inputRef.current?.blur();
  };

  const results = useMemo(() => {
    const q = debouncedQuery.toLowerCase().trim();
    if (!q) return { total: 0, groups: [], allGroups: [] };

    const groups: { title: string; icon: React.ReactNode; type: string; items: { id: string; title: string; subtitle: string; onClick: () => void }[] }[] = [];

    // Subjects
    const subjectMatches = classes.filter(c => 
      c.title.toLowerCase().includes(q) || 
      (c.code && c.code.toLowerCase().includes(q))
    ).map(c => ({
      id: c.id,
      title: c.title,
      subtitle: c.code || 'Course',
      onClick: () => onOpenSubjectHub(c.code || c.title)
    }));

    if (subjectMatches.length > 0) {
      groups.push({
        title: 'Subjects',
        icon: <Book size={16} className="text-neu-accent" />,
        type: 'subjects',
        items: subjectMatches
      });
    }

    // Topics (from syllabus)
    const topicMatches: { id: string; title: string; subtitle: string; onClick: () => void }[] = [];
    syllabus.forEach(sub => {
      sub.modules.forEach(mod => {
        if (mod.topics) {
          mod.topics.forEach(topicStr => {
            if (topicStr.toLowerCase().includes(q)) {
              topicMatches.push({
                id: `${sub.courseCode}-${mod.id}-${topicStr}`,
                title: topicStr,
                subtitle: `${sub.courseCode} · ${mod.title}`,
                onClick: () => onOpenTopic(topicStr)
              });
            }
          });
        }
      });
    });

    if (topicMatches.length > 0) {
      groups.push({
        title: 'Topics',
        icon: <Hash size={16} className="text-neu-accent" />,
        type: 'topics',
        items: topicMatches
      });
    }

    // Notes
    const noteMatches = notes.filter(n => 
      n.title.toLowerCase().includes(q) || 
      n.content.toLowerCase().includes(q) ||
      (n.tags && n.tags.some(t => t.toLowerCase().includes(q))) ||
      n.courseCode.toLowerCase().includes(q)
    ).map(n => ({
      id: n.id,
      title: n.title,
      subtitle: `${n.courseCode} · ${n.date || 'Note'}`,
      onClick: () => onNavigate('notes')
    }));

    if (noteMatches.length > 0) {
      groups.push({
        title: 'Notes',
        icon: <FileText size={16} className="text-neu-accent" />,
        type: 'notes',
        items: noteMatches
      });
    }

    // Question Papers
    const paperMatches = questionPapers.filter(p => 
      p.title.toLowerCase().includes(q) || 
      (p.fileName && p.fileName.toLowerCase().includes(q)) ||
      (p.topics && p.topics.toLowerCase().includes(q))
    ).map(p => ({
      id: p.id,
      title: p.title,
      subtitle: `${p.year} · ${p.examType}`,
      onClick: () => onNavigate('notes')
    }));

    if (paperMatches.length > 0) {
      groups.push({
        title: 'Papers',
        icon: <FileBadge size={16} className="text-neu-accent" />,
        type: 'papers',
        items: paperMatches
      });
    }

    // Assignments
    const assignmentMatches = assignments.filter(a => 
      a.title.toLowerCase().includes(q) || 
      a.courseCode.toLowerCase().includes(q) ||
      (a.notes && a.notes.toLowerCase().includes(q))
    ).map(a => ({
      id: a.id,
      title: a.title,
      subtitle: `${a.courseCode} · Due: ${new Date(a.dueDate).toLocaleDateString()}`,
      onClick: () => onNavigate('tasks')
    }));

    if (assignmentMatches.length > 0) {
      groups.push({
        title: 'Assignments',
        icon: <CheckSquare size={16} className="text-neu-accent" />,
        type: 'assignments',
        items: assignmentMatches
      });
    }

    // Exams
    const examMatches = exams.filter(e => 
      e.title.toLowerCase().includes(q) || 
      e.courseCode.toLowerCase().includes(q) ||
      (e.syllabusCovered && e.syllabusCovered.toLowerCase().includes(q))
    ).map(e => ({
      id: e.id,
      title: e.title,
      subtitle: `${e.courseCode} · ${new Date(e.examDate).toLocaleDateString()}`,
      onClick: () => onNavigate('exams')
    }));

    if (examMatches.length > 0) {
      groups.push({
        title: 'Exams',
        icon: <Calendar size={16} className="text-neu-accent" />,
        type: 'exams',
        items: examMatches
      });
    }

    // Bank Questions
    const questionMatches = bankQuestions.filter(bq => 
      bq.questionText.toLowerCase().includes(q) || 
      bq.topic.toLowerCase().includes(q) ||
      bq.module.toLowerCase().includes(q) ||
      bq.courseCode.toLowerCase().includes(q)
    ).map(bq => ({
      id: bq.id,
      title: bq.questionText.length > 80 ? bq.questionText.slice(0, 80) + '...' : bq.questionText,
      subtitle: `${bq.courseCode} · ${bq.topic} (${bq.marks || 0} marks)`,
      onClick: () => onNavigate('questions')
    }));

    if (questionMatches.length > 0) {
      groups.push({
        title: 'Questions',
        icon: <HelpCircle size={16} className="text-neu-accent" />,
        type: 'questions',
        items: questionMatches
      });
    }

    // Revision Cards
    const cardMatches = revisionCards.filter(c => 
      c.title.toLowerCase().includes(q) ||
      c.content.toLowerCase().includes(q) ||
      c.topic.toLowerCase().includes(q) ||
      c.courseCode.toLowerCase().includes(q)
    ).map(c => ({
      id: c.id,
      title: c.title,
      subtitle: `${c.courseCode} · ${c.topic} (${c.category})`,
      onClick: () => onNavigate('revision')
    }));

    if (cardMatches.length > 0) {
      groups.push({
        title: 'Revision Cards',
        icon: <Layers size={16} className="text-neu-accent" />,
        type: 'cards',
        items: cardMatches
      });
    }

    // Study Tasks
    const taskMatches = studyTasks.filter(t => 
      t.title.toLowerCase().includes(q) ||
      (t.topic && t.topic.toLowerCase().includes(q)) ||
      t.courseCode.toLowerCase().includes(q)
    ).map(t => ({
      id: t.id,
      title: t.title,
      subtitle: `${t.courseCode} · ${t.status}`,
      onClick: () => onNavigate('study')
    }));

    if (taskMatches.length > 0) {
      groups.push({
        title: 'Study Tasks',
        icon: <BookOpen size={16} className="text-neu-accent" />,
        type: 'tasks',
        items: taskMatches
      });
    }

    // Marks
    const markMatches = marks.filter(m => 
      m.assessmentName.toLowerCase().includes(q) ||
      m.courseCode.toLowerCase().includes(q)
    ).map(m => ({
      id: m.id,
      title: m.assessmentName,
      subtitle: `${m.courseCode} · Score: ${m.marksObtained}/${m.totalMarks}`,
      onClick: () => onNavigate('marks')
    }));

    if (markMatches.length > 0) {
      groups.push({
        title: 'Marks',
        icon: <BarChart3 size={16} className="text-neu-accent" />,
        type: 'marks',
        items: markMatches
      });
    }

    let filteredGroups = groups;
    if (activeFilter) {
      filteredGroups = groups.filter(g => g.type === activeFilter);
    }

    const total = filteredGroups.reduce((acc, g) => acc + g.items.length, 0);

    return { total, groups: filteredGroups, allGroups: groups };
  }, [
    debouncedQuery, classes, assignments, exams, notes, 
    questionPapers, bankQuestions, revisionCards, studyTasks, 
    marks, syllabus, activeFilter, onOpenSubjectHub, onOpenTopic, onNavigate
  ]);

  return (
    <div className="flex flex-col gap-4 pb-12 font-sans">
      {/* Header & Search Bar */}
      <div className="flex items-center gap-2">
        <button 
          onClick={onBack}
          className="p-2 -ml-2 rounded-xl text-neu-muted hover:text-neu-text hover:bg-neu-surface transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <form onSubmit={handleSearchSubmit} className="flex-1 relative">
          <Search className="w-4 h-4 text-neu-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveFilter(null);
            }}
            placeholder="Search subjects, topics, notes, PYQs..."
            className="w-full bg-neu-secondary border border-neu-divider rounded-2xl pl-10 pr-9 py-2.5 text-xs text-neu-text focus:outline-none focus:border-neu-accent"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setActiveFilter(null);
                inputRef.current?.focus();
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-neu-muted hover:text-neu-text cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </form>
      </div>

      {/* Filter Chips if results exist */}
      {results.allGroups.length > 1 && (
        <div className="chips">
          <button
            onClick={() => setActiveFilter(null)}
            className={`chip ${activeFilter === null ? 'on' : ''}`}
          >
            All ({results.allGroups.reduce((acc, g) => acc + g.items.length, 0)})
          </button>
          {results.allGroups.map(g => (
            <button
              key={g.type}
              onClick={() => setActiveFilter(activeFilter === g.type ? null : g.type)}
              className={`chip ${activeFilter === g.type ? 'on' : ''}`}
            >
              {g.title} ({g.items.length})
            </button>
          ))}
        </div>
      )}

      {/* Recent Searches (when query is empty) */}
      {!query.trim() && (
        <div className="space-y-4">
          {recentSearches.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-2 text-xs font-semibold uppercase tracking-wider text-neu-muted px-1">
                <Clock className="w-3.5 h-3.5" />
                <span>Recent Searches</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {recentSearches.map(term => (
                  <button
                    key={term}
                    onClick={() => setQuery(term)}
                    className="px-3 py-1.5 bg-neu-surface border border-neu-divider rounded-xl text-xs text-neu-text hover:border-neu-accent/50 cursor-pointer"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="card p-6 text-center space-y-2">
            <Search className="w-8 h-8 text-neu-muted mx-auto opacity-30" />
            <p className="text-xs text-neu-muted font-medium">Type anything to search across EduTrack</p>
            <p className="text-[11px] text-neu-muted opacity-70">
              Subjects · Topics · Lecture Notes · Question Papers · PYQs · Flashcards · Assignments · Exams · Marks
            </p>
          </div>
        </div>
      )}

      {/* Results List */}
      {query.trim() && (
        <div className="space-y-4">
          {results.total === 0 && (
            <div className="card p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-neu-text">No results for &ldquo;{query}&rdquo;</p>
              <p className="text-xs text-neu-muted">Try searching with course codes, topics, or question keywords</p>
            </div>
          )}

          {results.groups.map(group => (
            <div key={group.type} className="space-y-2">
              <div className="flex items-center gap-2 px-1 text-xs font-semibold uppercase tracking-wider text-neu-muted">
                {group.icon}
                <span>{group.title} ({group.items.length})</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {group.items.map(item => (
                  <div
                    key={item.id}
                    onClick={item.onClick}
                    className="p-3 rounded-xl bg-neu-surface border border-neu-divider hover:border-neu-accent/40 active:scale-[0.99] transition-all cursor-pointer"
                  >
                    <p className="text-xs font-semibold text-neu-text">
                      <Highlight text={item.title} highlight={debouncedQuery} />
                    </p>
                    <p className="text-[11px] text-neu-muted mt-0.5">
                      <Highlight text={item.subtitle} highlight={debouncedQuery} />
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
