import React, { useState, useRef, useEffect } from 'react';
import { 
  Download, Upload, CheckCircle2, AlertCircle, X, Database, 
  ArrowLeft, Trash2, FileJson, AlertTriangle, Cloud, RefreshCw, UploadCloud
} from 'lucide-react';
import {
  getDriveSyncStatus,
  backupToDrive,
  restoreFromDrive,
  mergeAppData,
  connectGoogleDrive,
  DriveSyncStatus,
} from '../services/driveSyncService';
import { InlineSignInCard } from './InlineSignInCard';
import { 
  ClassItem, Assignment, ExamItem, SyllabusSubject, AlarmSettings, 
  ClassNote, QuestionPaper, AttendanceSubject, BankQuestion, RevisionCard, 
  Mark, CourseWeightage, StudyTask, StudySession, CalendarEvent 
} from '../types';

interface BackupExportViewProps {
  classes: ClassItem[];
  assignments: Assignment[];
  exams: ExamItem[];
  syllabus: SyllabusSubject[];
  settings: AlarmSettings;
  notes: ClassNote[];
  questionPapers: QuestionPaper[];
  attendanceSubjects: AttendanceSubject[];
  bankQuestions: BankQuestion[];
  revisionCards: RevisionCard[];
  marks: Mark[];
  courseWeightages: CourseWeightage[];
  studyTasks: StudyTask[];
  studySessions: StudySession[];
  calendarEvents: CalendarEvent[];
  onImportData: (data: Record<string, unknown>) => void;
  onBack: () => void;
}

type ImportMode = 'replace' | 'merge';

export const BackupExportView: React.FC<BackupExportViewProps> = ({
  classes, assignments, exams, syllabus, settings, notes, questionPapers,
  attendanceSubjects, bankQuestions, revisionCards, marks, courseWeightages,
  studyTasks, studySessions, calendarEvents, onImportData, onBack
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [importedData, setImportedData] = useState<any>(null);
  const [importMode, setImportMode] = useState<ImportMode>('replace');
  const [showImportConfirm, setShowImportConfirm] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [driveStatus, setDriveStatus] = useState<DriveSyncStatus>(() => getDriveSyncStatus());
  const [isCloudSyncing, setIsCloudSyncing] = useState(false);

  useEffect(() => {
    const syncAuth = () => setDriveStatus(getDriveSyncStatus());
    window.addEventListener('edutrack_auth_changed', syncAuth);
    return () => window.removeEventListener('edutrack_auth_changed', syncAuth);
  }, []);

  const getPayloadSnapshot = (): Record<string, unknown> => ({
    classes, assignments, exams, syllabus, settings, notes, questionPapers,
    attendanceSubjects, bankQuestions, revisionCards, marks, courseWeightages,
    studyTasks, studySessions, calendarEvents,
  });

  const handleCloudBackup = async () => {
    setIsCloudSyncing(true);
    try {
      const res = await backupToDrive(getPayloadSnapshot());
      setDriveStatus(getDriveSyncStatus());
      if (res.success) {
        showToast('Encrypted cloud backup saved to Google Drive!');
      } else {
        showToast(res.error || 'Cloud backup failed.', 'error');
      }
    } finally {
      setIsCloudSyncing(false);
    }
  };

  const handleCloudRestore = async () => {
    setIsCloudSyncing(true);
    try {
      const res = await restoreFromDrive();
      setDriveStatus(getDriveSyncStatus());
      if (res.success && res.data) {
        const merged = mergeAppData(getPayloadSnapshot(), res.data);
        onImportData(merged);
        showToast('Restored & merged from Google Drive!');
      } else {
        showToast(res.error || 'No cloud backup found.', 'error');
      }
    } finally {
      setIsCloudSyncing(false);
    }
  };

  const handleReconnectDrive = async () => {
    setIsCloudSyncing(true);
    try {
      const res = await connectGoogleDrive(undefined, { skipAdultCheck: true });
      setDriveStatus(getDriveSyncStatus());
      if (res.success) {
        showToast('Google Drive reconnected!');
      } else {
        showToast(res.error || 'Failed to reconnect Google Drive.', 'error');
      }
    } finally {
      setIsCloudSyncing(false);
    }
  };

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const handleExport = () => {
    const backup = {
      version: "1.0",
      appName: "EduTrack",
      exportedAt: new Date().toISOString(),
      data: {
        classes, assignments, exams, syllabus, settings, notes, questionPapers,
        attendanceSubjects, bankQuestions, revisionCards, marks, courseWeightages,
        studyTasks, studySessions, calendarEvents
      }
    };

    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `edutrack_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    
    showToast('Data exported successfully!');
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith('.json')) {
      showToast('Please select a valid JSON file', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const parsed = JSON.parse(content);
        
        if (!parsed.data || parsed.appName !== 'EduTrack') {
          showToast('Invalid backup file structure', 'error');
          return;
        }
        
        setImportedData(parsed);
      } catch (err) {
        showToast('Failed to parse JSON file', 'error');
      }
    };
    reader.readAsText(file);
    
    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const mergeArrays = (existing: any[] = [], imported: any[] = []) => {
    if (!imported || !Array.isArray(imported)) return existing;
    const existingMap = new Map(existing.map(item => [item.id, item]));
    imported.forEach(item => {
      if (item.id) {
        existingMap.set(item.id, item);
      }
    });
    return Array.from(existingMap.values());
  };

  const processImport = () => {
    if (!importedData || !importedData.data) return;

    const data = importedData.data;
    
    if (importMode === 'replace') {
      onImportData(data);
    } else {
      // Merge mode
      const mergedData = {
        classes: mergeArrays(classes, data.classes),
        assignments: mergeArrays(assignments, data.assignments),
        exams: mergeArrays(exams, data.exams),
        syllabus: mergeArrays(syllabus, data.syllabus),
        notes: mergeArrays(notes, data.notes),
        questionPapers: mergeArrays(questionPapers, data.questionPapers),
        attendanceSubjects: mergeArrays(attendanceSubjects, data.attendanceSubjects),
        bankQuestions: mergeArrays(bankQuestions, data.bankQuestions),
        revisionCards: mergeArrays(revisionCards, data.revisionCards),
        marks: mergeArrays(marks, data.marks),
        courseWeightages: mergeArrays(courseWeightages, data.courseWeightages),
        studyTasks: mergeArrays(studyTasks, data.studyTasks),
        studySessions: mergeArrays(studySessions, data.studySessions),
        calendarEvents: mergeArrays(calendarEvents, data.calendarEvents),
        settings: data.settings ? { ...settings, ...data.settings } : settings
      };
      onImportData(mergedData);
    }
    
    setShowImportConfirm(false);
    setImportedData(null);
    showToast(`Data ${importMode === 'replace' ? 'replaced' : 'merged'} successfully!`);
  };

  const handleClearData = () => {
    const emptyData = {
      classes: [], assignments: [], exams: [], syllabus: [], notes: [], questionPapers: [],
      attendanceSubjects: [], bankQuestions: [], revisionCards: [], marks: [], courseWeightages: [],
      studyTasks: [], studySessions: [], calendarEvents: [],
      settings // keep settings
    };
    onImportData(emptyData);
    setShowClearConfirm(false);
    showToast('All data cleared successfully', 'success');
  };

  const dataCounts = [
    { label: 'Classes', count: classes.length },
    { label: 'Assignments', count: assignments.length },
    { label: 'Exams', count: exams.length },
    { label: 'Notes', count: notes.length },
    { label: 'Question Papers', count: questionPapers.length },
    { label: 'Attendance Subs', count: attendanceSubjects.length },
    { label: 'Questions', count: bankQuestions.length },
    { label: 'Revision Cards', count: revisionCards.length },
    { label: 'Marks', count: marks.length },
    { label: 'Study Tasks', count: studyTasks.length },
    { label: 'Study Sessions', count: studySessions.length },
    { label: 'Events', count: calendarEvents.length }
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button 
          onClick={onBack}
          className="p-2 rounded-xl bg-neu-surface shadow-neu-btn active:shadow-neu-inset text-neu-text transition-all cursor-pointer"
        >
          <ArrowLeft size={18} />
        </button>
        <div>
          <h1 className="text-xl font-bold text-neu-text">Backup & Export</h1>
          <p className="text-xs text-neu-muted">Safeguard and restore your academic workspace</p>
        </div>
      </div>

      <div className="space-y-6">
        {/* Cloud Backup (Account Feature) */}
        <section className="card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-neu-accent">
              <Cloud size={18} />
              <h2 className="text-sm font-bold uppercase tracking-wider text-neu-muted">Google Drive Cloud Backup</h2>
            </div>
            {driveStatus.isConnected && driveStatus.user && (
              <span className="text-[11px] font-medium text-neu-muted truncate max-w-[180px]">
                {driveStatus.user.email || driveStatus.user.name}
              </span>
            )}
          </div>

          {!driveStatus.isConnected ? (
            <InlineSignInCard
              featureName="Cloud Backup"
              description="Sign in with Google to save encrypted backups automatically to your hidden Drive folder."
              onSignInSuccess={() => {
                setDriveStatus(getDriveSyncStatus());
                showToast('Signed in! Cloud backup enabled.');
              }}
            />
          ) : (
            <div className="space-y-3">
              {driveStatus.needsReconnect && (
                <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-amber-300 text-xs min-w-0">
                    <AlertCircle size={15} className="shrink-0" />
                    <span className="truncate">Token expired. Reconnect Google Drive to sync.</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleReconnectDrive}
                    disabled={isCloudSyncing}
                    className="px-3 py-1.5 rounded-lg bg-[#8EA6C4] text-[#15171C] text-[11px] font-semibold shrink-0 cursor-pointer"
                  >
                    Reconnect Google Drive
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between text-xs text-neu-muted">
                <span>Last cloud backup:</span>
                <span className="font-mono text-neu-text">
                  {driveStatus.lastBackup ? new Date(driveStatus.lastBackup).toLocaleString() : 'Never'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCloudBackup}
                  disabled={isCloudSyncing}
                  className="flex items-center justify-center gap-1.5 bg-neu-secondary text-neu-accent py-2.5 px-3 rounded-xl font-medium shadow-neu-btn active:scale-[0.99] transition-all text-xs cursor-pointer disabled:opacity-50"
                >
                  <UploadCloud size={15} />
                  <span>{isCloudSyncing ? 'Syncing...' : 'Back up now'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCloudRestore}
                  disabled={isCloudSyncing}
                  className="flex items-center justify-center gap-1.5 bg-neu-secondary text-neu-text py-2.5 px-3 rounded-xl font-medium shadow-neu-btn active:scale-[0.99] transition-all text-xs cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={15} />
                  <span>Restore</span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Data Summary */}
        <section className="card p-4 sm:p-5">
          <div className="flex items-center gap-2 mb-3 text-neu-accent">
            <Database size={18} />
            <h2 className="text-sm font-bold uppercase tracking-wider text-neu-muted">Current Data Summary</h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {dataCounts.map((item, idx) => (
              <div key={idx} className="bg-neu-secondary/50 rounded-xl p-2.5 flex justify-between items-center text-xs">
                <span className="text-neu-muted truncate mr-1">{item.label}</span>
                <span className="font-semibold text-neu-text bg-neu-surface px-2 py-0.5 rounded-md shadow-neu-inset shrink-0">
                  {item.count}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Export & Import Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          {/* Export Section */}
          <section className="card p-4 sm:p-5 h-full flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-2 text-neu-text">
                <Download size={18} className="text-neu-success" />
                <h2 className="text-base font-semibold">Export Data</h2>
              </div>
              <p className="text-xs text-neu-muted mb-4 leading-relaxed">
                Download a JSON backup of your classes, assignments, notes, PYQs, and marks. You can restore your data later or transfer to another device.
              </p>
            </div>
            <button 
              onClick={handleExport}
              className="w-full flex items-center justify-center gap-2 bg-neu-secondary text-neu-success py-2.5 px-4 rounded-xl font-medium shadow-neu-btn active:scale-[0.99] hover:bg-neu-surface transition-all text-xs cursor-pointer"
            >
              <Download size={16} />
              Export All Data (JSON)
            </button>
          </section>

          {/* Import Section */}
          <section className="card p-4 sm:p-5 h-full flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-2 text-neu-text">
                <Upload size={18} className="text-neu-accent" />
                <h2 className="text-base font-semibold">Import Data</h2>
              </div>
              <p className="text-xs text-neu-muted mb-4 leading-relaxed">
                Restore your academic data from a previously exported EduTrack JSON backup file.
              </p>
            </div>

            {!importedData ? (
              <div>
                <input 
                  type="file" 
                  accept=".json" 
                  ref={fileInputRef} 
                  onChange={handleFileSelect} 
                  className="hidden" 
                />
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full flex items-center justify-center gap-2 bg-klas-soft text-neu-accent py-2.5 px-4 rounded-xl font-medium shadow-neu-btn active:scale-[0.99] transition-all text-xs cursor-pointer"
                >
                  <FileJson size={16} />
                  Select Backup File
                </button>
              </div>
            ) : (
              <div className="bg-neu-secondary rounded-xl p-3 border border-neu-divider animate-fade-in">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <h3 className="text-xs font-semibold text-neu-text flex items-center gap-1.5">
                      <CheckCircle2 size={14} className="text-neu-success" />
                      Valid Backup Found
                    </h3>
                    <p className="text-[11px] text-neu-muted mt-0.5">
                      Exported: {new Date(importedData.exportedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <button 
                    onClick={() => setImportedData(null)}
                    className="p-1 rounded-full text-neu-muted hover:text-neu-text hover:bg-neu-surface cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>

                <div className="space-y-2 mb-3">
                  <label className="flex items-start gap-2.5 p-2 rounded-lg border border-neu-divider bg-neu-surface cursor-pointer text-xs">
                    <input 
                      type="radio" 
                      name="importMode" 
                      checked={importMode === 'replace'} 
                      onChange={() => setImportMode('replace')}
                      className="mt-0.5"
                    />
                    <div>
                      <span className="font-medium text-neu-text">Replace all data</span>
                      <span className="block text-[10px] text-neu-muted">Completely overwrite existing data</span>
                    </div>
                  </label>
                  
                  <label className="flex items-start gap-2.5 p-2 rounded-lg border border-neu-divider bg-neu-surface cursor-pointer text-xs">
                    <input 
                      type="radio" 
                      name="importMode" 
                      checked={importMode === 'merge'} 
                      onChange={() => setImportMode('merge')}
                      className="mt-0.5"
                    />
                    <div>
                      <span className="font-medium text-neu-text">Merge with existing</span>
                      <span className="block text-[10px] text-neu-muted">Add new items & update existing</span>
                    </div>
                  </label>
                </div>

                <button 
                  onClick={() => setShowImportConfirm(true)}
                  className="w-full flex items-center justify-center gap-2 bg-neu-accent text-neu-bg py-2 px-3 rounded-lg font-medium shadow-neu-btn hover:opacity-90 transition-all text-xs cursor-pointer"
                >
                  Proceed with Import
                </button>
              </div>
            )}
          </section>
        </div>

        {/* Clear Data Section */}
        <section className="card p-4 sm:p-5 border border-neu-error/20">
          <div className="flex items-center gap-2 mb-2 text-neu-error">
            <AlertTriangle size={18} />
            <h2 className="text-base font-semibold">Danger Zone</h2>
          </div>
          <p className="text-sm text-neu-muted mb-4">
            Permanently delete all data in the app. This action cannot be undone unless you have a backup.
          </p>
          <button 
            onClick={() => setShowClearConfirm(true)}
            className="w-full flex items-center justify-center gap-2 bg-neu-surface border border-neu-error/30 text-neu-error py-3 px-4 rounded-neu font-medium hover:bg-neu-error/10 transition-colors"
          >
            <Trash2 size={18} />
            Clear All Data
          </button>
        </section>
      </div>

      {/* Import Confirmation Dialog */}
      {showImportConfirm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-neu-surface border border-neu-divider rounded-2xl p-6 w-full max-w-sm shadow-neu-floating">
            <h3 className="text-lg font-bold text-neu-text mb-2">Confirm Import</h3>
            <p className="text-sm text-neu-muted mb-6">
              This will {importMode === 'replace' ? 'completely replace' : 'merge with'} your existing data. Are you sure you want to continue?
            </p>
            <div className="flex gap-3">
              <button 
                onClick={() => setShowImportConfirm(false)}
                className="flex-1 py-2.5 rounded-neu bg-neu-secondary text-neu-text font-medium"
              >
                Cancel
              </button>
              <button 
                onClick={processImport}
                className="flex-1 py-2.5 rounded-neu bg-neu-accent text-neu-bg font-medium"
              >
                Import
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear Data Confirmation Dialog */}
      {showClearConfirm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-neu-surface border border-neu-divider rounded-2xl p-6 w-full max-w-sm shadow-neu-floating">
            <h3 className="text-lg font-bold text-neu-error mb-2">Clear All Data</h3>
            <p className="text-sm text-neu-muted mb-6">
              Are you absolutely sure you want to delete all your app data? This action cannot be undone.
            </p>
            <div className="flex gap-3">
              <button 
                onClick={() => setShowClearConfirm(false)}
                className="flex-1 py-2.5 rounded-neu bg-neu-secondary text-neu-text font-medium"
              >
                Cancel
              </button>
              <button 
                onClick={handleClearData}
                className="flex-1 py-2.5 rounded-neu bg-neu-error text-white font-medium shadow-neu-btn"
              >
                Clear Data
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 animate-slide-up">
          <div className={`flex items-center gap-2 px-4 py-3 rounded-full shadow-neu-floating text-sm font-medium ${
            toast.type === 'success' 
              ? 'bg-neu-secondary text-neu-success border border-neu-success/20' 
              : 'bg-neu-secondary text-neu-error border border-neu-error/20'
          }`}>
            {toast.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            {toast.message}
          </div>
        </div>
      )}
    </div>
  );
};
