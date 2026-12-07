/**
 * File Text Extractor and Processing Utility for EduTrack
 * Extracts plain text from PDFs, text files, and documents for offline/AI consumption.
 */

export async function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Failed to read file as data URL'));
    reader.readAsDataURL(file);
  });
}

/**
 * Extract plain readable text from a File (text, markdown, code, or PDF)
 */
export async function extractTextFromFile(file: File): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  // 1. Plain text, markdown, source code, csv
  if (['txt', 'text', 'md', 'markdown', 'csv', 'json', 'py', 'js', 'ts', 'java', 'c', 'cpp', 'html', 'css'].includes(ext)) {
    try {
      const text = await file.text();
      return text.slice(0, 15000);
    } catch {
      return '';
    }
  }

  // 2. Simple PDF text extraction from stream chunks
  if (ext === 'pdf') {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      const decoder = new TextDecoder('latin1');
      const raw = decoder.decode(bytes);

      // Extract text blocks inside PDF text object markers (BT ... ET)
      const textParts: string[] = [];
      const btEtRegex = /BT[\s\S]*?ET/g;
      let match: RegExpExecArray | null;

      while ((match = btEtRegex.exec(raw)) !== null) {
        const block = match[0];
        // Look for text literals in (...) Tj or [...] TJ
        const tjRegex = /\(([^)]+)\)\s*Tj/g;
        let tjMatch: RegExpExecArray | null;
        while ((tjMatch = tjRegex.exec(block)) !== null) {
          const clean = tjMatch[1].replace(/\\([()\\])/g, '$1').trim();
          if (clean && clean.length > 1) {
            textParts.push(clean);
          }
        }

        const arrayTjRegex = /\[([^\]]+)\]\s*TJ/g;
        let arrMatch: RegExpExecArray | null;
        while ((arrMatch = arrayTjRegex.exec(block)) !== null) {
          const inner = arrMatch[1];
          const innerTjRegex = /\(([^)]+)\)/g;
          let partMatch: RegExpExecArray | null;
          while ((partMatch = innerTjRegex.exec(inner)) !== null) {
            const clean = partMatch[1].replace(/\\([()\\])/g, '$1').trim();
            if (clean && clean.length > 1) {
              textParts.push(clean);
            }
          }
        }

        if (textParts.join(' ').length > 12000) break;
      }

      if (textParts.length > 5) {
        return textParts.join(' ').replace(/\s+/g, ' ').slice(0, 12000);
      }
    } catch (err) {
      console.warn('[EduTrack FileExtractor] PDF text stream extraction failed:', err);
    }
  }

  return `[Attached Document: ${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)]`;
}

/**
 * Enhanced syllabus file reader: returns text and base64 file data for multimodal AI
 */
export async function readFileForSyllabus(file: File): Promise<{
  text: string;
  fileData?: { mimeType: string; base64: string };
  isImage: boolean;
}> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const isImage = file.type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp'].includes(ext);

  if (isImage) {
    const dataUrl = await readAsDataUrl(file);
    const parts = dataUrl.split(',');
    const base64 = parts[1] || '';
    const mimeType = file.type || 'image/jpeg';
    return {
      text: `[Syllabus Image Attached: ${file.name}]`,
      fileData: { mimeType, base64 },
      isImage: true,
    };
  }

  if (ext === 'pdf') {
    const text = await extractTextFromFile(file);
    let fileData: { mimeType: string; base64: string } | undefined;
    // If PDF is under 12MB, also pass base64 for Gemini multimodal document reading
    if (file.size <= 12 * 1024 * 1024) {
      try {
        const dataUrl = await readAsDataUrl(file);
        const parts = dataUrl.split(',');
        if (parts[1]) {
          fileData = { mimeType: 'application/pdf', base64: parts[1] };
        }
      } catch {
        // Fallback to text only
      }
    }
    return { text, fileData, isImage: false };
  }

  const text = await extractTextFromFile(file);
  return { text, isImage: false };
}
