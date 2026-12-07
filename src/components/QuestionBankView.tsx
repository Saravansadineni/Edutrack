import React, { useState } from 'react';
import {
  HelpCircle,
  Search,
  Filter,
  Plus,
  BarChart3,
  Calendar,
  Layers,
  Award,
  BookOpen,
  Tag,
  Trash2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  ArrowLeft,
  Upload,
  AlertTriangle,
  Sparkles,
  Loader2,
  X,
} from 'lucide-react';
import { BankQuestion, ClassItem, RevisionCard } from '../types';
import { triggerHaptic } from '../services/soundService';
import { generateWithGemini } from '../services/geminiService';
import { EduModal } from './ui/EduModal';
import { EduInput } from './ui/EduInput';
import { EduTextArea } from './ui/EduTextArea';
import { EduSelect } from './ui/EduSelect';


interface QuestionBankViewProps {
  questions: BankQuestion[];
  classes: ClassItem[];
  onAddQuestion: (q: Omit<BankQuestion, 'id'>) => void;
  onUpdateQuestion?: (q: BankQuestion) => void;
  onDeleteQuestion: (id: string) => void;
  onSelectTag?: (tag: string) => void;
  onAddRevisionCard?: (card: Omit<RevisionCard, 'id'>) => void;
  apiKey?: string;
  onBack?: () => void;
}

export const QuestionBankView: React.FC<QuestionBankViewProps> = ({
  questions,
  classes,
  onAddQuestion,
  onUpdateQuestion,
  onDeleteQuestion,
  onSelectTag,
  onAddRevisionCard,
  apiKey,
  onBack,
}) => {

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [selectedModule, setSelectedModule] = useState<string>('all');
  const [selectedTopic, setSelectedTopic] = useState<string>('all');
  const [selectedMarks, setSelectedMarks] = useState<string>('all');
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [showFrequencyAnalytics, setShowFrequencyAnalytics] = useState(true);
  const [expandedQuestionId, setExpandedQuestionId] = useState<string | null>(null);

  // Add Question Modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newCourseCode, setNewCourseCode] = useState('');
  const [newCourseName, setNewCourseName] = useState('');
  const [newModule, setNewModule] = useState('Module 1');
  const [newTopic, setNewTopic] = useState('');
  const [newQuestionText, setNewQuestionText] = useState('');
  const [newMarks, setNewMarks] = useState(5);
  const [newQuestionType, setNewQuestionType] = useState<BankQuestion['questionType']>('long');
  const [newYear, setNewYear] = useState(new Date().getFullYear());
  const [newDifficulty, setNewDifficulty] = useState<BankQuestion['difficulty']>('medium');
  const [newSolutionText, setNewSolutionText] = useState('');
  const [newTags, setNewTags] = useState('');

  // Extract from Paper Modal state (AC-3.1, AC-3.2, AC-3.3)
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [rawPaperText, setRawPaperText] = useState('');
  const [uploadCourseCode, setUploadCourseCode] = useState('');
  const [uploadYear, setUploadYear] = useState(new Date().getFullYear());
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccessMsg, setUploadSuccessMsg] = useState<string | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);

  // AI Question Solver & Generator state
  const [solvingQuestionId, setSolvingQuestionId] = useState<string | null>(null);
  const [isAIGeneratorOpen, setIsAIGeneratorOpen] = useState(false);
  const [aiSelectedCourse, setAiSelectedCourse] = useState(classes[0]?.code || '');
  const [aiSelectedModule, setAiSelectedModule] = useState('Module 1');
  const [aiPromptTopic, setAiPromptTopic] = useState('');
  const [aiQuestionCount, setAiQuestionCount] = useState(3);
  const [aiGenDifficulty, setAiGenDifficulty] = useState<BankQuestion['difficulty']>('medium');
  const [isAIGenerating, setIsAIGenerating] = useState(false);
  const [aiGenError, setAiGenError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Course options
  const uniqueSubjects = Array.from(new Set(questions.map((q) => q.courseCode))).filter(Boolean);
  const uniqueModules = Array.from(new Set(questions.map((q) => q.module))).filter(Boolean);
  const uniqueTopics = Array.from(new Set(questions.map((q) => q.topic))).filter(Boolean);
  const uniqueYears = Array.from(new Set(questions.map((q) => q.year))).filter(Boolean).sort((a, b) => b - a);

  // Filter questions (AC-3.4: filter by Subject, Module, Marks, Year, Topic)
  const filteredQuestions = questions.filter((q) => {
    const matchesSearch =
      q.questionText.toLowerCase().includes(searchQuery.toLowerCase()) ||
      q.topic.toLowerCase().includes(searchQuery.toLowerCase()) ||
      q.courseCode.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesSubject = selectedSubject === 'all' || q.courseCode === selectedSubject;
    const matchesModule = selectedModule === 'all' || q.module === selectedModule;
    const matchesTopic = selectedTopic === 'all' || q.topic === selectedTopic;
    const matchesMarks = selectedMarks === 'all' || (q.marks !== undefined && String(q.marks) === selectedMarks);
    const matchesYear = selectedYear === 'all' || String(q.year) === selectedYear;

    return matchesSearch && matchesSubject && matchesModule && matchesTopic && matchesMarks && matchesYear;
  });

  // AC-3.2 & AC-3.3: Accurate question extraction retaining original wording & not inventing marks
  const handleExtractFromText = () => {
    setUploadError(null);
    if (!rawPaperText.trim()) {
      setUploadError('Please paste or upload question paper text.');
      return;
    }
    if (!uploadCourseCode.trim()) {
      setUploadError('Please specify the Course Code for this paper.');
      return;
    }

    try {
      setIsExtracting(true);
      const lines = rawPaperText.split('\n');
      const results: Omit<BankQuestion, 'id'>[] = [];

      let currentModule = 'Module 1';
      let currentQuestionText = '';
      let currentMarks: number | undefined = undefined;

      const pushQuestion = () => {
        const trimmed = currentQuestionText.trim();
        if (trimmed.length > 8) {
          results.push({
            courseCode: uploadCourseCode.trim().toUpperCase(),
            courseName: uploadCourseCode.trim().toUpperCase(),
            module: currentModule,
            topic: 'Exam Question',
            questionText: trimmed,
            marks: currentMarks, // left undefined if not explicitly in text (AC-3.3)
            questionType: currentMarks && currentMarks <= 3 ? 'short' : 'long',
            year: uploadYear || new Date().getFullYear(),
            difficulty: 'medium',
            examType: 'pyq',
            requiresReview: currentMarks === undefined,
            uncertainReason: currentMarks === undefined ? 'Marks not stated in question text' : undefined,
          });
        }
        currentQuestionText = '';
        currentMarks = undefined;
      };

      for (const line of lines) {
        const trimmedLine = line.trim();
        if (!trimmedLine) continue;

        // Module / Unit header detection
        const modMatch = trimmedLine.match(/(?:module|unit|part)\s*[-:]?\s*([0-9ivx]+)/i);
        if (modMatch) {
          currentModule = `Module ${modMatch[1].toUpperCase()}`;
          continue;
        }

        // Question numbering detection: "1.", "Q1.", "1(a)", "Question 2"
        const qMatch = trimmedLine.match(/^(?:Q\.?\s*\d+|\d+[\.\)])\s*(.*)$/i);
        if (qMatch) {
          pushQuestion();
          const marksMatch = trimmedLine.match(/(?:\[|\()(\d+)\s*(?:marks?|m)?(?:\]|\))/i);
          if (marksMatch) currentMarks = parseInt(marksMatch[1]);
          currentQuestionText = trimmedLine;
        } else if (currentQuestionText) {
          currentQuestionText += ' ' + trimmedLine;
          if (!currentMarks) {
            const marksMatch = trimmedLine.match(/(?:\[|\()(\d+)\s*(?:marks?|m)?(?:\]|\))/i);
            if (marksMatch) currentMarks = parseInt(marksMatch[1]);
          }
        }
      }
      pushQuestion();

      if (results.length === 0) {
        setUploadError('Could not identify numbered questions. Please ensure questions start with "1." or "Q1."');
        setIsExtracting(false);
        return;
      }

      results.forEach((q) => onAddQuestion(q));
      triggerHaptic('medium');
      setUploadSuccessMsg(`Successfully parsed ${results.length} questions into your Question Bank!`);
      setTimeout(() => {
        setIsUploadModalOpen(false);
        setRawPaperText('');
        setUploadSuccessMsg(null);
        setUploadError(null);
        setIsExtracting(false);
      }, 1500);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Extraction error';
      setUploadError(`Failed to extract questions: ${msg}`);
      setIsExtracting(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size === 0) {
      setUploadError('The selected file is empty. Please choose a valid question paper document.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (!content || !content.trim()) {
        setUploadError('Unable to extract plain text from this file. Please paste the question paper text directly below.');
        return;
      }
      setRawPaperText(content);
    };
    reader.onerror = () => {
      setUploadError('Error reading file. Please try pasting the text directly.');
    };
    reader.readAsText(file);
  };


  // Calculate module-wise marks / question frequency
  const frequencyStats = React.useMemo(() => {
    const relevant = selectedSubject === 'all'
      ? questions
      : questions.filter((q) => q.courseCode === selectedSubject);

    const map = new Map<string, { totalMarks: number; count: number; topics: Set<string> }>();
    let grandTotalMarks = 0;

    relevant.forEach((q) => {
      const mod = q.module || 'General';
      const existing = map.get(mod) || { totalMarks: 0, count: 0, topics: new Set() };
      existing.totalMarks += q.marks || 0;
      existing.count += 1;
      if (q.topic) existing.topics.add(q.topic);
      map.set(mod, existing);
      grandTotalMarks += q.marks || 0;
    });

    const list = Array.from(map.entries()).map(([mod, data]) => ({
      module: mod,
      marks: data.totalMarks,
      count: data.count,
      pct: grandTotalMarks > 0 ? Math.round((data.totalMarks / grandTotalMarks) * 100) : 0,
      topicCount: data.topics.size,
    }));

    // Sort by module name or marks
    return list.sort((a, b) => b.marks - a.marks);
  }, [questions, selectedSubject]);

  const handleCreateQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestionText || !newCourseCode) return;

    const tagsArray = newTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    onAddQuestion({
      courseCode: newCourseCode.toUpperCase(),
      courseName: newCourseName || newCourseCode.toUpperCase(),
      module: newModule,
      topic: newTopic || 'General Concept',
      questionText: newQuestionText,
      marks: Number(newMarks) || 5,
      questionType: newQuestionType,
      year: Number(newYear) || new Date().getFullYear(),
      difficulty: newDifficulty,
      solutionText: newSolutionText || undefined,
      tags: tagsArray,
    });

    setIsAddModalOpen(false);
    setNewQuestionText('');
    setNewTopic('');
    setNewSolutionText('');
    setNewTags('');
  };

  const handleAISolveQuestion = async (q: BankQuestion) => {
    if (!apiKey) {
      showToast('Please configure your Gemini API Key in Settings to use AI Solvers.');
      return;
    }
    setSolvingQuestionId(q.id);
    triggerHaptic('short');
    try {
      const prompt = `You are an expert university professor and examination board evaluator.
Provide a comprehensive, step-by-step academic solution and answer key for this university exam question:

Course: ${q.courseCode} (${q.courseName})
Module: ${q.module}
Topic: ${q.topic}
Marks: ${q.marks}
Difficulty: ${q.difficulty}
Question:
${q.questionText}

Structure your answer with:
1. Core Concepts / Definitions
2. Detailed step-by-step derivation, proof, working code, or technical explanation
3. Key formulas or bullet points
4. Summary / Final answer key takeaway
Make it clear, formatted, and optimal for university exam preparation.`;

      const response = await generateWithGemini(apiKey, {
        prompt,
        temperature: 0.2,
      });

      if (response && response.trim()) {
        if (onUpdateQuestion) {
          onUpdateQuestion({
            ...q,
            solutionText: response.trim(),
          });
        }
        setExpandedQuestionId(q.id);
        triggerHaptic('medium');
        showToast('AI Answer Key generated and saved!');
      } else {
        showToast('Failed to generate solution. Please try again.');
      }
    } catch (err: any) {
      console.error('AI Solver error:', err);
      showToast(`AI Solver error: ${err?.message || 'Check network / API key'}`);
    } finally {
      setSolvingQuestionId(null);
    }
  };

  const handleCreateCardFromQuestion = (q: BankQuestion) => {
    if (!onAddRevisionCard) return;
    triggerHaptic('medium');
    onAddRevisionCard({
      courseCode: q.courseCode,
      courseName: q.courseName,
      category: 'concept',
      topic: q.topic || 'Exam Question',
      title: q.topic ? `${q.topic} (Exam Q)` : `Question (${q.marks}M)`,
      content: q.questionText,
      exampleOrNotes: q.solutionText
        ? `Answer Key / Approach:\n${q.solutionText.slice(0, 300)}${q.solutionText.length > 300 ? '...' : ''}`
        : `Exam Marks: ${q.marks}M | Module: ${q.module}`,
      tags: [...(q.tags || []), 'pyq', 'question-bank'],
      isFavorite: false,
    });
    showToast('Converted into a Revision Flashcard!');
  };

  const handleAIGenerateQuestions = async () => {
    if (!apiKey) {
      setAiGenError('Please configure Gemini API Key in Settings first.');
      return;
    }
    const targetCourse = aiSelectedCourse || classes[0]?.code || 'CSE';
    const foundClass = classes.find((c) => c.code.toUpperCase() === targetCourse.toUpperCase());
    const courseName = foundClass ? foundClass.title : targetCourse;

    setIsAIGenerating(true);
    setAiGenError(null);
    triggerHaptic('short');

    try {
      const prompt = `You are a university examination board designer.
Generate exactly ${aiQuestionCount} realistic, exam-standard university questions for:
Course: ${targetCourse} (${courseName})
Module: ${aiSelectedModule}
${aiPromptTopic ? `Focus Topics / Concepts: ${aiPromptTopic}` : 'Focus on high-weightage, frequently asked topics'}
Target Difficulty: ${aiGenDifficulty}

Return ONLY a JSON array with this exact structure:
[
  {
    "courseCode": "${targetCourse}",
    "courseName": "${courseName}",
    "module": "${aiSelectedModule}",
    "topic": "Specific Topic Name",
    "questionText": "Detailed exam question text...",
    "marks": 5,
    "questionType": "long",
    "difficulty": "${aiGenDifficulty}",
    "solutionText": "Brief step-by-step solution / answer key outline...",
    "tags": ["topic", "concept"]
  }
]`;

      const response = await generateWithGemini(apiKey, {
        prompt,
        temperature: 0.4,
        responseMimeType: 'application/json',
      });

      let parsed: any[] = [];
      try {
        parsed = JSON.parse(response);
      } catch (e) {
        const match = response.match(/\[[\s\S]*\]/);
        if (match) parsed = JSON.parse(match[0]);
      }

      if (Array.isArray(parsed) && parsed.length > 0) {
        let addedCount = 0;
        parsed.forEach((item) => {
          if (item.questionText) {
            onAddQuestion({
              courseCode: (item.courseCode || targetCourse).toUpperCase(),
              courseName: item.courseName || courseName,
              module: item.module || aiSelectedModule,
              topic: item.topic || 'Exam Question',
              questionText: item.questionText,
              marks: Number(item.marks) || 5,
              questionType: item.questionType || 'long',
              year: new Date().getFullYear(),
              difficulty: item.difficulty || aiGenDifficulty,
              solutionText: item.solutionText || undefined,
              tags: Array.isArray(item.tags) ? item.tags : ['ai-generated', aiSelectedModule.toLowerCase()],
            });
            addedCount++;
          }
        });

        triggerHaptic('medium');
        setIsAIGeneratorOpen(false);
        setAiPromptTopic('');
        showToast(`Generated & added ${addedCount} exam practice questions!`);
      } else {
        setAiGenError('Could not parse generated questions. Please try again.');
      }
    } catch (err: any) {
      console.error('Error generating questions with AI:', err);
      setAiGenError(err?.message || 'Failed to generate questions. Check API key.');
    } finally {
      setIsAIGenerating(false);
    }
  };

  return (
    <div className="space-y-4 pb-28 font-sans">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="p-3 rounded-[16px] bg-[#171A20] border border-[#8EA6C4]/30 shadow-neu-floating text-xs text-[#F5F7FA] font-medium flex items-center justify-between animate-fade-in">
          <span>{toastMessage}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="text-[10px] text-[#98A2B3] hover:text-[#F5F7FA] ml-2 p-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 1. Header & Quick Actions */}
      <div className="p-4 rounded-[22px] bg-[#1D2128] border border-white/[0.05] shadow-neu-raised flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center space-x-2.5">
          {onBack && (
            <button
              onClick={onBack}
              aria-label="Back"
              className="w-9 h-9 rounded-2xl bg-[#171A20] hover:bg-[#252A33] text-[#98A2B3] hover:text-[#F5F7FA] border border-white/[0.05] shadow-neu-btn active:shadow-neu-inset flex items-center justify-center shrink-0 transition-all"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="w-10 h-10 rounded-[18px] bg-[#171A20] text-[#8EA6C4] flex items-center justify-center border border-white/[0.05] shadow-neu-inset shrink-0">
            <HelpCircle className="w-5 h-5 text-[#8EA6C4]" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#F5F7FA]">Question Bank</h2>
            <p className="text-xs text-[#98A2B3]">
              {questions.length} questions tagged by module & weightage
            </p>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <button
            onClick={() => setIsAIGeneratorOpen(true)}
            className="px-3 py-2 rounded-[18px] bg-[#171A20] hover:bg-[#252A33] text-[#86A88D] hover:text-[#A7D7AF] text-xs font-semibold flex items-center space-x-1.5 border border-[#86A88D]/25 shadow-neu-btn active:scale-98 transition-all"
            title="Generate exam questions using Gemini AI"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#86A88D]" />
            <span>AI Generator</span>
          </button>
          <button
            onClick={() => setIsUploadModalOpen(true)}
            className="px-3 py-2 rounded-[18px] bg-[#171A20] hover:bg-[#252A33] text-[#8EA6C4] hover:text-[#F5F7FA] text-xs font-semibold flex items-center space-x-1.5 border border-white/[0.05] shadow-neu-btn active:scale-98 transition-all"
            title="Upload or paste question paper to extract questions"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Extract Paper</span>
          </button>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="px-3 py-2 rounded-[18px] bg-[#8EA6C4] hover:bg-[#9DB4D1] text-[#15171C] text-xs font-semibold flex items-center space-x-1.5 shadow-neu-accent active:scale-98 transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Question</span>
          </button>
        </div>
      </div>

      {/* 2. Module-wise Marks Frequency Analytics */}
      {frequencyStats.length > 0 && (
        <div className="p-4 rounded-[22px] bg-[#1D2128] border border-white/[0.05] shadow-neu-raised space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <BarChart3 className="w-4 h-4 text-[#8EA6C4]" />
              <h3 className="text-xs font-semibold text-[#F5F7FA]">
                Module-Wise Marks & Frequency
                {selectedSubject !== 'all' && (
                  <span className="text-[#8EA6C4] ml-1.5">({selectedSubject})</span>
                )}
              </h3>
            </div>
            <button
              onClick={() => setShowFrequencyAnalytics(!showFrequencyAnalytics)}
              className="text-[11px] text-[#98A2B3] hover:text-[#F5F7FA]"
            >
              {showFrequencyAnalytics ? 'Hide' : 'Show'}
            </button>
          </div>

          {showFrequencyAnalytics && (
            <div className="space-y-2 pt-1">
              {frequencyStats.map((item) => (
                <div key={item.module} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#F5F7FA]">
                      {item.module}
                    </span>
                    <span className="text-[#98A2B3] font-mono">
                      <strong className="text-[#8EA6C4]">{item.marks} marks</strong> ({item.count} questions • {item.pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#15171C] border border-white/[0.05] overflow-hidden shadow-neu-inset">
                    <div
                      className="h-full rounded-full bg-[#8EA6C4] transition-all duration-300"
                      style={{ width: `${Math.min(100, item.pct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. Search & Multi-Filters */}
      <div className="space-y-2">
        <div className="relative">
          <input
            type="text"
            placeholder="Search questions by topic, formula, or concept..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full py-2.5 pl-9 pr-3 rounded-[18px] bg-[#171A20] text-xs text-[#F5F7FA] placeholder-[#98A2B3]/60 border border-white/[0.05] shadow-neu-inset focus:outline-none focus:border-[#8EA6C4]/40"
          />
          <Search className="w-4 h-4 text-[#98A2B3] absolute left-3 top-3 pointer-events-none" />
        </div>

        {/* Filter Pills / Selectors - AC-3.4 (5-way filtering: Course, Module, Topic, Marks, Year) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 text-xs">
          <select
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            aria-label="Filter by course"
            className="p-2 rounded-[16px] bg-[#1D2128] text-xs text-[#F5F7FA] border border-white/[0.05] shadow-neu-btn focus:outline-none cursor-pointer"
          >
            <option value="all">All Courses</option>
            {uniqueSubjects.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            value={selectedModule}
            onChange={(e) => setSelectedModule(e.target.value)}
            aria-label="Filter by module"
            className="p-2 rounded-[16px] bg-[#1D2128] text-xs text-[#F5F7FA] border border-white/[0.05] shadow-neu-btn focus:outline-none cursor-pointer"
          >
            <option value="all">All Modules</option>
            {uniqueModules.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>

          <select
            value={selectedTopic}
            onChange={(e) => setSelectedTopic(e.target.value)}
            aria-label="Filter by topic"
            className="p-2 rounded-[16px] bg-[#1D2128] text-xs text-[#F5F7FA] border border-white/[0.05] shadow-neu-btn focus:outline-none cursor-pointer"
          >
            <option value="all">All Topics</option>
            {uniqueTopics.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>

          <select
            value={selectedMarks}
            onChange={(e) => setSelectedMarks(e.target.value)}
            aria-label="Filter by marks"
            className="p-2 rounded-[16px] bg-[#1D2128] text-xs text-[#F5F7FA] border border-white/[0.05] shadow-neu-btn focus:outline-none cursor-pointer"
          >
            <option value="all">All Marks</option>
            <option value="2">2 Marks (Short)</option>
            <option value="5">5 Marks</option>
            <option value="10">10 Marks</option>
            <option value="16">16 Marks (Long)</option>
          </select>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            aria-label="Filter by year"
            className="p-2 rounded-[16px] bg-[#1D2128] text-xs text-[#F5F7FA] border border-white/[0.05] shadow-neu-btn focus:outline-none cursor-pointer"
          >
            <option value="all">All Years</option>
            {uniqueYears.map((y) => (
              <option key={y} value={String(y)}>{y}</option>
            ))}
          </select>
        </div>
      </div>

      {/* 4. Question Cards List */}
      <div className={filteredQuestions.length > 0 ? "grid grid-cols-1 md:grid-cols-2 gap-3 items-start" : "space-y-3"}>
        {filteredQuestions.length === 0 ? (
          <div className="p-8 rounded-[22px] bg-[#1D2128] border border-white/[0.05] text-center space-y-3 shadow-neu-raised">
            <div className="w-12 h-12 rounded-2xl bg-[#171A20] text-[#8EA6C4] flex items-center justify-center mx-auto border border-white/[0.05] shadow-neu-inset">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-semibold text-[#F5F7FA]">No questions found</h4>
              <p className="text-xs text-[#98A2B3] mt-1">
                {questions.length === 0
                  ? 'Add your first PYQ questions to begin organizing your question bank.'
                  : 'Try clearing some filters to see questions.'}
              </p>
            </div>
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="px-4 py-2 rounded-[18px] bg-[#8EA6C4] text-[#15171C] text-xs font-semibold shadow-neu-accent inline-flex items-center space-x-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Question</span>
            </button>
          </div>
        ) : (
          filteredQuestions.map((q) => {
            const isExpanded = expandedQuestionId === q.id;

            return (
              <div
                key={q.id}
                className="p-4 rounded-[22px] bg-[#1D2128] border border-white/[0.05] shadow-neu-raised space-y-3 transition-all duration-250 hover:border-white/[0.09]"
              >
                {/* Meta tags header */}
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-mono font-semibold text-[#8EA6C4] bg-[#15171C] px-2 py-0.5 rounded-md border border-white/[0.05] shadow-neu-inset">
                      {q.courseCode}
                    </span>
                    <span className="text-[10px] font-semibold text-[#F5F7FA] bg-[#252A33] px-2 py-0.5 rounded-md border border-white/[0.05]">
                      {q.module}
                    </span>
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded-md font-semibold ${
                      q.marks !== undefined
                        ? 'bg-[#86A88D]/15 text-[#86A88D] border border-[#86A88D]/25'
                        : 'bg-amber-500/15 text-amber-300 border border-amber-500/25'
                    }`}>
                      {q.marks !== undefined ? `${q.marks} Marks` : 'Marks: Unspecified'}
                    </span>
                    <span className="text-[10px] font-mono text-[#98A2B3] px-1.5 py-0.5 rounded bg-[#171A20] border border-white/[0.04]">
                      {q.year}
                    </span>
                    {q.requiresReview && (
                      <span className="text-[10px] font-semibold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-md flex items-center gap-1" title={q.uncertainReason || 'Needs manual verification'}>
                        <AlertTriangle className="w-3 h-3" />
                        <span>Review</span>
                      </span>
                    )}
                    {q.difficulty && (
                      <span
                        className={`text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded ${
                          q.difficulty === 'hard'
                            ? 'bg-[#D97979]/15 text-[#D97979]'
                            : q.difficulty === 'medium'
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-[#86A88D]/15 text-[#86A88D]'
                        }`}
                      >
                        {q.difficulty}
                      </span>
                    )}
                  </div>

                  <button
                    onClick={() => onDeleteQuestion(q.id)}
                    className="p-1 rounded-lg text-[#98A2B3] hover:text-[#D97979] transition-colors"
                    title="Delete question"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Topic & Question Text */}
                <div>
                  <div className="flex items-center space-x-1.5 text-xs text-[#8EA6C4] font-medium mb-1">
                    <Tag className="w-3 h-3 text-[#8EA6C4]" />
                    <span
                      onClick={() => onSelectTag && onSelectTag(q.topic)}
                      className="cursor-pointer hover:underline"
                    >
                      {q.topic}
                    </span>
                  </div>
                  <p className="text-xs text-[#F5F7FA] leading-relaxed font-sans font-normal">
                    {q.questionText}
                  </p>
                </div>

                {/* AI & Solution Actions Row */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {q.solutionText && (
                    <button
                      onClick={() => setExpandedQuestionId(isExpanded ? null : q.id)}
                      className="text-[11px] text-[#8EA6C4] hover:text-[#F5F7FA] flex items-center space-x-1 font-medium transition-colors"
                    >
                      <span>{isExpanded ? 'Hide Key' : 'View Key'}</span>
                      {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                  )}

                  <button
                    onClick={() => handleAISolveQuestion(q)}
                    disabled={solvingQuestionId === q.id}
                    className="px-2.5 py-1 rounded-[12px] bg-[#171A20] hover:bg-[#252A33] text-[#86A88D] hover:text-[#A7D7AF] text-[11px] font-medium flex items-center space-x-1 border border-[#86A88D]/20 shadow-neu-btn active:scale-98 transition-all disabled:opacity-50"
                    title="Generate detailed answer key using Gemini AI"
                  >
                    {solvingQuestionId === q.id ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin text-[#86A88D]" />
                        <span>Solving...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3 h-3 text-[#86A88D]" />
                        <span>{q.solutionText ? 'AI Re-solve' : 'AI Solve & Key'}</span>
                      </>
                    )}
                  </button>

                  {onAddRevisionCard && (
                    <button
                      onClick={() => handleCreateCardFromQuestion(q)}
                      className="px-2.5 py-1 rounded-[12px] bg-[#171A20] hover:bg-[#252A33] text-[#8EA6C4] hover:text-[#F5F7FA] text-[11px] font-medium flex items-center space-x-1 border border-white/[0.05] shadow-neu-btn active:scale-98 transition-all"
                      title="Convert to Revision Card"
                    >
                      <BookOpen className="w-3 h-3 text-[#8EA6C4]" />
                      <span>Create Flashcard</span>
                    </button>
                  )}
                </div>

                {/* Solution / Notes Drawer */}
                {isExpanded && q.solutionText && (
                  <div className="mt-2 p-3 rounded-[16px] bg-[#171A20] border border-white/[0.05] shadow-neu-inset text-xs text-[#F5F7FA] leading-relaxed">
                    <div className="flex items-center justify-between mb-1">
                      <strong className="text-[10px] text-[#86A88D] uppercase tracking-wider block">
                        Solution Key / Approach
                      </strong>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(q.solutionText || '');
                          showToast('Solution copied to clipboard!');
                        }}
                        className="text-[10px] text-[#98A2B3] hover:text-[#F5F7FA] underline"
                      >
                        Copy
                      </button>
                    </div>
                    <p className="whitespace-pre-line">{q.solutionText}</p>
                  </div>
                )}

                {/* Tags row */}
                {q.tags && q.tags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-white/[0.04]">
                    {q.tags.map((tag) => (
                      <button
                        key={tag}
                        onClick={() => onSelectTag && onSelectTag(tag)}
                        className="text-[10px] px-2 py-0.5 rounded-full bg-[#171A20] text-[#98A2B3] hover:text-[#8EA6C4] border border-white/[0.04] shadow-neu-btn transition-all"
                      >
                        #{tag}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Add Question Modal */}
      {isAddModalOpen && (
        <EduModal
          isOpen={true}
          onClose={() => setIsAddModalOpen(false)}
          title="Add Question to Bank"
          subtitle="Tag question with topic, module, marks, and year"
          maxWidth="md"
        >
          <form onSubmit={handleCreateQuestion} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <EduInput
                label="Course Code *"
                placeholder="e.g. CSE2001 or MAT101"
                value={newCourseCode}
                onChange={(e) => setNewCourseCode(e.target.value.toUpperCase())}
                required
              />
              <EduInput
                label="Course Name"
                placeholder="e.g. Computer Networks"
                value={newCourseName}
                onChange={(e) => setNewCourseName(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <EduInput
                label="Module / Unit *"
                placeholder="e.g. Module 3"
                value={newModule}
                onChange={(e) => setNewModule(e.target.value)}
                required
              />
              <EduInput
                label="Topic *"
                placeholder="e.g. Dijkstra Routing"
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                required
              />
              <EduInput
                label="Marks *"
                type="number"
                min={1}
                max={50}
                value={newMarks}
                onChange={(e) => setNewMarks(parseInt(e.target.value) || 5)}
                required
              />
            </div>

            <EduTextArea
              label="Question Text *"
              placeholder="State Dijkstra's algorithm and trace the shortest path tree..."
              value={newQuestionText}
              onChange={(e) => setNewQuestionText(e.target.value)}
              rows={3}
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <EduSelect
                label="Question Type"
                value={newQuestionType}
                onChange={(e) => setNewQuestionType(e.target.value as any)}
                options={[
                  { value: 'short', label: 'Short Answer (2M)' },
                  { value: 'long', label: 'Long Answer / Descriptive' },
                  { value: 'numerical', label: 'Numerical / Problem' },
                  { value: 'derivation', label: 'Derivation' },
                  { value: 'mcq', label: 'MCQ' },
                  { value: 'conceptual', label: 'Conceptual' },
                ]}
              />

              <EduInput
                label="Exam Year"
                type="number"
                value={newYear}
                onChange={(e) => setNewYear(parseInt(e.target.value) || new Date().getFullYear())}
              />

              <EduSelect
                label="Estimated Difficulty"
                value={newDifficulty || 'medium'}
                onChange={(e) => setNewDifficulty(e.target.value as any)}
                options={[
                  { value: 'easy', label: 'Easy' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'hard', label: 'Hard' },
                ]}
              />
            </div>

            <EduTextArea
              label="Solution Key / Approach (Optional)"
              placeholder="Outline steps or final numerical answer..."
              value={newSolutionText}
              onChange={(e) => setNewSolutionText(e.target.value)}
              rows={2}
            />

            <EduInput
              label="Tags (Comma separated)"
              placeholder="Routing, Graph, OSPF, FinalExam"
              value={newTags}
              onChange={(e) => setNewTags(e.target.value)}
            />

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="px-4 py-2.5 rounded-[18px] bg-[#171A20] text-[#98A2B3] hover:text-[#F5F7FA] text-xs font-medium border border-white/[0.05] shadow-neu-btn"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-[18px] bg-[#8EA6C4] hover:bg-[#9DB4D1] text-[#15171C] text-xs font-semibold shadow-neu-accent"
              >
                Add Question
              </button>
            </div>
          </form>
        </EduModal>
      )}

      {/* Extract / Upload Paper Modal - AC-3.1, AC-3.2, AC-3.3, AC-3.5 */}
      {isUploadModalOpen && (
        <EduModal
          isOpen={true}
          onClose={() => setIsUploadModalOpen(false)}
          title="Extract Questions from Paper"
          subtitle="Parse university question paper or exam text into organized questions"
          maxWidth="md"
        >
          <div className="space-y-4">
            {uploadError && (
              <div className="p-3 rounded-[16px] bg-[#D97979]/15 border border-[#D97979]/30 text-xs text-[#D97979] flex items-start space-x-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{uploadError}</span>
              </div>
            )}

            {uploadSuccessMsg && (
              <div className="p-3 rounded-[16px] bg-[#86A88D]/15 border border-[#86A88D]/30 text-xs text-[#86A88D] flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{uploadSuccessMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <EduInput
                label="Course Code *"
                placeholder="e.g. CSE2001 or MAT101"
                value={uploadCourseCode}
                onChange={(e) => setUploadCourseCode(e.target.value.toUpperCase())}
                required
              />
              <EduInput
                label="Exam Year"
                type="number"
                value={uploadYear}
                onChange={(e) => setUploadYear(parseInt(e.target.value) || new Date().getFullYear())}
              />
            </div>

            {/* File Upload zone */}
            <div>
              <label className="block text-xs font-medium text-[#98A2B3] mb-1.5">
                Upload Paper File (.txt, .md, or exported text)
              </label>
              <label className="flex flex-col items-center justify-center p-4 border border-dashed border-white/[0.1] rounded-[18px] bg-[#171A20] hover:bg-[#252A33] cursor-pointer transition-all">
                <Upload className="w-5 h-5 text-[#8EA6C4] mb-1" />
                <span className="text-xs text-[#F5F7FA] font-medium">Click to select document</span>
                <span className="text-[10px] text-[#98A2B3] mt-0.5">Supports text files and question extracts</span>
                <input
                  type="file"
                  accept=".txt,.md,.text"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            {/* Paste Text Area */}
            <EduTextArea
              label="Or Paste Question Paper Text Directly *"
              placeholder={`Paste the paper text here, for example:\nModule 1\n1. Explain the working principle of CSMA/CD. (5 marks)\n2. Compare IPv4 and IPv6 packet headers.\n\nModule 2\n3. Derive the expression for channel capacity according to Shannon's theorem. (10 marks)`}
              value={rawPaperText}
              onChange={(e) => setRawPaperText(e.target.value)}
              rows={6}
            />

            <div className="p-3 rounded-[16px] bg-[#171A20] border border-white/[0.04] text-[11px] text-[#98A2B3] leading-relaxed">
              <span className="font-semibold text-[#8EA6C4]">Extraction Rules (AC-3.2, AC-3.3):</span> Questions will be segmented retaining their exact original wording. If marks are specified (e.g., &quot;(5 marks)&quot;), they will be extracted. Questions without explicit marks will not have invented marks; they will be marked as &quot;Unspecified&quot; and flagged for manual review.
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(false)}
                className="px-4 py-2.5 rounded-[18px] bg-[#171A20] text-[#98A2B3] hover:text-[#F5F7FA] text-xs font-medium border border-white/[0.05] shadow-neu-btn"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExtractFromText}
                disabled={isExtracting}
                className="px-5 py-2.5 rounded-[18px] bg-[#8EA6C4] hover:bg-[#9DB4D1] text-[#15171C] text-xs font-semibold shadow-neu-accent flex items-center space-x-1.5 disabled:opacity-50"
              >
                {isExtracting ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-[#15171C] border-t-transparent rounded-full animate-spin" />
                    <span>Extracting...</span>
                  </>
                ) : (
                  <>
                    <FileText className="w-3.5 h-3.5" />
                    <span>Extract Questions</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </EduModal>
      )}

      {/* AI Question Generator Modal */}
      {isAIGeneratorOpen && (
        <EduModal
          isOpen={true}
          onClose={() => !isAIGenerating && setIsAIGeneratorOpen(false)}
          title="AI Question Generator"
          subtitle="Generate exam-standard questions using Google Gemini"
          maxWidth="sm"
        >
          <div className="space-y-3 font-sans">
            {aiGenError && (
              <div className="p-3 rounded-[16px] bg-[#D97979]/15 border border-[#D97979]/30 text-xs text-[#D97979] flex items-center space-x-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{aiGenError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <EduSelect
                label="Target Course *"
                value={aiSelectedCourse}
                onChange={(e) => setAiSelectedCourse(e.target.value)}
                options={
                  classes.length > 0
                    ? classes.map((c) => ({
                        value: c.code.toUpperCase(),
                        label: `${c.code.toUpperCase()} - ${c.title}`,
                      }))
                    : [{ value: 'CSE', label: 'Default (CSE)' }]
                }
              />
              <EduSelect
                label="Module"
                value={aiSelectedModule}
                onChange={(e) => setAiSelectedModule(e.target.value)}
                options={[
                  { value: 'Module 1', label: 'Module 1' },
                  { value: 'Module 2', label: 'Module 2' },
                  { value: 'Module 3', label: 'Module 3' },
                  { value: 'Module 4', label: 'Module 4' },
                  { value: 'Module 5', label: 'Module 5' },
                ]}
              />
            </div>

            <EduInput
              label="Topic / Focus Concept (Optional)"
              placeholder="e.g. Dijkstra algorithm, Shannon channel capacity..."
              value={aiPromptTopic}
              onChange={(e) => setAiPromptTopic(e.target.value)}
            />

            <div className="grid grid-cols-2 gap-3">
              <EduSelect
                label="Difficulty"
                value={aiGenDifficulty}
                onChange={(e) => setAiGenDifficulty(e.target.value as any)}
                options={[
                  { value: 'easy', label: 'Easy (Fundamentals)' },
                  { value: 'medium', label: 'Medium (Exam Standard)' },
                  { value: 'hard', label: 'Hard (Derivation / Complex)' },
                ]}
              />
              <EduSelect
                label="Questions Count"
                value={String(aiQuestionCount)}
                onChange={(e) => setAiQuestionCount(Number(e.target.value))}
                options={[
                  { value: '1', label: '1 Question' },
                  { value: '3', label: '3 Questions' },
                  { value: '5', label: '5 Questions' },
                ]}
              />
            </div>

            <div className="p-3 rounded-[16px] bg-[#171A20] border border-white/[0.04] text-[11px] text-[#98A2B3] leading-relaxed">
              <span className="font-semibold text-[#86A88D]">Powered by Gemini AI:</span> Generates curriculum-aligned questions with structured answer keys, tag categorizations, and realistic university marks weightage.
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsAIGeneratorOpen(false)}
                disabled={isAIGenerating}
                className="px-4 py-2.5 rounded-[18px] bg-[#171A20] text-[#98A2B3] hover:text-[#F5F7FA] text-xs font-medium border border-white/[0.05] shadow-neu-btn disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAIGenerateQuestions}
                disabled={isAIGenerating}
                className="px-5 py-2.5 rounded-[18px] bg-[#86A88D] hover:bg-[#9EC4A5] text-[#15171C] text-xs font-semibold shadow-neu-accent flex items-center space-x-1.5 disabled:opacity-50"
              >
                {isAIGenerating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Generating...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Generate Questions</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </EduModal>
      )}
    </div>
  );
};
