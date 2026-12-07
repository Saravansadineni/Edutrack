import React from 'react';
import { Shield, Lock, Cloud, Sparkles, CheckCircle2, X, ExternalLink } from 'lucide-react';
import { EduModal } from './ui/EduModal';

interface PrivacyPolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <EduModal isOpen={isOpen} onClose={onClose} title="Privacy Policy">
      <div className="space-y-4 text-xs text-[#F5F7FA] font-sans pb-4">
        {/* Header badge */}
        <div className="p-3.5 rounded-[18px] bg-gradient-to-r from-blue-950/40 to-slate-900/60 border border-white/[0.08] flex items-center space-x-3">
          <div className="w-9 h-9 rounded-xl bg-[#8EA6C4]/20 border border-[#8EA6C4]/40 flex items-center justify-center text-[#8EA6C4] shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-[#F5F7FA]">EduTrack Privacy & Data Safety</h3>
            <p className="text-[11px] text-[#98A2B3]">Last updated: November 2026 • Local-First Architecture</p>
          </div>
        </div>

        {/* 1. Local-First Principle */}
        <section className="p-3.5 rounded-[18px] bg-[#171A20] border border-white/[0.05] space-y-2">
          <div className="flex items-center space-x-2 text-[#8EA6C4]">
            <Lock className="w-4 h-4" />
            <h4 className="font-semibold text-xs text-[#F5F7FA]">1. Local-First & On-Device Storage</h4>
          </div>
          <p className="text-[#98A2B3] leading-relaxed text-[11px]">
            EduTrack is designed from the ground up as a <strong>local-first</strong> academic planner. All your classes, timetables, attendance records, study tasks, flashcards, exams, and notes are saved directly on your phone in IndexedDB and local storage. You can use every planner feature completely offline without creating an account.
          </p>
        </section>

        {/* 2. Google Sign-In & Drive Cloud Backup */}
        <section className="p-3.5 rounded-[18px] bg-[#171A20] border border-white/[0.05] space-y-2">
          <div className="flex items-center space-x-2 text-[#8EA6C4]">
            <Cloud className="w-4 h-4" />
            <h4 className="font-semibold text-xs text-[#F5F7FA]">2. Optional Google Drive Cloud Backup</h4>
          </div>
          <p className="text-[#98A2B3] leading-relaxed text-[11px]">
            If you choose to enable cloud backup, EduTrack uses Google Sign-In to connect directly to your own Google account. We request strictly minimal permissions:
          </p>
          <ul className="space-y-1.5 pl-2 text-[11px] text-[#98A2B3]">
            <li className="flex items-start space-x-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#86A88D] mt-0.5 shrink-0" />
              <span><strong>Google Sign-In Scopes:</strong> <code className="text-[#8EA6C4] font-mono text-[10px]">openid</code>, <code className="text-[#8EA6C4] font-mono text-[10px]">email</code>, <code className="text-[#8EA6C4] font-mono text-[10px]">profile</code> for account verification.</span>
            </li>
            <li className="flex items-start space-x-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#86A88D] mt-0.5 shrink-0" />
              <span><strong>Google Drive Scope:</strong> <code className="text-[#8EA6C4] font-mono text-[10px]">drive.appdata</code> only. EduTrack CANNOT read or modify any of your personal Google Drive documents, photos, or files. It can only read and write to its own private hidden application folder.</span>
            </li>
            <li className="flex items-start space-x-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#86A88D] mt-0.5 shrink-0" />
              <span><strong>On-Device Encryption:</strong> Backup data is encrypted on your device using AES-256 before transmission. Your encryption key is never uploaded to Drive or any external server.</span>
            </li>
            <li className="flex items-start space-x-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#86A88D] mt-0.5 shrink-0" />
              <span><strong>Delete My Cloud Data:</strong> You can delete all your stored application data from your Google Drive and disconnect your account at any time in Settings.</span>
            </li>
          </ul>
        </section>

        {/* 3. Google Gemini AI & Study Tools */}
        <section className="p-3.5 rounded-[18px] bg-[#171A20] border border-white/[0.05] space-y-2">
          <div className="flex items-center space-x-2 text-indigo-400">
            <Sparkles className="w-4 h-4" />
            <h4 className="font-semibold text-xs text-[#F5F7FA]">3. Study with Gemini & Bring-Your-Own-Key</h4>
          </div>
          <p className="text-[#98A2B3] leading-relaxed text-[11px]">
            EduTrack does not operate proprietary AI servers and does not sell or harvest your academic questions.
          </p>
          <ul className="space-y-1.5 pl-2 text-[11px] text-[#98A2B3]">
            <li className="flex items-start space-x-2">
              <span className="text-indigo-400 font-bold">•</span>
              <span><strong>Study with Gemini Tab:</strong> Prompts are generated locally on your phone. When you share to Google Gemini or Gemini Notebook (formerly NotebookLM), you control what you export.</span>
            </li>
            <li className="flex items-start space-x-2">
              <span className="text-indigo-400 font-bold">•</span>
              <span><strong>Personal API Key:</strong> If you supply your personal Google AI Studio API key for in-app features (timetable scanning, doubt assistance), calls go directly from your phone to Google Generative Language API via native networking (<code className="text-[#8EA6C4] font-mono text-[10px]">CapacitorHttp</code>).</span>
            </li>
            <li className="flex items-start space-x-2">
              <span className="text-indigo-400 font-bold">•</span>
              <span><strong>Key Safety:</strong> Your API key is stored only on this phone. It is <strong>never</strong> included in Google Drive backups, analytics, or error logs.</span>
            </li>
            <li className="flex items-start space-x-2">
              <span className="text-indigo-400 font-bold">•</span>
              <span><strong>Free-Tier Notice:</strong> Under Google AI Studio free-tier terms of service, prompt content submitted to Google APIs may be reviewed by human reviewers to train and improve Google products. For sensitive data, use an enterprise or paid Google Cloud project key.</span>
            </li>
          </ul>
        </section>

        {/* 3b. Timetable Cards & Local Groups */}
        <section className="p-3.5 rounded-[18px] bg-[#171A20] border border-white/[0.05] space-y-2">
          <h4 className="font-semibold text-xs text-[#F5F7FA]">3b. Timetable Cards &amp; Local Groups</h4>
          <p className="text-[#98A2B3] leading-relaxed text-[11px]">
            • <strong>No Server:</strong> Groups and free-time comparisons run 100% locally on your device.<br />
            • <strong>User-Initiated Sharing Only:</strong> When you export a <code className="font-mono text-[#8EA6C4]">.edutrack</code> card or link, you choose whether to share busy/free blocks only (default) or include class names. Attendance percentages, marks, files, emails, and tasks are never included.
          </p>
        </section>

        {/* 4. Advertising & Under-18 Policy */}
        <section className="p-3.5 rounded-[18px] bg-[#171A20] border border-white/[0.05] space-y-2">
          <h4 className="font-semibold text-xs text-[#F5F7FA]">4. Advertising & Under-18 Protection</h4>
          <p className="text-[#98A2B3] leading-relaxed text-[11px]">
            • <strong>No Ads:</strong> EduTrack does not contain third-party advertising SDKs or user tracking trackers.<br />
            • <strong>Age Confirmation:</strong> You can confirm your age (18+) for connecting cloud backup. This flag is kept strictly in local storage and is never transmitted or sold.
          </p>
        </section>

        {/* 5. Contact & Data Deletion */}
        <section className="p-3.5 rounded-[18px] bg-[#171A20] border border-white/[0.05] space-y-2">
          <h4 className="font-semibold text-xs text-[#F5F7FA]">5. Managing and Deleting Your Data</h4>
          <p className="text-[#98A2B3] leading-relaxed text-[11px]">
            You have full ownership of your data at all times:
          </p>
          <p className="text-[#98A2B3] text-[11px]">
            • <strong>Clear Local Data:</strong> Go to Settings &rarr; Reset Data to erase all local records from this phone.<br />
            • <strong>Delete Cloud Data:</strong> Go to Settings &rarr; Delete my cloud data to permanently remove the hidden backup file from your Google Drive.
          </p>
        </section>

        <div className="pt-2 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-[14px] bg-[#8EA6C4] hover:bg-[#9eb4cf] text-[#15171C] font-semibold text-xs transition-all shadow-neu-accent active:shadow-neu-inset"
          >
            Close
          </button>
        </div>
      </div>
    </EduModal>
  );
};
