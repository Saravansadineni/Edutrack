import React, { useState } from 'react';
import {
  FileCode2,
  Search,
  Star,
  Plus,
  Play,
  Clock,
  Sparkles,
  BookOpen,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  Check,
  Tag,
  Trash2,
  Filter,
  Eye,
  Bookmark,
  Loader2,
  AlertTriangle,
  Lightbulb,
  X,
} from 'lucide-react';
import { RevisionCard, ClassItem, SyllabusSubject, ClassNote } from '../types';
import { triggerHaptic } from '../services/soundService';
import { generateWithGemini } from '../services/geminiService';
import { EduModal } from './ui/EduModal';
import { EduInput } from './ui/EduInput';
import { EduTextArea } from './ui/EduTextArea';
import { EduSelect } from './ui/EduSelect';

interface RevisionCardsViewProps {
  cards: RevisionCard[];
  classes: ClassItem[];
  syllabus?: SyllabusSubject[];
  notes?: ClassNote[];
  apiKey?: string;
  onAddCard: (card: Omit<RevisionCard, 'id'>) => void;
  onToggleFavorite: (id: string) => void;
  onDeleteCard: (id: string) => void;
  onCardViewed: (id: string) => void;
  onSelectTag?: (tag: string) => void;
  onBack?: () => void;
}

export const RevisionCardsView: React.FC<RevisionCardsViewProps> = ({
  cards,
  classes,
  syllabus = [],
  notes = [],
  apiKey,
  onAddCard,
  onToggleFavorite,
  onDeleteCard,
  onCardViewed,
  onSelectTag,
  onBack,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [filterMode, setFilterMode] = useState<'all' | 'favorites' | 'recent'>('all');

  // Interactive Quick Revision / Flashcard Drill Mode
  const [isDrillModeActive, setIsDrillModeActive] = useState(false);
  const [drillIndex, setDrillIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  // AI Flashcard Generator & Tutor
  const [isAIGeneratorOpen, setIsAIGeneratorOpen] = useState(false);
  const [aiCourseCode, setAiCourseCode] = useState(classes[0]?.code || '');
  const [aiTopicOrModule, setAiTopicOrModule] = useState('');
  const [aiCardCategory, setAiCardCategory] = useState<RevisionCard['category']>('formula');
  const [aiCardCount, setAiCardCount] = useState(3);
  const [isAIGenerating, setIsAIGenerating] = useState(false);
  const [aiGenError, setAiGenError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // In-Drill AI Explanation
  const [explainingCardId, setExplainingCardId] = useState<string | null>(null);
  const [explainedCardId, setExplainedCardId] = useState<string | null>(null);
  const [cardExplanation, setCardExplanation] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Add Card Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newCourseCode, setNewCourseCode] = useState('');
  const [newCourseName, setNewCourseName] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [newCategory, setNewCategory] = useState<RevisionCard['category']>('formula');
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newExample, setNewExample] = useState('');
  const [newTags, setNewTags] = useState('');

  // Course filter options
  const uniqueSubjects = Array.from(new Set(cards.map((c) => c.courseCode))).filter(Boolean);

  // Filtered Cards
  const filteredCards = cards.filter((c) => {
    const matchesSearch =
      c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.topic.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.courseCode.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesSubject = selectedSubject === 'all' || c.courseCode === selectedSubject;
    const matchesCategory = selectedCategory === 'all' || c.category === selectedCategory;

    let matchesMode = true;
    if (filterMode === 'favorites') matchesMode = c.isFavorite;
    if (filterMode === 'recent') matchesMode = !!c.lastViewedAt;

    return matchesSearch && matchesSubject && matchesCategory && matchesMode;
  });

  // Sort: if recent mode, sort by lastViewedAt descending
  const sortedCards = React.useMemo(() => {
    if (filterMode === 'recent') {
      return [...filteredCards].sort((a, b) => (b.lastViewedAt || 0) - (a.lastViewedAt || 0));
    }
    return filteredCards;
  }, [filteredCards, filterMode]);

  const handleCardClick = (card: RevisionCard) => {
    onCardViewed(card.id);
  };

  const handleStartDrill = () => {
    if (sortedCards.length === 0) return;
    triggerHaptic('short');
    setDrillIndex(0);
    setIsFlipped(false);
    setIsDrillModeActive(true);
    onCardViewed(sortedCards[0].id);
  };

  const handleNextDrillCard = () => {
    if (drillIndex < sortedCards.length - 1) {
      triggerHaptic('short');
      const nextIdx = drillIndex + 1;
      setDrillIndex(nextIdx);
      setIsFlipped(false);
      onCardViewed(sortedCards[nextIdx].id);
    }
  };

  const handlePrevDrillCard = () => {
    if (drillIndex > 0) {
      triggerHaptic('short');
      const prevIdx = drillIndex - 1;
      setDrillIndex(prevIdx);
      setIsFlipped(false);
      onCardViewed(sortedCards[prevIdx].id);
    }
  };

  const handleCreateCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle || !newCourseCode || !newContent) return;

    const tagsArray = newTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    onAddCard({
      courseCode: newCourseCode.toUpperCase(),
      courseName: newCourseName || newCourseCode.toUpperCase(),
      topic: newTopic || 'General',
      category: newCategory,
      title: newTitle,
      content: newContent,
      exampleOrNotes: newExample || undefined,
      isFavorite: false,
      tags: tagsArray,
    });

    setIsAddModalOpen(false);
    setNewTitle('');
    setNewContent('');
    setNewTopic('');
    setNewExample('');
    setNewTags('');
  };

  const handleExplainCurrentCard = async (card: RevisionCard) => {
    if (!apiKey) {
      showToast('Please configure your Gemini API Key in Settings to use AI Tutor.');
      return;
    }
    setExplainingCardId(card.id);
    setCardExplanation(null);
    triggerHaptic('short');

    try {
      const prompt = `You are an inspiring university professor.
Explain this academic concept/formula for rapid understanding and exam recall:

Course: ${card.courseCode} (${card.courseName})
Category: ${card.category.toUpperCase()}
Topic: ${card.topic}
Title: ${card.title}
Key Formula / Content:
${card.content}
${card.exampleOrNotes ? `Existing Notes: ${card.exampleOrNotes}` : ''}

Provide a concise, high-impact breakdown:
1. **Intuitive Core Analogy**: Explain it in simple plain English with a real-world intuition.
2. **Exam Application**: Where and how this is tested in exams, and what pitfalls students usually make.
3. **Quick Memory Trick / Mnemonic**: A catchy mnemonic or visual trick to remember this effortlessly.`;

      const response = await generateWithGemini(apiKey, {
        prompt,
        temperature: 0.3,
      });

      if (response && response.trim()) {
        setExplainedCardId(card.id);
        setCardExplanation(response.trim());
        triggerHaptic('medium');
      } else {
        showToast('Could not generate explanation. Please try again.');
      }
    } catch (err: any) {
      console.error('AI Tutor explanation error:', err);
      showToast(`AI Tutor error: ${err?.message || 'Check connection / API key'}`);
    } finally {
      setExplainingCardId(null);
    }
  };

  const handleAIGenerateCards = async () => {
    if (!apiKey) {
      setAiGenError('Please configure Gemini API Key in Settings first.');
      return;
    }
    const targetCourse = aiCourseCode || classes[0]?.code || 'CSE';
    const foundClass = classes.find((c) => c.code.toUpperCase() === targetCourse.toUpperCase());
    const courseName = foundClass ? foundClass.title : targetCourse;

    setIsAIGenerating(true);
    setAiGenError(null);
    triggerHaptic('short');

    try {
      const subjectSyllabus = syllabus.find((s) => s.courseCode.toUpperCase() === targetCourse.toUpperCase());
      const syllabusContext = subjectSyllabus
        ? `Syllabus Modules: ${subjectSyllabus.modules.map((m) => `${m.title}: ${m.topics.join(', ')}`).join('; ')}`
        : '';

      const prompt = `You are an academic course specialist.
Generate exactly ${aiCardCount} high-yield, exam-focused revision cards (${aiCardCategory}) for:
Course: ${targetCourse} (${courseName})
${aiTopicOrModule ? `Topic/Module Focus: ${aiTopicOrModule}` : 'Focus on high-yield formulas, core definitions, and pivotal concepts'}
${syllabusContext ? `Course Syllabus:\n${syllabusContext}` : ''}

Category: ${aiCardCategory}

Return ONLY a valid JSON array with this exact structure:
[
  {
    "courseCode": "${targetCourse}",
    "courseName": "${courseName}",
    "category": "${aiCardCategory}",
    "topic": "Topic Name",
    "title": "Clear Card Title",
    "content": "The exact formula with variable definitions OR concise principle definition",
    "exampleOrNotes": "A short practical example, unit of measurement, or exam tip",
    "tags": ["topic", "${aiCardCategory}"]
  }
]`;

      const response = await generateWithGemini(apiKey, {
        prompt,
        temperature: 0.3,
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
          if (item.title && item.content) {
            onAddCard({
              courseCode: (item.courseCode || targetCourse).toUpperCase(),
              courseName: item.courseName || courseName,
              topic: item.topic || 'General',
              category: item.category || aiCardCategory,
              title: item.title,
              content: item.content,
              exampleOrNotes: item.exampleOrNotes || undefined,
              isFavorite: false,
              tags: Array.isArray(item.tags) ? item.tags : ['ai-generated', aiCardCategory],
            });
            addedCount++;
          }
        });

        triggerHaptic('medium');
        setIsAIGeneratorOpen(false);
        setAiTopicOrModule('');
        showToast(`Generated & saved ${addedCount} high-yield revision cards!`);
      } else {
        setAiGenError('Could not parse generated revision cards. Please try again.');
      }
    } catch (err: any) {
      console.error('Error generating revision cards with AI:', err);
      setAiGenError(err?.message || 'Failed to generate revision cards. Check API key.');
    } finally {
      setIsAIGenerating(false);
    }
  };

  const currentDrillCard = sortedCards[drillIndex];

  return (
    <div className="space-y-4 pb-28 font-sans">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="p-3 rounded-[16px] bg-[#171A20] border border-[#86A88D]/30 shadow-neu-floating text-xs text-[#F5F7FA] font-medium flex items-center justify-between animate-fade-in">
          <span>{toastMessage}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="text-[10px] text-[#98A2B3] hover:text-[#F5F7FA] ml-2 p-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 1. Header & Drill Button */}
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
          <div className="w-10 h-10 rounded-[18px] bg-[#171A20] text-[#86A88D] flex items-center justify-center border border-white/[0.05] shadow-neu-inset shrink-0">
            <FileCode2 className="w-5 h-5 text-[#86A88D]" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#F5F7FA]">Formula & Revision</h2>
            <p className="text-xs text-[#98A2B3]">
              {cards.length} revision cards stored offline
            </p>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <button
            onClick={() => setIsAIGeneratorOpen(true)}
            className="px-3 py-2 rounded-[18px] bg-[#171A20] hover:bg-[#252A33] text-[#86A88D] hover:text-[#A7D7AF] border border-[#86A88D]/25 text-xs font-semibold shadow-neu-btn flex items-center space-x-1.5 active:scale-98 transition-all"
            title="Generate high-yield formula & concept cards with Gemini AI"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#86A88D]" />
            <span>AI Cards</span>
          </button>

          {cards.length > 0 && (
            <button
              onClick={handleStartDrill}
              className="px-3 py-2 rounded-[18px] bg-[#171A20] hover:bg-[#252A33] text-[#8EA6C4] hover:text-[#F5F7FA] border border-white/[0.05] text-xs font-semibold shadow-neu-btn flex items-center space-x-1.5 transition-all"
            >
              <Play className="w-3.5 h-3.5 text-[#8EA6C4]" />
              <span>Drill</span>
            </button>
          )}

          <button
            onClick={() => setIsAddModalOpen(true)}
            className="px-3 py-2 rounded-[18px] bg-[#8EA6C4] hover:bg-[#9DB4D1] text-[#15171C] text-xs font-semibold flex items-center space-x-1.5 shadow-neu-accent active:scale-98 transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Card</span>
          </button>
        </div>
      </div>

      {/* 2. Interactive Quick Revision Drill Screen */}
      {isDrillModeActive && currentDrillCard && (
        <div className="p-5 rounded-[22px] bg-[#1D2128] border border-[#8EA6C4]/30 shadow-neu-floating space-y-4 animate-fade-in">
          <div className="flex items-center justify-between text-xs text-[#98A2B3]">
            <div className="flex items-center space-x-2">
              <span className="font-mono text-[#8EA6C4] font-semibold bg-[#15171C] px-2 py-0.5 rounded-md border border-white/[0.05]">
                {currentDrillCard.courseCode}
              </span>
              <span>
                Card {drillIndex + 1} of {sortedCards.length}
              </span>
            </div>

            <button
              onClick={() => setIsDrillModeActive(false)}
              className="text-xs text-[#98A2B3] hover:text-[#F5F7FA]"
            >
              Exit Drill
            </button>
          </div>

          {/* Flashcard body */}
          <div
            onClick={() => {
              triggerHaptic('short');
              setIsFlipped(!isFlipped);
            }}
            className="cursor-pointer min-h-[160px] p-5 rounded-[20px] bg-[#171A20] border border-white/[0.06] shadow-neu-inset flex flex-col justify-center text-center space-y-3 transition-all select-none"
          >
            {!isFlipped ? (
              <>
                <span className="text-[10px] uppercase font-semibold tracking-wider text-[#8EA6C4]">
                  {currentDrillCard.category.toUpperCase()} • {currentDrillCard.topic}
                </span>
                <h3 className="text-lg font-bold text-[#F5F7FA]">
                  {currentDrillCard.title}
                </h3>
                <p className="text-[11px] text-[#98A2B3] italic">
                  Tap to reveal formula / explanation
                </p>
              </>
            ) : (
              <div className="space-y-3 animate-fade-in">
                <div className="p-3 rounded-[16px] bg-[#15171C] border border-white/[0.05] shadow-neu-inset">
                  <pre className="text-sm font-mono text-[#86A88D] whitespace-pre-wrap font-bold">
                    {currentDrillCard.content}
                  </pre>
                </div>
                {currentDrillCard.exampleOrNotes && (
                  <p className="text-xs text-[#F5F7FA] text-left leading-relaxed">
                    <strong className="text-[#8EA6C4]">Example / Note: </strong>
                    {currentDrillCard.exampleOrNotes}
                  </p>
                )}
                <span className="text-[10px] text-[#98A2B3]">
                  Tap to flip back
                </span>
              </div>
            )}
          </div>

          {/* AI Explanation Drawer in Drill */}
          {cardExplanation && explainedCardId === currentDrillCard.id && (
            <div className="p-4 rounded-[18px] bg-[#171A20] border border-[#86A88D]/25 shadow-neu-inset text-xs space-y-2 animate-fade-in">
              <div className="flex items-center justify-between border-b border-white/[0.05] pb-1.5">
                <div className="flex items-center space-x-1.5 text-[#86A88D] font-semibold text-xs">
                  <Lightbulb className="w-3.5 h-3.5 text-[#86A88D]" />
                  <span>AI Tutor Breakdown</span>
                </div>
                <button
                  onClick={() => setCardExplanation(null)}
                  className="text-[10px] text-[#98A2B3] hover:text-[#F5F7FA]"
                >
                  Close
                </button>
              </div>
              <div className="text-xs text-[#F5F7FA] whitespace-pre-wrap leading-relaxed">
                {cardExplanation}
              </div>
            </div>
          )}

          {/* Navigation Controls */}
          <div className="flex items-center justify-between pt-1">
            <button
              onClick={handlePrevDrillCard}
              disabled={drillIndex === 0}
              className="px-4 py-2 rounded-[16px] bg-[#171A20] text-[#98A2B3] hover:text-[#F5F7FA] border border-white/[0.05] shadow-neu-btn disabled:opacity-40 flex items-center space-x-1.5 text-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>

            <div className="flex items-center space-x-2">
              <button
                onClick={() => onToggleFavorite(currentDrillCard.id)}
                className="p-2.5 rounded-[16px] bg-[#171A20] text-[#8EA6C4] border border-white/[0.05] shadow-neu-btn"
                title="Toggle Favorite"
              >
                <Star
                  className={`w-4 h-4 ${
                    currentDrillCard.isFavorite ? 'text-amber-400 fill-amber-400' : 'text-[#98A2B3]'
                  }`}
                />
              </button>

              <button
                onClick={() => handleExplainCurrentCard(currentDrillCard)}
                disabled={explainingCardId === currentDrillCard.id}
                className="px-3 py-2 rounded-[16px] bg-[#171A20] hover:bg-[#252A33] text-[#86A88D] hover:text-[#A7D7AF] border border-[#86A88D]/25 shadow-neu-btn flex items-center space-x-1.5 text-xs font-semibold disabled:opacity-50 transition-all"
                title="Explain concept with AI Tutor"
              >
                {explainingCardId === currentDrillCard.id ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Analyzing...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-[#86A88D]" />
                    <span>Explain with AI</span>
                  </>
                )}
              </button>
            </div>

            <button
              onClick={handleNextDrillCard}
              disabled={drillIndex === sortedCards.length - 1}
              className="px-4 py-2 rounded-[16px] bg-[#8EA6C4] hover:bg-[#9DB4D1] text-[#15171C] font-semibold text-xs shadow-neu-accent disabled:opacity-40 flex items-center space-x-1.5"
            >
              <span>Next</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 3. Search & Filters */}
      <div className="space-y-2">
        <div className="relative">
          <input
            type="text"
            placeholder="Search formulas, concepts, definitions..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full py-2.5 pl-9 pr-3 rounded-[18px] bg-[#171A20] text-xs text-[#F5F7FA] placeholder-[#98A2B3]/60 border border-white/[0.05] shadow-neu-inset focus:outline-none focus:border-[#8EA6C4]/40"
          />
          <Search className="w-4 h-4 text-[#98A2B3] absolute left-3 top-3 pointer-events-none" />
        </div>

        {/* View Mode Filters: All, Favorites, Recent */}
        <div className="flex flex-wrap items-center gap-1.5 pb-1 text-xs">
          <button
            onClick={() => setFilterMode('all')}
            className={`px-3 py-1.5 rounded-[16px] transition-all font-medium ${
              filterMode === 'all'
                ? 'bg-[#171A20] text-[#8EA6C4] shadow-neu-inset font-semibold border border-white/[0.05]'
                : 'bg-[#1D2128] text-[#98A2B3] hover:text-[#F5F7FA] border border-white/[0.04] shadow-neu-btn'
            }`}
          >
            All Cards ({cards.length})
          </button>
          <button
            onClick={() => setFilterMode('favorites')}
            className={`px-3 py-1.5 rounded-[16px] flex items-center space-x-1 transition-all font-medium ${
              filterMode === 'favorites'
                ? 'bg-[#171A20] text-amber-400 shadow-neu-inset font-semibold border border-white/[0.05]'
                : 'bg-[#1D2128] text-[#98A2B3] hover:text-[#F5F7FA] border border-white/[0.04] shadow-neu-btn'
            }`}
          >
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
            <span>Favorites</span>
          </button>
          <button
            onClick={() => setFilterMode('recent')}
            className={`px-3 py-1.5 rounded-[16px] flex items-center space-x-1 transition-all font-medium ${
              filterMode === 'recent'
                ? 'bg-[#171A20] text-[#86A88D] shadow-neu-inset font-semibold border border-white/[0.05]'
                : 'bg-[#1D2128] text-[#98A2B3] hover:text-[#F5F7FA] border border-white/[0.04] shadow-neu-btn'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Recently Viewed</span>
          </button>
        </div>

        {/* Subject & Category Dropdowns */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <select
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            aria-label="Filter cards by subject"
            className="p-2 rounded-[16px] bg-[#1D2128] text-xs text-[#F5F7FA] border border-white/[0.05] shadow-neu-btn focus:outline-none cursor-pointer"
          >
            <option value="all">All Subjects</option>
            {uniqueSubjects.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            aria-label="Filter cards by category"
            className="p-2 rounded-[16px] bg-[#1D2128] text-xs text-[#F5F7FA] border border-white/[0.05] shadow-neu-btn focus:outline-none cursor-pointer"
          >
            <option value="all">All Categories</option>
            <option value="formula">Formulas</option>
            <option value="definition">Definitions</option>
            <option value="concept">Key Concepts</option>
            <option value="rule">Important Rules</option>
            <option value="shortcut">Shortcuts</option>
          </select>
        </div>
      </div>

      {/* 4. Cards Grid */}
      <div className={sortedCards.length > 0 ? "grid grid-cols-1 md:grid-cols-2 gap-3 items-start" : "space-y-3"}>
        {sortedCards.length === 0 ? (
          <div className="p-8 rounded-[22px] bg-[#1D2128] border border-white/[0.05] text-center space-y-3 shadow-neu-raised">
            <div className="w-12 h-12 rounded-2xl bg-[#171A20] text-[#8EA6C4] flex items-center justify-center mx-auto border border-white/[0.05] shadow-neu-inset">
              <FileCode2 className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-semibold text-[#F5F7FA]">No revision cards found</h4>
              <p className="text-xs text-[#98A2B3] mt-1">
                {cards.length === 0
                  ? 'Add your first formula or concept card to study offline anytime.'
                  : 'No cards match your filter.'}
              </p>
            </div>
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="px-4 py-2 rounded-[18px] bg-[#8EA6C4] text-[#15171C] text-xs font-semibold shadow-neu-accent inline-flex items-center space-x-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Card</span>
            </button>
          </div>
        ) : (
          sortedCards.map((card) => (
            <div
              key={card.id}
              onClick={() => handleCardClick(card)}
              className="p-4 rounded-[22px] bg-[#1D2128] border border-white/[0.05] shadow-neu-raised space-y-3 transition-all duration-250 hover:border-white/[0.09]"
            >
              {/* Header with subject & favorite */}
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="text-xs font-mono font-semibold text-[#8EA6C4] bg-[#15171C] px-2 py-0.5 rounded-md border border-white/[0.05] shadow-neu-inset">
                      {card.courseCode}
                    </span>
                    <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-md bg-[#252A33] text-[#F5F7FA] border border-white/[0.05]">
                      {card.category}
                    </span>
                    <span className="text-xs text-[#98A2B3]">
                      {card.topic}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#F5F7FA] mt-1.5">
                    {card.title}
                  </h3>
                </div>

                <div className="flex items-center space-x-1">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      triggerHaptic('short');
                      onToggleFavorite(card.id);
                    }}
                    className="p-1.5 rounded-lg text-[#98A2B3] hover:text-amber-400 transition-colors"
                  >
                    <Star
                      className={`w-4 h-4 ${
                        card.isFavorite ? 'text-amber-400 fill-amber-400' : 'text-[#98A2B3]'
                      }`}
                    />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteCard(card.id);
                    }}
                    className="p-1.5 rounded-lg text-[#98A2B3] hover:text-[#D97979] transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Formula / Content Block */}
              <div className="p-3 rounded-[16px] bg-[#171A20] border border-white/[0.05] shadow-neu-inset font-mono text-xs text-[#86A88D] whitespace-pre-wrap leading-relaxed overflow-x-auto">
                {card.content}
              </div>

              {/* Notes / Example */}
              {card.exampleOrNotes && (
                <p className="text-xs text-[#98A2B3] leading-relaxed">
                  <span className="text-[#8EA6C4] font-medium">Note: </span>
                  {card.exampleOrNotes}
                </p>
              )}

              {/* Tags */}
              {card.tags && card.tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-white/[0.04]">
                  {card.tags.map((tag) => (
                    <button
                      key={tag}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectTag && onSelectTag(tag);
                      }}
                      className="text-[10px] px-2 py-0.5 rounded-full bg-[#171A20] text-[#98A2B3] hover:text-[#8EA6C4] border border-white/[0.04] shadow-neu-btn transition-all"
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Add Card Modal */}
      {isAddModalOpen && (
        <EduModal
          isOpen={true}
          onClose={() => setIsAddModalOpen(false)}
          title="Add Revision Card"
          subtitle="Formulas, definitions, and high-yield concepts"
          maxWidth="md"
        >
          <form onSubmit={handleCreateCard} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <EduInput
                label="Course Code *"
                placeholder="e.g. MAT2001 or PHY101"
                value={newCourseCode}
                onChange={(e) => setNewCourseCode(e.target.value.toUpperCase())}
                required
              />
              <EduInput
                label="Topic *"
                placeholder="e.g. Fourier Transform or Ohm's Law"
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <EduSelect
                label="Card Category *"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as any)}
                options={[
                  { value: 'formula', label: 'Formula / Equation' },
                  { value: 'definition', label: 'Definition' },
                  { value: 'concept', label: 'Key Concept' },
                  { value: 'rule', label: 'Important Rule / Law' },
                  { value: 'shortcut', label: 'Shortcut / Trick' },
                ]}
              />

              <EduInput
                label="Card Title *"
                placeholder="e.g. Integration by Parts Formula"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                required
              />
            </div>

            <EduTextArea
              label="Formula Expression / Core Rule *"
              placeholder="e.g. ∫ u dv = u v - ∫ v du"
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              rows={3}
              required
            />

            <EduTextArea
              label="Quick Example or Condition (Optional)"
              placeholder="e.g. Choose u using the LIATE rule (Logarithmic, Inverse, Algebraic, Trig, Exp)"
              value={newExample}
              onChange={(e) => setNewExample(e.target.value)}
              rows={2}
            />

            <EduInput
              label="Tags (Comma separated)"
              placeholder="Calculus, Integrals, Midterm"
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
                Save Card
              </button>
            </div>
          </form>
        </EduModal>
      )}

      {/* AI Flashcard Generator Modal */}
      {isAIGeneratorOpen && (
        <EduModal
          isOpen={true}
          onClose={() => !isAIGenerating && setIsAIGeneratorOpen(false)}
          title="AI Revision Card Generator"
          subtitle="Extract high-yield formulas & concepts using Google Gemini"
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
                value={aiCourseCode}
                onChange={(e) => setAiCourseCode(e.target.value)}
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
                label="Card Type"
                value={aiCardCategory}
                onChange={(e) => setAiCardCategory(e.target.value as any)}
                options={[
                  { value: 'formula', label: 'Formula & Derivation' },
                  { value: 'concept', label: 'Core Concept' },
                  { value: 'definition', label: 'Standard Definition' },
                  { value: 'shortcut', label: 'Shortcut / Heuristic' },
                ]}
              />
            </div>

            <EduInput
              label="Topic or Module Focus (Optional)"
              placeholder="e.g. Eigenvalues, Fourier Transform, TCP Windowing..."
              value={aiTopicOrModule}
              onChange={(e) => setAiTopicOrModule(e.target.value)}
            />

            <EduSelect
              label="Cards to Generate"
              value={String(aiCardCount)}
              onChange={(e) => setAiCardCount(Number(e.target.value))}
              options={[
                { value: '3', label: '3 High-Yield Cards' },
                { value: '5', label: '5 High-Yield Cards' },
              ]}
            />

            <div className="p-3 rounded-[16px] bg-[#171A20] border border-white/[0.04] text-[11px] text-[#98A2B3] leading-relaxed">
              <span className="font-semibold text-[#86A88D]">Powered by Gemini AI:</span> Analyzes course syllabus and module requirements to create memorable, concise revision cards with formulas, real-world examples, and exam hints.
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
                onClick={handleAIGenerateCards}
                disabled={isAIGenerating}
                className="px-5 py-2.5 rounded-[18px] bg-[#86A88D] hover:bg-[#9EC4A5] text-[#15171C] text-xs font-semibold shadow-neu-accent flex items-center space-x-1.5 disabled:opacity-50"
              >
                {isAIGenerating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Generating Cards...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Generate Revision Cards</span>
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
