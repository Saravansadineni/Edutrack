import React, { useState, useMemo } from 'react';
import { 
  ChevronLeft, Plus, Calculator, ChevronDown, ChevronUp, 
  Book, PieChart, Filter, AlertCircle, Percent, Trash2
} from 'lucide-react';
import { Mark, CourseWeightage, ClassItem, ExamItem, AssessmentType, TabType } from '../types';
import { triggerHaptic } from '../services/soundService';
import { EduModal } from './ui/EduModal';
import { EduInput } from './ui/EduInput';
import { EduSelect } from './ui/EduSelect';

interface MarksTrackerViewProps {
  marks: Mark[];
  courseWeightages: CourseWeightage[];
  classes: ClassItem[];
  exams: ExamItem[];
  onAddMark: (mark: Omit<Mark, 'id'>) => void;
  onUpdateMark: (mark: Mark) => void;
  onDeleteMark: (id: string) => void;
  onAddCourseWeightage: (w: Omit<CourseWeightage, 'id'>) => void;
  onUpdateCourseWeightage: (w: CourseWeightage) => void;
  onDeleteCourseWeightage: (id: string) => void;
  onNavigate: (tab: TabType) => void;
  onBack: () => void;
}

const ASSESSMENT_LABELS: Record<AssessmentType, string> = {
  cat: 'CAT', 
  midterm: 'Midterm', 
  endsem: 'End Semester', 
  lab: 'Lab', 
  quiz: 'Quiz', 
  assignment: 'Assignment', 
  internal: 'Internal', 
  project: 'Project', 
  other: 'Other'
};

export const MarksTrackerView: React.FC<MarksTrackerViewProps> = ({
  marks,
  courseWeightages,
  classes,
  onAddMark,
  onDeleteMark,
  onAddCourseWeightage,
  onUpdateCourseWeightage,
  onBack
}) => {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  
  // Add Mark Form State
  const [addMarkCourseCode, setAddMarkCourseCode] = useState('');
  const [addMarkType, setAddMarkType] = useState<AssessmentType>('cat');
  const [addMarkName, setAddMarkName] = useState('');
  const [addMarkObtained, setAddMarkObtained] = useState('');
  const [addMarkTotal, setAddMarkTotal] = useState('');
  const [addMarkDate, setAddMarkDate] = useState('');
  const [addMarkNotes, setAddMarkNotes] = useState('');
  const [addMarkError, setAddMarkError] = useState('');

  // Filters State
  const [filterSubject, setFilterSubject] = useState<string>('all');
  const [filterType, setFilterType] = useState<string>('all');
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({});

  // Unique course codes from classes
  const uniqueCourses = useMemo(() => {
    const courses = new Map<string, string>();
    classes.forEach(c => {
      const code = c.code || c.title;
      courses.set(code, c.title);
    });
    return Array.from(courses.entries()).map(([code, name]) => ({ code, name }));
  }, [classes]);

  // Group marks by course
  const groupedMarks = useMemo(() => {
    const groups: Record<string, {
      courseName: string;
      marks: Mark[];
      weightage?: CourseWeightage;
    }> = {};

    uniqueCourses.forEach(({ code, name }) => {
      groups[code] = { courseName: name, marks: [] };
    });

    marks.forEach(mark => {
      if (!groups[mark.courseCode]) {
        groups[mark.courseCode] = { 
          courseName: uniqueCourses.find(c => c.code === mark.courseCode)?.name || mark.courseCode, 
          marks: [] 
        };
      }
      groups[mark.courseCode].marks.push(mark);
    });

    courseWeightages.forEach(cw => {
      if (groups[cw.courseCode]) {
        groups[cw.courseCode].weightage = cw;
      }
    });

    // Apply filters
    return Object.entries(groups).filter(([code, data]) => {
      if (data.marks.length === 0) return false;
      if (filterSubject !== 'all' && code !== filterSubject) return false;
      
      if (filterType !== 'all') {
        const filteredMarks = data.marks.filter(m => m.assessmentType === filterType);
        if (filteredMarks.length === 0) return false;
        data.marks = filteredMarks;
      }
      
      return true;
    });
  }, [marks, courseWeightages, uniqueCourses, filterSubject, filterType]);

  const summaryStats = useMemo(() => {
    let totalSubjects = 0;
    let sumPercentages = 0;

    groupedMarks.forEach(([_, data]) => {
      if (data.marks.length > 0) {
        totalSubjects++;
        let obtained = 0;
        let total = 0;
        data.marks.forEach(m => {
          obtained += m.marksObtained;
          total += m.totalMarks;
        });
        if (total > 0) {
          sumPercentages += (obtained / total) * 100;
        }
      }
    });

    return {
      totalSubjects,
      averagePercentage: totalSubjects > 0 ? (sumPercentages / totalSubjects) : 0
    };
  }, [groupedMarks]);

  const toggleSubject = (code: string) => {
    triggerHaptic('short');
    setExpandedSubjects(prev => ({ ...prev, [code]: !prev[code] }));
  };

  const handleAddMarkSubmit = () => {
    setAddMarkError('');
    const obtained = parseFloat(addMarkObtained);
    const total = parseFloat(addMarkTotal);
    
    if (!addMarkCourseCode || !addMarkName.trim() || isNaN(obtained) || isNaN(total)) {
      setAddMarkError('Please fill in all required fields properly.');
      return;
    }
    if (total <= 0) {
      setAddMarkError('Total marks must be greater than 0.');
      return;
    }
    if (obtained > total) {
      setAddMarkError('Marks obtained cannot be greater than total marks.');
      return;
    }

    const matchedCourse = uniqueCourses.find(c => c.code === addMarkCourseCode);

    onAddMark({
      courseCode: addMarkCourseCode,
      courseName: matchedCourse ? matchedCourse.name : addMarkCourseCode,
      assessmentType: addMarkType,
      assessmentName: addMarkName.trim(),
      marksObtained: obtained,
      totalMarks: total,
      date: addMarkDate || undefined,
      notes: addMarkNotes.trim() || undefined,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    triggerHaptic('medium');
    setIsAddModalOpen(false);
    resetAddMarkForm();
  };

  const resetAddMarkForm = () => {
    setAddMarkCourseCode('');
    setAddMarkType('cat');
    setAddMarkName('');
    setAddMarkObtained('');
    setAddMarkTotal('');
    setAddMarkDate('');
    setAddMarkNotes('');
    setAddMarkError('');
  };

  const courseOptions = uniqueCourses.map(c => ({
    label: `${c.code} - ${c.name}`,
    value: c.code
  }));

  const typeOptions = Object.entries(ASSESSMENT_LABELS).map(([key, label]) => ({
    label,
    value: key
  }));

  return (
    <div className="flex flex-col gap-4 pb-12 font-sans">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button 
            onClick={() => { triggerHaptic('short'); onBack(); }}
            className="p-2 -ml-2 rounded-xl text-neu-muted hover:text-neu-text hover:bg-neu-surface transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-neu-text">Grade & Marks Tracker</h1>
            <p className="text-xs text-neu-muted">Track CAT, assignments, and exam results</p>
          </div>
        </div>
        <button
          onClick={() => { triggerHaptic('short'); setIsAddModalOpen(true); }}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-klas text-neu-bg rounded-xl text-xs font-semibold shadow-neu-btn active:scale-95 transition-all cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Marks</span>
        </button>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 gap-3">
        <div className="card p-3.5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-klas-soft text-neu-accent flex items-center justify-center">
            <Book className="w-5 h-5" />
          </div>
          <div>
            <p className="text-lg font-bold text-neu-text">{summaryStats.totalSubjects}</p>
            <p className="text-xs text-neu-muted">Subjects Recorded</p>
          </div>
        </div>
        <div className="card p-3.5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-neu-success/15 text-neu-success flex items-center justify-center">
            <Percent className="w-5 h-5" />
          </div>
          <div>
            <p className="text-lg font-bold text-neu-text">{summaryStats.averagePercentage.toFixed(1)}%</p>
            <p className="text-xs text-neu-muted">Average Score</p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="chips">
        <button
          onClick={() => setFilterSubject('all')}
          className={`chip ${filterSubject === 'all' ? 'on' : ''}`}
        >
          All Subjects
        </button>
        {uniqueCourses.map(c => (
          <button
            key={c.code}
            onClick={() => setFilterSubject(c.code)}
            className={`chip ${filterSubject === c.code ? 'on' : ''}`}
          >
            {c.code}
          </button>
        ))}
      </div>

      {/* Subject Mark Cards */}
      <div className={groupedMarks.length > 0 ? "grid grid-cols-1 md:grid-cols-2 gap-3 items-start" : "space-y-3"}>
        {groupedMarks.map(([courseCode, data]) => {
          const isExpanded = !!expandedSubjects[courseCode];
          const totalObtained = data.marks.reduce((sum, m) => sum + m.marksObtained, 0);
          const totalMax = data.marks.reduce((sum, m) => sum + m.totalMarks, 0);
          const percentage = totalMax > 0 ? ((totalObtained / totalMax) * 100).toFixed(1) : '0';

          return (
            <div key={courseCode} className="card p-0 overflow-hidden">
              <div 
                className="p-4 flex items-center justify-between cursor-pointer"
                onClick={() => toggleSubject(courseCode)}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-neu-accent font-semibold">{courseCode}</span>
                    <span className="text-xs text-neu-muted">· {data.marks.length} assessments</span>
                  </div>
                  <h3 className="text-sm font-semibold text-neu-text mt-0.5">{data.courseName}</h3>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="text-base font-bold text-neu-text">{percentage}%</p>
                    <p className="text-[11px] text-neu-muted">{totalObtained}/{totalMax}</p>
                  </div>
                  {isExpanded ? <ChevronUp className="w-4 h-4 text-neu-muted" /> : <ChevronDown className="w-4 h-4 text-neu-muted" />}
                </div>
              </div>

              {isExpanded && (
                <div className="p-4 bg-neu-secondary/40 border-t border-neu-divider space-y-2">
                  {data.marks.map(mark => {
                    const pct = mark.totalMarks > 0 ? ((mark.marksObtained / mark.totalMarks) * 100).toFixed(0) : '0';
                    return (
                      <div key={mark.id} className="flex items-center justify-between p-2.5 rounded-xl bg-neu-bg border border-neu-divider">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="pill ok text-[10px] uppercase">
                              {ASSESSMENT_LABELS[mark.assessmentType] || mark.assessmentType}
                            </span>
                            <span className="text-xs font-semibold text-neu-text">{mark.assessmentName}</span>
                          </div>
                          {mark.date && <p className="text-[10px] text-neu-muted mt-0.5">{new Date(mark.date).toLocaleDateString()}</p>}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-neu-text font-mono">
                            {mark.marksObtained}/{mark.totalMarks} ({pct}%)
                          </span>
                          <button
                            onClick={() => onDeleteMark(mark.id)}
                            className="p-1 rounded-lg text-neu-muted hover:text-neu-error cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {groupedMarks.length === 0 && (
          <div className="card p-8 text-center space-y-3">
            <Calculator className="w-10 h-10 text-neu-muted mx-auto opacity-30" />
            <p className="text-sm text-neu-muted">No marks recorded yet</p>
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="px-4 py-2 bg-klas text-neu-bg rounded-xl text-xs font-semibold cursor-pointer"
            >
              + Record Marks
            </button>
          </div>
        )}
      </div>

      {/* Add Mark Modal */}
      {isAddModalOpen && (
        <EduModal 
          isOpen={isAddModalOpen} 
          onClose={() => { setIsAddModalOpen(false); resetAddMarkForm(); }}
          title="Add Assessment Marks"
        >
          <div className="space-y-3 p-1">
            <EduSelect
              label="Course"
              options={courseOptions}
              value={addMarkCourseCode}
              onChange={(val) => setAddMarkCourseCode(val)}
              placeholder="Select a course"
            />
            
            <EduSelect
              label="Assessment Type"
              options={typeOptions}
              value={addMarkType}
              onChange={(val) => setAddMarkType(val as AssessmentType)}
            />

            <EduInput
              label="Assessment Name"
              value={addMarkName}
              onChange={(e) => setAddMarkName(e.target.value)}
              placeholder="e.g. CAT 1, Lab 3"
            />

            <div className="grid grid-cols-2 gap-3">
              <EduInput
                label="Marks Obtained"
                type="number"
                value={addMarkObtained}
                onChange={(e) => setAddMarkObtained(e.target.value)}
                placeholder="e.g. 38"
              />
              <EduInput
                label="Total Marks"
                type="number"
                value={addMarkTotal}
                onChange={(e) => setAddMarkTotal(e.target.value)}
                placeholder="e.g. 50"
              />
            </div>

            <EduInput
              label="Date (Optional)"
              type="date"
              value={addMarkDate}
              onChange={(e) => setAddMarkDate(e.target.value)}
            />

            <EduInput
              label="Notes (Optional)"
              value={addMarkNotes}
              onChange={(e) => setAddMarkNotes(e.target.value)}
              placeholder="Any comments..."
            />

            {addMarkError && (
              <div className="flex items-center space-x-2 text-neu-error text-xs p-2.5 bg-neu-error/10 rounded-xl">
                <AlertCircle size={14} />
                <span>{addMarkError}</span>
              </div>
            )}

            <div className="pt-2 flex justify-end space-x-3">
              <button
                onClick={() => { setIsAddModalOpen(false); resetAddMarkForm(); }}
                className="flex-1 py-2.5 text-xs font-medium text-neu-muted bg-neu-surface border border-neu-divider rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleAddMarkSubmit}
                className="flex-1 py-2.5 text-xs font-semibold text-neu-bg bg-klas rounded-xl cursor-pointer"
              >
                Save Marks
              </button>
            </div>
          </div>
        </EduModal>
      )}
    </div>
  );
};
