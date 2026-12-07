import React, { useState, useMemo } from 'react';
import { 
  ExamItem, ClassItem, SyllabusSubject, BankQuestion, RevisionCard, 
  ClassNote, StudyTask, TabType 
} from '../types';
import { 
  Calendar, Clock, Plus, Trash2, ChevronDown, ChevronUp, 
  ArrowLeft, BookOpen, Layers, HelpCircle, FileText, Sparkles, MapPin, Check
} from 'lucide-react';
import { EduModal } from './ui/EduModal';
import { EduInput } from './ui/EduInput';
import { EduSelect } from './ui/EduSelect';

interface ExamPlannerViewProps {
  exams: ExamItem[];
  classes: ClassItem[];
  syllabus: SyllabusSubject[];
  bankQuestions: BankQuestion[];
  revisionCards: RevisionCard[];
  notes: ClassNote[];
  studyTasks: StudyTask[];
  onAddExam: (exam: Omit<ExamItem, 'id'>) => void;
  onDeleteExam: (id: string) => void;
  onAddStudyTask: (task: Omit<StudyTask, 'id'>) => void;
  onNavigate: (tab: TabType) => void;
  onOpenSubjectHub: (courseCode: string) => void;
  onBack: () => void;
}

export const ExamPlannerView: React.FC<ExamPlannerViewProps> = ({
  exams,
  classes,
  syllabus,
  bankQuestions,
  revisionCards,
  notes,
  onAddExam,
  onDeleteExam,
  onAddStudyTask,
  onOpenSubjectHub,
  onBack
}) => {
  const [filter, setFilter] = useState<string>('upcoming');
  const [expandedExamId, setExpandedExamId] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Form State
  const [title, setTitle] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [examDate, setExamDate] = useState('');
  const [room, setRoom] = useState('');
  const [syllabusCovered, setSyllabusCovered] = useState('');
  const [weight, setWeight] = useState('');

  const now = new Date();

  // Unique subjects from classes
  const uniqueSubjects = useMemo(() => {
    const map = new Map<string, string>();
    classes.forEach(c => {
      const code = c.code || c.title;
      map.set(code, c.title);
    });
    return Array.from(map.entries()).map(([code, name]) => ({ code, name }));
  }, [classes]);

  // Sorted and filtered exams
  const filteredExams = useMemo(() => {
    return exams
      .filter(e => {
        const date = new Date(e.examDate);
        if (filter === 'upcoming') return date >= now;
        if (filter === 'past') return date < now;
        return e.courseCode === filter;
      })
      .sort((a, b) => new Date(a.examDate).getTime() - new Date(b.examDate).getTime());
  }, [exams, filter, now]);

  const handleAddExamSubmit = () => {
    if (!title.trim() || !courseCode || !examDate) return;

    onAddExam({
      title: title.trim(),
      courseCode,
      examDate,
      room: room.trim() || 'Exam Hall',
      syllabusCovered: syllabusCovered.trim(),
      weight: weight.trim() || undefined
    });

    setIsAddModalOpen(false);
    setTitle('');
    setCourseCode('');
    setExamDate('');
    setRoom('');
    setSyllabusCovered('');
    setWeight('');
  };

  // Generate study tasks from uncovered syllabus topics
  const handleGenerateStudyPlan = (exam: ExamItem) => {
    const subSyllabus = syllabus.find(s => s.courseCode === exam.courseCode);
    if (!subSyllabus) return;

    let createdCount = 0;
    subSyllabus.modules.forEach(mod => {
      if (!mod.completed && mod.topics) {
        mod.topics.slice(0, 2).forEach(topic => {
          onAddStudyTask({
            title: `Review ${topic} for ${exam.title}`,
            courseCode: exam.courseCode,
            courseName: exam.courseCode,
            topic,
            estimatedMinutes: 45,
            priority: 'high',
            status: 'not_started',
            relatedExamId: exam.id,
            dueDate: exam.examDate.split('T')[0],
            notes: `Auto-generated study plan from module: ${mod.title}`,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          });
          createdCount++;
        });
      }
    });

    if (createdCount > 0) {
      alert(`Created ${createdCount} study tasks for ${exam.title}!`);
    } else {
      alert('All syllabus modules are marked completed or no modules found.');
    }
  };

  return (
    <div className="flex flex-col gap-4 pb-12 font-sans">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="p-2 -ml-2 rounded-xl text-neu-muted hover:text-neu-text hover:bg-neu-surface transition-colors cursor-pointer">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-neu-text">Exam Planner</h1>
            <p className="text-xs text-neu-muted">Syllabus tracking & exam countdowns</p>
          </div>
        </div>
        <button
          onClick={() => setIsAddModalOpen(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-klas text-neu-bg rounded-xl text-xs font-semibold shadow-neu-btn active:scale-95 transition-all cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Exam</span>
        </button>
      </div>

      {/* Filter Chips */}
      <div className="chips">
        <button
          onClick={() => setFilter('upcoming')}
          className={`chip ${filter === 'upcoming' ? 'on' : ''}`}
        >
          Upcoming ({exams.filter(e => new Date(e.examDate) >= now).length})
        </button>
        <button
          onClick={() => setFilter('past')}
          className={`chip ${filter === 'past' ? 'on' : ''}`}
        >
          Past ({exams.filter(e => new Date(e.examDate) < now).length})
        </button>
        {uniqueSubjects.map(s => (
          <button
            key={s.code}
            onClick={() => setFilter(s.code)}
            className={`chip ${filter === s.code ? 'on' : ''}`}
          >
            {s.code}
          </button>
        ))}
      </div>

      {/* Exam List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filteredExams.map(exam => {
          const isExpanded = expandedExamId === exam.id;
          const examDateObj = new Date(exam.examDate);
          const diffTime = examDateObj.getTime() - now.getTime();
          const daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
          const isPast = daysRemaining < 0;

          // Count related resources
          const relatedNotes = notes.filter(n => n.courseCode === exam.courseCode).length;
          const relatedPYQs = bankQuestions.filter(q => q.courseCode === exam.courseCode).length;
          const relatedCards = revisionCards.filter(c => c.courseCode === exam.courseCode).length;
          const subSyllabus = syllabus.find(s => s.courseCode === exam.courseCode);

          return (
            <div key={exam.id} className="card p-0 overflow-hidden mb-0">
              <div 
                className="p-4 flex items-center justify-between cursor-pointer"
                onClick={() => setExpandedExamId(isExpanded ? null : exam.id)}
              >
                <div className="flex-1 min-w-0 pr-3">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-xs text-neu-accent font-semibold">{exam.courseCode}</span>
                    {exam.weight && <span className="pill ok text-[10px]">{exam.weight}</span>}
                  </div>
                  <h3 className="text-sm font-bold text-neu-text truncate">{exam.title}</h3>
                  <div className="flex items-center gap-3 mt-1.5 text-xs text-neu-muted">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {examDateObj.toLocaleDateString(undefined, { month: 'short', day: 'numeric', weekday: 'short' })}
                    </span>
                    {exam.room && (
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" /> {exam.room}
                      </span>
                    )}
                  </div>
                </div>

                {/* Countdown Badge */}
                <div className="flex flex-col items-center justify-center shrink-0">
                  {!isPast ? (
                    <div className={`w-12 h-12 rounded-2xl flex flex-col items-center justify-center border ${
                      daysRemaining <= 3 ? 'border-neu-error text-neu-error bg-neu-error/10' :
                      daysRemaining <= 7 ? 'border-amber-400 text-amber-400 bg-amber-400/10' :
                      'border-neu-accent text-neu-accent bg-klas-soft'
                    }`}>
                      <span className="text-base font-bold leading-none">{daysRemaining}</span>
                      <span className="text-[9px] uppercase font-bold">Days</span>
                    </div>
                  ) : (
                    <span className="pill ok text-xs">Completed</span>
                  )}
                </div>
              </div>

              {/* Expanded Exam Details */}
              {isExpanded && (
                <div className="p-4 bg-neu-secondary/40 border-t border-neu-divider space-y-3">
                  {/* Syllabus Section */}
                  {subSyllabus && subSyllabus.modules.length > 0 ? (
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wider text-neu-muted block mb-2">
                        Syllabus Checklist
                      </span>
                      <div className="space-y-1.5">
                        {subSyllabus.modules.map(mod => (
                          <div key={mod.id} className="flex items-center gap-2 text-xs">
                            <span className={`w-4 h-4 rounded-md flex items-center justify-center ${
                              mod.completed ? 'bg-neu-success text-white' : 'border border-neu-divider bg-neu-surface'
                            }`}>
                              {mod.completed && <Check className="w-3 h-3" />}
                            </span>
                            <span className={mod.completed ? 'line-through text-neu-muted' : 'text-neu-text'}>
                              {mod.title}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : exam.syllabusCovered ? (
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wider text-neu-muted block mb-1">
                        Syllabus Topics
                      </span>
                      <p className="text-xs text-neu-text">{exam.syllabusCovered}</p>
                    </div>
                  ) : null}

                  {/* Related Resources Grid */}
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-neu-muted block mb-2">
                      Available Resources
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="p-2 rounded-xl bg-neu-bg border border-neu-divider text-center">
                        <p className="text-sm font-bold text-neu-text">{relatedNotes}</p>
                        <p className="text-[10px] text-neu-muted">Notes</p>
                      </div>
                      <div className="p-2 rounded-xl bg-neu-bg border border-neu-divider text-center">
                        <p className="text-sm font-bold text-neu-text">{relatedPYQs}</p>
                        <p className="text-[10px] text-neu-muted">PYQs</p>
                      </div>
                      <div className="p-2 rounded-xl bg-neu-bg border border-neu-divider text-center">
                        <p className="text-sm font-bold text-neu-text">{relatedCards}</p>
                        <p className="text-[10px] text-neu-muted">Flashcards</p>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2 pt-1">
                    {subSyllabus && !isPast && (
                      <button
                        onClick={() => handleGenerateStudyPlan(exam)}
                        className="flex-1 py-2 bg-klas-soft text-neu-accent rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Generate Study Plan</span>
                      </button>
                    )}
                    <button
                      onClick={() => onOpenSubjectHub(exam.courseCode)}
                      className="flex-1 py-2 bg-neu-surface border border-neu-divider text-neu-text rounded-xl text-xs font-medium cursor-pointer"
                    >
                      Subject Hub
                    </button>
                    <button
                      onClick={() => onDeleteExam(exam.id)}
                      className="p-2 rounded-xl bg-neu-error/15 text-neu-error cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {filteredExams.length === 0 && (
          <div className="card p-8 text-center space-y-3">
            <Calendar className="w-10 h-10 text-neu-muted mx-auto opacity-30" />
            <p className="text-sm text-neu-muted">No exams found in this view</p>
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="px-4 py-2 bg-klas text-neu-bg rounded-xl text-xs font-semibold cursor-pointer"
            >
              + Schedule Exam
            </button>
          </div>
        )}
      </div>

      {/* Add Exam Modal */}
      {isAddModalOpen && (
        <EduModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          title="Schedule New Exam"
        >
          <div className="space-y-3 p-1">
            <EduInput
              label="Exam Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. CAT 1, End Semester Exam"
            />

            <EduSelect
              label="Subject"
              value={courseCode}
              onChange={(val) => setCourseCode(val)}
              options={uniqueSubjects.map(s => ({ label: `${s.code} - ${s.name}`, value: s.code }))}
              placeholder="Select Subject"
            />

            <EduInput
              label="Exam Date & Time"
              type="datetime-local"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
            />

            <div className="grid grid-cols-2 gap-3">
              <EduInput
                label="Room / Hall"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="e.g. C-201"
              />
              <EduInput
                label="Weightage (Optional)"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                placeholder="e.g. 30%"
              />
            </div>

            <EduInput
              label="Syllabus Topics (Optional)"
              value={syllabusCovered}
              onChange={(e) => setSyllabusCovered(e.target.value)}
              placeholder="e.g. Units 1, 2 & 3"
            />

            <div className="pt-2 flex gap-3">
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="flex-1 py-2.5 bg-neu-surface border border-neu-divider rounded-xl text-xs font-medium text-neu-muted cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleAddExamSubmit}
                disabled={!title.trim() || !courseCode || !examDate}
                className="flex-1 py-2.5 bg-klas text-neu-bg rounded-xl text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                Save Exam
              </button>
            </div>
          </div>
        </EduModal>
      )}
    </div>
  );
};
