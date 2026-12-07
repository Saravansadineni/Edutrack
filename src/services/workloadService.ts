import {
  ClassItem,
  Assignment,
  ExamItem,
  AttendanceSubject,
  WorkloadMetrics,
  WorkloadLevel,
  WorkloadSuggestion,
} from '../types';

/**
 * Calculate student workload metrics and neutral academic suggestions
 * Strictly non-medical, focusing on schedule balancing and practical study milestones
 */
export function calculateWorkloadMetrics(
  classes: ClassItem[],
  assignments: Assignment[],
  exams: ExamItem[],
  attendanceSubjects: AttendanceSubject[] = [],
  customHeavyThreshold?: number
): WorkloadMetrics {
  const now = new Date();
  const currentDayOfWeek = now.getDay();
  const todayClasses = classes.filter((c) => c.dayOfWeek === currentDayOfWeek);
  const classesThisWeek = classes.length;

  // Assignments analysis
  const pendingAssignments = assignments.filter((a) => !a.completed);
  const nowMs = now.getTime();
  const msInHour = 60 * 60 * 1000;
  const msInDay = 24 * msInHour;

  let urgentCount = 0;
  let dueWithin48h = 0;
  let dueThisWeek = 0;

  pendingAssignments.forEach((a) => {
    if (a.priority === 'urgent' || a.priority === 'high') urgentCount++;
    if (a.dueDate) {
      const diff = new Date(a.dueDate).getTime() - nowMs;
      if (diff > 0 && diff <= 48 * msInHour) dueWithin48h++;
      if (diff > 0 && diff <= 7 * msInDay) dueThisWeek++;
    }
  });

  // Upcoming Exams analysis (within next 14 days)
  const upcomingExams = exams.filter((e) => {
    if (!e.examDate) return false;
    const diff = new Date(e.examDate).getTime() - nowMs;
    return diff > 0 && diff <= 14 * msInDay;
  });

  // Attendance Warnings
  const atRiskSubjects = attendanceSubjects.filter((s) => {
    if (s.total === 0) return false;
    const pct = (s.attended / s.total) * 100;
    return pct < (s.requiredPercentage || 75);
  });

  // Workload score calculation with explainable factor weighting (0 to 20 scale) - AC-6.1, AC-6.2
  const classesPoints = Math.min(6, Math.floor(classesThisWeek / 3)) + Math.min(3, todayClasses.length);
  const deadlinesPoints = (dueWithin48h * 2) + (dueThisWeek * 1) + (urgentCount * 1.5);
  const examsPoints = upcomingExams.length * 3;
  const attendancePoints = atRiskSubjects.length * 1.5;

  const rawScore = classesPoints + deadlinesPoints + examsPoints + attendancePoints;
  const score = Math.min(20, Math.round(rawScore));

  // Configurable threshold: user setting from localStorage or custom argument (default: 9)
  let heavyThreshold = 9;
  if (customHeavyThreshold && customHeavyThreshold > 0) {
    heavyThreshold = customHeavyThreshold;
  } else if (typeof window !== 'undefined' && window.localStorage) {
    const saved = localStorage.getItem('klas_workload_threshold');
    if (saved) {
      const parsed = parseInt(saved, 10);
      if (!isNaN(parsed) && parsed > 0) heavyThreshold = parsed;
    }
  }

  let level: WorkloadLevel = 'light';
  if (score >= Math.round(heavyThreshold * 1.55)) level = 'overload';
  else if (score >= heavyThreshold) level = 'heavy';
  else if (score >= Math.round(heavyThreshold * 0.55)) level = 'moderate';
  else level = 'light';

  const breakdown = {
    classesPoints: Math.round(classesPoints * 10) / 10,
    deadlinesPoints: Math.round(deadlinesPoints * 10) / 10,
    examsPoints: Math.round(examsPoints * 10) / 10,
    attendancePoints: Math.round(attendancePoints * 10) / 10,
    totalScore: score,
    threshold: heavyThreshold,
    formula: `${classesPoints.toFixed(1)} pts (classes) + ${deadlinesPoints.toFixed(1)} pts (deadlines) + ${examsPoints.toFixed(1)} pts (exams) + ${attendancePoints.toFixed(1)} pts (attendance)`,
  };

  // Construct neutral, actionable suggestions
  const suggestions: WorkloadSuggestion[] = [];

  if (dueWithin48h >= 2) {
    suggestions.push({
      id: 'sug-breakdown',
      title: 'Split upcoming assignment into sprints',
      description: `You have ${dueWithin48h} deadlines within the next 48 hours. Consider breaking large sections into 30-minute focused blocks.`,
      type: 'break_down',
      actionableContext: 'Tasks tab',
    });
  }

  if (todayClasses.length >= 4) {
    suggestions.push({
      id: 'sug-rest-gaps',
      title: 'Schedule a rest gap between lectures',
      description: `You have ${todayClasses.length} lectures scheduled today. Take a 15-minute screen-free breather to maintain focus.`,
      type: 'rest_gap',
      actionableContext: 'Schedule tab',
    });
  }

  if (upcomingExams.length > 0) {
    const nextExam = upcomingExams[0];
    suggestions.push({
      id: 'sug-early-start',
      title: `Begin spaced revision for ${nextExam.courseCode || nextExam.title}`,
      description: `Exam is approaching within two weeks. Reviewing one module per day reduces cramming strain.`,
      type: 'early_start',
      actionableContext: 'Revision tab',
    });
  }

  if (atRiskSubjects.length > 0) {
    const sub = atRiskSubjects[0];
    const diff = Math.ceil(
      (((sub.requiredPercentage || 75) * sub.total) / 100 - sub.attended) /
        (1 - (sub.requiredPercentage || 75) / 100)
    );
    suggestions.push({
      id: 'sug-attendance',
      title: `Prioritize ${sub.courseCode} attendance`,
      description: `Current attendance is below target. Attending the next ${Math.max(1, diff)} class sessions will restore a safe standing.`,
      type: 'early_start',
      actionableContext: 'Attendance tab',
    });
  }

  if (dueThisWeek >= 4) {
    suggestions.push({
      id: 'sug-reschedule',
      title: 'Spread non-urgent tasks across the weekend',
      description: 'Multiple assignments are due this week. Review non-urgent tasks and push elective reading to low-class days.',
      type: 'reschedule',
      actionableContext: 'Tasks tab',
    });
  }

  if (suggestions.length === 0) {
    suggestions.push({
      id: 'sug-balanced',
      title: 'Pace is currently balanced',
      description: 'Your current academic workload is well-distributed. Maintain your current study routine and prepare for upcoming topics.',
      type: 'rest_gap',
    });
  }

  return {
    level,
    score: Math.round(score),
    classesThisWeek,
    classesToday: todayClasses.length,
    urgentAssignmentsCount: pendingAssignments.filter(
      (a) => a.priority === 'urgent' || a.priority === 'high'
    ).length,
    upcomingExamsCount: upcomingExams.length,
    attendanceWarningCount: atRiskSubjects.length,
    suggestions,
    breakdown,
  };
}
