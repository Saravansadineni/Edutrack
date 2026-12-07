import React from 'react';
import {
  Tag,
  BookOpen,
  FileText,
  CheckSquare,
  HelpCircle,
  FileCode2,
  Calendar,
  ExternalLink,
  Layers,
  ArrowRight,
} from 'lucide-react';
import {
  ClassNote,
  QuestionPaper,
  BankQuestion,
  Assignment,
  RevisionCard,
  ClassItem,
} from '../types';
import { getLinkedKnowledgeForTag } from '../services/knowledgeService';
import { EduModal } from './ui/EduModal';

interface ConnectedTopicModalProps {
  tag: string | null;
  isOpen: boolean;
  onClose: () => void;
  data: {
    notes: ClassNote[];
    questionPapers: QuestionPaper[];
    bankQuestions: BankQuestion[];
    assignments: Assignment[];
    revisionCards: RevisionCard[];
    classes: ClassItem[];
  };
  onSelectSubTag?: (newTag: string) => void;
  onNavigateToTab?: (tab: any) => void;
}

export const ConnectedTopicModal: React.FC<ConnectedTopicModalProps> = ({
  tag,
  isOpen,
  onClose,
  data,
  onSelectSubTag,
  onNavigateToTab,
}) => {
  if (!tag || !isOpen) return null;

  const linked = getLinkedKnowledgeForTag(tag, data);

  const totalLinkedItems =
    linked.notes.length +
    linked.papers.length +
    linked.questions.length +
    linked.assignments.length +
    linked.revisionCards.length;

  return (
    <EduModal
      isOpen={isOpen}
      onClose={onClose}
      title={`Topic: #${tag}`}
      subtitle={`Connected Knowledge Hub • ${totalLinkedItems} linked resources`}
      icon={<Tag className="w-4 h-4 text-[#8EA6C4]" />}
      maxWidth="md"
    >
      <div className="space-y-4 font-sans text-xs max-h-[75vh] overflow-y-auto pr-1">
        {/* Related Tags Chips */}
        {linked.relatedTags.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-[10px] uppercase tracking-wider font-semibold text-[#8EA6C4]">
              Related Topics & Tags
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {linked.relatedTags.map((rt) => (
                <button
                  key={rt}
                  onClick={() => onSelectSubTag && onSelectSubTag(rt)}
                  className="px-2.5 py-1 rounded-full bg-[#171A20] text-[#98A2B3] hover:text-[#8EA6C4] border border-white/[0.05] shadow-neu-btn active:shadow-neu-inset text-[11px] transition-all"
                >
                  #{rt}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 1. Linked Notes */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-[11px] uppercase tracking-wider font-semibold text-[#8EA6C4] flex items-center space-x-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              <span>Lecture Notes ({linked.notes.length})</span>
            </h4>
            {onNavigateToTab && linked.notes.length > 0 && (
              <button
                onClick={() => {
                  onClose();
                  onNavigateToTab('notes');
                }}
                className="text-[10px] text-[#8EA6C4] hover:underline"
              >
                Open Notes →
              </button>
            )}
          </div>

          {linked.notes.length === 0 ? (
            <p className="text-[#98A2B3] italic text-xs">No notes tagged with #{tag}.</p>
          ) : (
            <div className="space-y-1.5">
              {linked.notes.map((n) => (
                <div
                  key={n.id}
                  className="p-2.5 rounded-[16px] bg-[#171A20] border border-white/[0.04] shadow-neu-inset space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#F5F7FA] truncate">{n.title}</span>
                    <span className="text-[10px] font-mono text-[#8EA6C4]">{n.courseCode}</span>
                  </div>
                  <p className="text-[11px] text-[#98A2B3] line-clamp-2">
                    {n.content || (n.fileName ? `Attachment: ${n.fileName}` : 'Note document')}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 2. Linked Assignments */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-[11px] uppercase tracking-wider font-semibold text-[#8EA6C4] flex items-center space-x-1.5">
              <CheckSquare className="w-3.5 h-3.5" />
              <span>Assignments ({linked.assignments.length})</span>
            </h4>
            {onNavigateToTab && linked.assignments.length > 0 && (
              <button
                onClick={() => {
                  onClose();
                  onNavigateToTab('tasks');
                }}
                className="text-[10px] text-[#8EA6C4] hover:underline"
              >
                Open Tasks →
              </button>
            )}
          </div>

          {linked.assignments.length === 0 ? (
            <p className="text-[#98A2B3] italic text-xs">No assignments mentioning #{tag}.</p>
          ) : (
            <div className="space-y-1.5">
              {linked.assignments.map((a) => (
                <div
                  key={a.id}
                  className="p-2.5 rounded-[16px] bg-[#171A20] border border-white/[0.04] shadow-neu-inset flex items-center justify-between"
                >
                  <span className="text-xs text-[#F5F7FA] font-medium">{a.title}</span>
                  <span className="text-[10px] uppercase font-semibold text-[#8EA6C4]">{a.priority}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 3. Linked PYQ Bank Questions */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-[11px] uppercase tracking-wider font-semibold text-[#8EA6C4] flex items-center space-x-1.5">
              <HelpCircle className="w-3.5 h-3.5" />
              <span>PYQ Questions ({linked.questions.length})</span>
            </h4>
            {onNavigateToTab && linked.questions.length > 0 && (
              <button
                onClick={() => {
                  onClose();
                  onNavigateToTab('questions');
                }}
                className="text-[10px] text-[#8EA6C4] hover:underline"
              >
                Open Question Bank →
              </button>
            )}
          </div>

          {linked.questions.length === 0 ? (
            <p className="text-[#98A2B3] italic text-xs">No exam questions for #{tag}.</p>
          ) : (
            <div className="space-y-1.5">
              {linked.questions.map((q) => (
                <div
                  key={q.id}
                  className="p-2.5 rounded-[16px] bg-[#171A20] border border-white/[0.04] shadow-neu-inset space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold text-[#86A88D]">{q.marks} Marks • {q.module}</span>
                    <span className="text-[10px] text-[#98A2B3] font-mono">{q.year}</span>
                  </div>
                  <p className="text-xs text-[#F5F7FA] line-clamp-2">{q.questionText}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 4. Linked Formula & Revision Cards */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-[11px] uppercase tracking-wider font-semibold text-[#8EA6C4] flex items-center space-x-1.5">
              <FileCode2 className="w-3.5 h-3.5" />
              <span>Formula & Revision Cards ({linked.revisionCards.length})</span>
            </h4>
            {onNavigateToTab && linked.revisionCards.length > 0 && (
              <button
                onClick={() => {
                  onClose();
                  onNavigateToTab('revision');
                }}
                className="text-[10px] text-[#8EA6C4] hover:underline"
              >
                Open Cards →
              </button>
            )}
          </div>

          {linked.revisionCards.length === 0 ? (
            <p className="text-[#98A2B3] italic text-xs">No revision cards for #{tag}.</p>
          ) : (
            <div className="space-y-1.5">
              {linked.revisionCards.map((r) => (
                <div
                  key={r.id}
                  className="p-2.5 rounded-[16px] bg-[#171A20] border border-white/[0.04] shadow-neu-inset space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-xs text-[#F5F7FA]">{r.title}</span>
                    <span className="text-[10px] uppercase font-semibold text-[#8EA6C4]">{r.category}</span>
                  </div>
                  <pre className="text-[11px] font-mono text-[#86A88D] bg-[#15171C] p-1.5 rounded-lg border border-white/[0.04] overflow-x-auto whitespace-pre-wrap">
                    {r.content}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </EduModal>
  );
};
