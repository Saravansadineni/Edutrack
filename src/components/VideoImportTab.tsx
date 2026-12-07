import React, { useState, useRef } from 'react';
import {
  UploadCloud,
  FileText,
  Video,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Check,
  Trash2,
  Key,
  Globe,
  Plus,
  Image as ImageIcon,
  FileSpreadsheet,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { ClassItem, TabType } from '../types';
import {
  extractHtmlFromMht,
  parseTimetableFromHtml,
  parseMhtWithGemini,
  extractFramesFromVideo,
  parseTimetableWithGemini,
  parseTimetableFromImage,
  parseTimetableFromPdf,
  convertCandidatesToClassItems,
  ExtractedFrame,
  ParsedClassCandidate,
} from '../services/videoParserService';
import { EduTimePicker } from './ui/EduTimePicker';
import { EduSelect } from './ui/EduSelect';

interface VideoImportTabProps {
  apiKey?: string;
  onImportClasses: (newClasses: ClassItem[], mode: 'replace' | 'merge') => void;
  onNavigate: (tab: TabType) => void;
  onOpenSettings: () => void;
}

const DAYS_OF_WEEK = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export const VideoImportTab: React.FC<VideoImportTabProps> = ({
  apiKey,
  onImportClasses,
  onNavigate,
  onOpenSettings,
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileType, setFileType] = useState<'pdf' | 'image' | 'mht' | 'video' | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // MHT specific state
  const [rawHtml, setRawHtml] = useState<string | null>(null);
  const [, setMhtSnippet] = useState<string | null>(null);
  const [parseMethod, setParseMethod] = useState<'gemini' | 'local' | null>(null);

  // Video specific state
  const [, setVideoUrl] = useState<string | null>(null);
  const [, setExtractedFrames] = useState<ExtractedFrame[]>([]);

  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [parsedCandidates, setParsedCandidates] = useState<ParsedClassCandidate[]>([]);
  const [importMode, setImportMode] = useState<'replace' | 'merge'>('merge');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processUploadedFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processUploadedFile(file);
    }
  };

  const getEffectiveApiKey = (): string => {
    if (apiKey && apiKey.trim()) return apiKey.trim();
    try {
      const saved = localStorage.getItem('klas_settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.apiKey && typeof parsed.apiKey === 'string' && parsed.apiKey.trim()) {
          return parsed.apiKey.trim();
        }
      }
    } catch {}
    return '';
  };

  const processUploadedFile = async (file: File) => {
    setErrorMessage(null);
    setSelectedFile(file);
    setIsProcessing(true);
    setParsedCandidates([]);

    const effectiveKey = getEffectiveApiKey();

    const fileName = file.name.toLowerCase();
    const isPdf = fileName.endsWith('.pdf');
    const isImage = /\.(jpe?g|png|webp|bmp)$/i.test(fileName);
    const isMht =
      fileName.endsWith('.mht') ||
      fileName.endsWith('.mhtml') ||
      fileName.endsWith('.html') ||
      fileName.endsWith('.htm');

    // 1. PDF Timetable Parsing
    if (isPdf) {
      setFileType('pdf');
      setVideoUrl(null);
      setPreviewUrl(null);
      setExtractedFrames([]);

      if (!effectiveKey) {
        setIsProcessing(false);
        setErrorMessage(
          'Please configure your Google Gemini API key in Settings to analyze PDF timetables with AI OCR.'
        );
        return;
      }

      try {
        const candidates = await parseTimetableFromPdf(file, effectiveKey);
        if (candidates.length > 0) {
          setParsedCandidates(candidates);
          setParseMethod('gemini');
        } else {
          setErrorMessage('No timetable schedule was found in this PDF.');
          setParsedCandidates([]);
          setParseMethod(null);
        }
      } catch (err) {
        console.error('PDF parsing error:', err);
        setErrorMessage(
          `Failed to parse PDF with Gemini: ${err instanceof Error ? err.message : 'Unknown error'}`
        );
        setParsedCandidates([]);
        setParseMethod(null);
      } finally {
        setIsProcessing(false);
      }
      return;
    }

    // 2. Image Timetable Parsing (JPG, PNG, WEBP)
    if (isImage) {
      setFileType('image');
      setVideoUrl(null);
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
      setExtractedFrames([]);

      if (!effectiveKey) {
        setIsProcessing(false);
        setErrorMessage(
          'Please enter your Google Gemini API key in Settings to scan image timetables using Gemini Vision.'
        );
        return;
      }

      try {
        const candidates = await parseTimetableFromImage(file, effectiveKey);
        if (candidates.length > 0) {
          setParsedCandidates(candidates);
          setParseMethod('gemini');
        } else {
          setErrorMessage('No schedule was recognized in this image.');
          setParsedCandidates([]);
          setParseMethod(null);
        }
      } catch (err) {
        console.error('Image timetable parsing error:', err);
        setErrorMessage(
          `Failed to parse Image with Gemini: ${err instanceof Error ? err.message : 'Unknown error'}`
        );
        setParsedCandidates([]);
        setParseMethod(null);
      } finally {
        setIsProcessing(false);
      }
      return;
    }

    // 3. MHT / Web Archive Parsing
    if (isMht) {
      setFileType('mht');
      setVideoUrl(null);
      setPreviewUrl(null);
      setExtractedFrames([]);

      try {
        const rawText = await file.text();
        const extractedHtml = extractHtmlFromMht(rawText);
        setRawHtml(extractedHtml);
        setMhtSnippet(extractedHtml.slice(0, 600) + '...');

        let geminiError = '';
        // Try Gemini AI parsing if key present
        if (effectiveKey) {
          try {
            const candidates = await parseMhtWithGemini(extractedHtml, effectiveKey);
            if (candidates.length > 0) {
              setParsedCandidates(candidates);
              setParseMethod('gemini');
              setIsProcessing(false);
              return;
            }
          } catch (aiErr) {
            console.warn('Gemini MHT error, trying local table parser:', aiErr);
            geminiError = aiErr instanceof Error ? aiErr.message : String(aiErr);
          }
        }

        // Fallback to table grid parser
        const candidates = parseTimetableFromHtml(extractedHtml);
        if (candidates.length > 0) {
          setParsedCandidates(candidates);
          setParseMethod('local');
        } else {
          setErrorMessage(
            geminiError
              ? `Gemini AI: ${geminiError}. Local table parser also found no recognized timetable grid.`
              : 'We decoded your file, but found no recognized timetable schedule. Please ensure the timetable is clearly visible.'
          );
          setParsedCandidates([]);
          setParseMethod(null);
        }
      } catch (err) {
        console.error('Error reading .MHT file:', err);
        setErrorMessage('Failed to read .MHT archive. Please check file format.');
      } finally {
        setIsProcessing(false);
      }
      return;
    }

    // 4. Video Mode (.mov, .mp4)
    setFileType('video');
    setRawHtml(null);
    setPreviewUrl(null);
    const url = URL.createObjectURL(file);
    setVideoUrl(url);

    try {
      const frames = await extractFramesFromVideo(file, 3);
      setExtractedFrames(frames);

      if (effectiveKey) {
        try {
          const candidates = await parseTimetableWithGemini(frames, effectiveKey);
          setParsedCandidates(candidates);
          setParseMethod('gemini');
        } catch (aiErr) {
          console.warn('Video AI error:', aiErr);
          setErrorMessage(
            `Video AI analysis failed: ${aiErr instanceof Error ? aiErr.message : 'Unknown error'}`
          );
          setParsedCandidates([]);
          setParseMethod(null);
        }
      } else {
        setErrorMessage('Connect your Google Gemini API key in Settings to extract timetable from video.');
        setParsedCandidates([]);
        setParseMethod(null);
      }
    } catch (err) {
      console.error('Error processing video:', err);
      setErrorMessage('Could not decode video frames.');
      setParsedCandidates([]);
      setParseMethod(null);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReParseWithGemini = async () => {
    const effectiveKey = getEffectiveApiKey();
    if (!effectiveKey) {
      onOpenSettings();
      return;
    }
    if (!selectedFile && !rawHtml) return;

    setIsProcessing(true);
    setErrorMessage(null);
    try {
      if (fileType === 'pdf' && selectedFile) {
        const candidates = await parseTimetableFromPdf(selectedFile, effectiveKey);
        setParsedCandidates(candidates);
        setParseMethod('gemini');
      } else if (fileType === 'image' && selectedFile) {
        const candidates = await parseTimetableFromImage(selectedFile, effectiveKey);
        setParsedCandidates(candidates);
        setParseMethod('gemini');
      } else if (fileType === 'mht' && rawHtml) {
        const candidates = await parseMhtWithGemini(rawHtml, effectiveKey);
        setParsedCandidates(candidates);
        setParseMethod('gemini');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI parsing error';
      setErrorMessage(`Gemini AI parsing failed: ${msg}.`);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCandidateChange = (
    index: number,
    field: keyof ParsedClassCandidate,
    value: string
  ) => {
    setParsedCandidates((prev) => {
      const updated = [...prev];
      if (field === 'dayName') {
        const dayMap: Record<string, number> = {
          sunday: 0,
          monday: 1,
          tuesday: 2,
          wednesday: 3,
          thursday: 4,
          friday: 5,
          saturday: 6,
        };
        const dayOfWeek = dayMap[value.toLowerCase()] !== undefined ? dayMap[value.toLowerCase()] : 1;
        updated[index] = {
          ...updated[index],
          dayName: value,
          dayOfWeek,
        };
      } else {
        updated[index] = { ...updated[index], [field]: value };
      }
      return updated;
    });
  };

  const handleAddCandidate = () => {
    setParsedCandidates((prev) => [
      ...prev,
      {
        dayName: 'Monday',
        dayOfWeek: 1,
        code: 'CS 101',
        title: 'New Class',
        startTime: '09:00',
        endTime: '09:50',
        room: 'Room A-101',
        instructor: '',
        classType: 'theory',
      },
    ]);
  };

  const handleRemoveCandidate = (index: number) => {
    setParsedCandidates((prev) => prev.filter((_, i) => i !== index));
  };

  const handleConfirmImport = () => {
    if (parsedCandidates.length === 0) return;
    const newClasses = convertCandidatesToClassItems(parsedCandidates);
    onImportClasses(newClasses, importMode);

    confetti({
      particleCount: 80,
      spread: 60,
      origin: { y: 0.7 },
    });

    onNavigate('schedule');
  };

  return (
    <div className="space-y-4 pb-28 font-sans">
      {/* Introduction Card */}
      <div className="p-4 rounded-[22px] bg-[#1D2128] border border-white/[0.05] space-y-2.5 shadow-neu-raised">
        <div className="flex items-center space-x-2 text-[#8EA6C4]">
          <FileSpreadsheet className="w-5 h-5 text-[#8EA6C4]" />
          <h2 className="font-semibold text-sm text-[#F5F7FA]">Import Timetable (PDF, Image, MHT & Video)</h2>
        </div>
        <p className="text-xs text-[#98A2B3] leading-relaxed">
          Upload your semester schedule in <strong className="text-[#F5F7FA]">PDF</strong>, take a photo or upload a <strong className="text-[#F5F7FA]">JPG/PNG</strong> screenshot, or import <strong className="text-[#F5F7FA]">.MHT / .MOV</strong>. EduTrack extracts every individual lecture cleanly!
        </p>

        {/* Supported format chips */}
        <div className="flex items-center space-x-2 pt-1 text-[11px] text-[#98A2B3] flex-wrap gap-y-1.5">
          <span className="px-2.5 py-1 rounded-full bg-[#171A20] text-[#F5F7FA] border border-white/[0.05] shadow-neu-inset font-medium flex items-center space-x-1.5">
            <FileText className="w-3 h-3 text-[#8EA6C4]" />
            <span>PDF Schedule</span>
          </span>
          <span className="px-2.5 py-1 rounded-full bg-[#171A20] text-[#F5F7FA] border border-white/[0.05] shadow-neu-inset font-medium flex items-center space-x-1.5">
            <ImageIcon className="w-3 h-3 text-[#86A88D]" />
            <span>JPG / PNG Photo</span>
          </span>
          <span className="px-2.5 py-1 rounded-full bg-[#171A20] text-[#F5F7FA] border border-white/[0.05] shadow-neu-inset font-medium flex items-center space-x-1.5">
            <Globe className="w-3 h-3 text-sky-400" />
            <span>.MHT Web Archive</span>
          </span>
          <span className="px-2.5 py-1 rounded-full bg-[#171A20] text-[#F5F7FA] border border-white/[0.05] shadow-neu-inset font-medium flex items-center space-x-1.5">
            <Video className="w-3 h-3 text-amber-400" />
            <span>Video (.MOV)</span>
          </span>
        </div>
      </div>

      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className="cursor-pointer p-6 rounded-[22px] border-2 border-dashed border-white/[0.1] hover:border-[#8EA6C4]/60 bg-[#171A20] hover:bg-[#1D2128] shadow-neu-inset transition-all text-center space-y-3 group"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.webp,.mht,.mhtml,.html,.htm,message/rfc822,.mov,.mp4,video/quicktime,video/mp4"
          className="hidden"
          onChange={handleFileChange}
        />

        <div className="w-14 h-14 rounded-[18px] bg-[#1D2128] group-hover:bg-[#252A33] text-[#8EA6C4] flex items-center justify-center mx-auto transition-all shadow-neu-raised border border-white/[0.05]">
          <UploadCloud className="w-7 h-7 text-[#8EA6C4]" />
        </div>

        <div>
          <p className="text-sm font-semibold text-[#F5F7FA] group-hover:text-[#8EA6C4] transition-colors">
            {selectedFile ? selectedFile.name : 'Tap to select or drop timetable document'}
          </p>
          <p className="text-xs text-[#98A2B3] mt-1">
            Supports <strong className="text-[#F5F7FA]">PDF</strong>, <strong className="text-[#F5F7FA]">JPG, PNG</strong> photo, <strong className="text-[#F5F7FA]">.MHT</strong> web archive & <strong className="text-[#F5F7FA]">.MOV</strong>
          </p>
        </div>

        <div className="pt-1">
          <span className="inline-block px-4 py-2 rounded-[18px] bg-[#1D2128] text-xs font-medium text-[#F5F7FA] border border-white/[0.06] shadow-neu-btn group-hover:border-[#8EA6C4]/40 transition-all">
            Browse Files (PDF, Images, MHT, Video)
          </span>
        </div>
      </div>

      {/* API Key prompt */}
      {!getEffectiveApiKey() && (
        <div className="p-3.5 rounded-[22px] bg-[#1D2128] border border-white/[0.05] flex items-center justify-between text-xs shadow-neu-raised">
          <div className="flex items-center space-x-2.5 text-[#98A2B3]">
            <Key className="w-4 h-4 text-[#8EA6C4] shrink-0" />
            <span>Connect your Google Gemini API key for intelligent AI timetable OCR.</span>
          </div>
          <button
            onClick={onOpenSettings}
            className="px-3.5 py-1.5 rounded-[18px] bg-[#8EA6C4] hover:bg-[#9eb4cf] text-[#15171C] font-semibold shrink-0 ml-2 shadow-neu-accent active:shadow-neu-inset transition-all"
          >
            Settings
          </button>
        </div>
      )}

      {/* Error message */}
      {errorMessage && (
        <div className="p-3.5 rounded-[22px] bg-[#D97979]/15 border border-[#D97979]/30 text-[#D97979] text-xs flex items-center space-x-2.5 shadow-neu-raised">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Image Preview if user uploaded a photo */}
      {fileType === 'image' && previewUrl && (
        <div className="p-4 rounded-[22px] bg-[#1D2128] border border-white/[0.05] space-y-2.5 shadow-neu-raised">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#F5F7FA] flex items-center space-x-1.5">
              <ImageIcon className="w-3.5 h-3.5 text-[#8EA6C4]" />
              <span>Timetable Photo Preview</span>
            </span>
            {apiKey && (
              <button
                onClick={handleReParseWithGemini}
                className="px-3 py-1.5 rounded-[18px] bg-[#1D2128] hover:bg-[#252A33] text-[#8EA6C4] text-[11px] font-medium border border-white/[0.06] shadow-neu-btn flex items-center space-x-1.5 active:shadow-neu-inset transition-all"
              >
                <Sparkles className="w-3 h-3" />
                <span>Re-scan with AI</span>
              </button>
            )}
          </div>
          <div className="rounded-[18px] overflow-hidden bg-[#171A20] max-h-56 border border-white/[0.05] shadow-neu-inset">
            <img src={previewUrl} alt="Timetable preview" className="w-full h-full object-contain" />
          </div>
        </div>
      )}

      {/* Processing Spinner */}
      {isProcessing && (
        <div className="p-8 rounded-[22px] bg-[#1D2128] border border-white/[0.05] text-center space-y-3 shadow-neu-raised">
          <div className="w-10 h-10 border-3 border-[#8EA6C4] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-[#F5F7FA]">
            {fileType === 'pdf'
              ? 'Analyzing PDF Schedule with Gemini AI...'
              : fileType === 'image'
              ? 'Scanning Timetable Photo with Gemini Vision...'
              : fileType === 'mht'
              ? 'Extracting Grid Structure from Web Archive...'
              : 'Processing Timetable Frames...'}
          </p>
          <p className="text-xs text-[#98A2B3]">
            Extracting individual classes, time slots, course codes, and venues without combining subjects.
          </p>
        </div>
      )}

      {/* Parsed Classes Candidate Review Table */}
      {parsedCandidates.length > 0 && !isProcessing && (
        <div className="p-4 rounded-[22px] bg-[#1D2128] border border-white/[0.05] space-y-4 shadow-neu-raised">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="font-semibold text-sm text-[#F5F7FA] flex items-center space-x-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#86A88D]" />
                  <span>Recognized Classes ({parsedCandidates.length})</span>
                </h3>
                {parseMethod === 'gemini' && (
                  <span className="px-2 py-0.5 rounded-full bg-[#8EA6C4]/15 text-[#8EA6C4] border border-[#8EA6C4]/25 text-[10px] font-medium flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-[#8EA6C4]" />
                    <span>Gemini AI</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-[#98A2B3] mt-0.5">
                Every class session is separated into its own slot. You can edit any field before importing.
              </p>
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={handleAddCandidate}
                className="px-3 py-1.5 rounded-[18px] bg-[#1D2128] hover:bg-[#252A33] text-[#F5F7FA] border border-white/[0.06] shadow-neu-btn active:shadow-neu-inset text-xs font-medium flex items-center space-x-1.5 transition-all"
                title="Add class manually"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
              <button
                onClick={() => setParsedCandidates([])}
                className="text-xs text-[#98A2B3] hover:text-[#D97979] flex items-center space-x-1 p-1 transition-colors"
                title="Clear"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Editable List of candidates */}
          <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
            {parsedCandidates.map((cand, idx) => (
              <div
                key={idx}
                className={`p-3.5 rounded-[18px] bg-[#171A20] border space-y-2.5 text-xs shadow-neu-inset transition-colors ${
                  cand.isUncertain
                    ? 'border-amber-500/40 bg-amber-500/5'
                    : 'border-white/[0.05] hover:border-white/[0.08]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2 flex-wrap gap-y-1.5">
                    {/* Day Selector using custom dropdown */}
                    <div className="w-28">
                      <EduSelect
                        value={cand.dayName}
                        onChange={(val) => handleCandidateChange(idx, 'dayName', val)}
                        options={DAYS_OF_WEEK.map((d) => ({ value: d, label: d }))}
                      />
                    </div>

                    {/* Time Pickers using EduTimePicker with clock face dial */}
                    <div className="flex items-center space-x-1">
                      <div className="w-22">
                        <EduTimePicker
                          value={cand.startTime}
                          onChange={(newTime) => handleCandidateChange(idx, 'startTime', newTime)}
                        />
                      </div>
                      <span className="text-[#98A2B3] font-bold">-</span>
                      <div className="w-22">
                        <EduTimePicker
                          value={cand.endTime}
                          onChange={(newTime) => handleCandidateChange(idx, 'endTime', newTime)}
                        />
                      </div>
                    </div>

                    {/* Class Type: Theory vs Lab vs Tutorial */}
                    <div className="w-24">
                      <EduSelect
                        value={cand.classType || 'theory'}
                        onChange={(val) => handleCandidateChange(idx, 'classType', val)}
                        options={[
                          { value: 'theory', label: 'Theory' },
                          { value: 'lab', label: 'Lab' },
                          { value: 'tutorial', label: 'Tutorial' },
                        ]}
                      />
                    </div>

                    {/* Uncertainty alert badge */}
                    {cand.isUncertain && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-medium flex items-center gap-1">
                        <AlertCircle className="w-3 h-3 text-amber-300 shrink-0" />
                        <span>Check details</span>
                      </span>
                    )}
                  </div>

                  <button
                    onClick={() => handleRemoveCandidate(idx)}
                    className="p-1.5 text-[#98A2B3] hover:text-[#D97979] rounded-xl transition-colors shrink-0"
                    title="Remove item"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={cand.code}
                    onChange={(e) => handleCandidateChange(idx, 'code', e.target.value)}
                    placeholder="Course Code"
                    className="bg-[#15171C] border border-white/[0.06] rounded-[14px] px-3 py-1.5 text-[#F5F7FA] font-mono shadow-neu-inset focus:border-[#8EA6C4]/60 focus:outline-none transition-all"
                  />
                  <input
                    type="text"
                    value={cand.title}
                    onChange={(e) => handleCandidateChange(idx, 'title', e.target.value)}
                    placeholder="Course Name"
                    className="bg-[#15171C] border border-white/[0.06] rounded-[14px] px-3 py-1.5 text-[#F5F7FA] font-medium shadow-neu-inset focus:border-[#8EA6C4]/60 focus:outline-none transition-all"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={cand.room}
                    onChange={(e) => handleCandidateChange(idx, 'room', e.target.value)}
                    placeholder="Room/Venue (e.g. Room A-302)"
                    className="bg-[#15171C] border border-white/[0.06] rounded-[14px] px-3 py-1.5 text-[#F5F7FA] shadow-neu-inset focus:border-[#8EA6C4]/60 focus:outline-none transition-all"
                  />
                  <input
                    type="text"
                    value={cand.instructor}
                    onChange={(e) => handleCandidateChange(idx, 'instructor', e.target.value)}
                    placeholder="Instructor / Faculty"
                    className="bg-[#15171C] border border-white/[0.06] rounded-[14px] px-3 py-1.5 text-[#F5F7FA] shadow-neu-inset focus:border-[#8EA6C4]/60 focus:outline-none transition-all"
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Import mode switch & Confirmation */}
          <div className="pt-2 border-t border-white/[0.05] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#98A2B3] font-medium">Import Strategy:</span>
              <div className="flex rounded-[18px] bg-[#171A20] p-1 border border-white/[0.05] shadow-neu-inset">
                <button
                  onClick={() => setImportMode('merge')}
                  className={`px-3 py-1.5 rounded-[14px] font-medium transition-all ${
                    importMode === 'merge'
                      ? 'bg-[#1D2128] text-[#F5F7FA] shadow-neu-raised'
                      : 'text-[#98A2B3] hover:text-[#F5F7FA]'
                  }`}
                >
                  Merge
                </button>
                <button
                  onClick={() => setImportMode('replace')}
                  className={`px-3 py-1.5 rounded-[14px] font-medium transition-all ${
                    importMode === 'replace'
                      ? 'bg-[#D97979] text-[#15171C] shadow-neu-raised font-semibold'
                      : 'text-[#98A2B3] hover:text-[#F5F7FA]'
                  }`}
                >
                  Replace All
                </button>
              </div>
            </div>

            <button
              onClick={handleConfirmImport}
              className="w-full py-3 px-4 rounded-[18px] bg-[#8EA6C4] hover:bg-[#9eb4cf] text-[#15171C] font-semibold text-xs flex items-center justify-center space-x-2 shadow-neu-accent active:shadow-neu-inset active:scale-[0.99] transition-all"
            >
              <Check className="w-4 h-4" />
              <span>Import {parsedCandidates.length} Classes to EduTrack</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
