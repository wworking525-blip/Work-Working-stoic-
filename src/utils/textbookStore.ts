export interface TextbookStoreSummary {
  name: string;
  displayName: string;
  createTime?: string;
  activeDocumentsCount?: number;
}

export interface IndexedTextbookDoc {
  id: string;
  storeName: string;
  displayName: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  indexedAt: string;
  documentName?: string;
}

export interface GroundingAttribution {
  title: string;
  snippet: string;
  uri?: string;
}

export const TRIANGULATION_SYSTEM_INSTRUCTION =
  'You are an expert medical and scientific tutor. When a user asks a question, search the provided textbooks in the store. ' +
  'If multiple sections or data points are found, triangulate and cross-reference them to ensure accuracy and highlight where definitions or mechanisms reinforce each other. ' +
  'Never copy-paste large blocks of raw text; instead, explain the concepts completely in your own clear, engaging, plain-English words suitable for medical students.';

export function sanitizeStoreDisplayName(input?: string): string {
  const cleaned = (input || '')
    .replace(/[^\w\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64);
  return cleaned || 'Medical_Textbooks_Store';
}

export function sanitizeDocumentDisplayName(filename?: string, customTitle?: string): string {
  const base = (customTitle || filename || 'Textbook Chapter')
    .replace(/\.[^.]+$/, '')
    .replace(/[^\w\s().-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return base || 'Textbook Document';
}

export function inferTextbookMimeType(filename: string, providedMimeType?: string): string {
  const lower = (filename || '').toLowerCase().trim();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.md')) return 'text/markdown';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.json')) return 'application/json';
  if (lower.endsWith('.txt')) return 'text/plain';

  const cleanProvided = (providedMimeType || '').split(';')[0].trim().toLowerCase();
  if (
    cleanProvided === 'application/pdf' ||
    cleanProvided === 'text/plain' ||
    cleanProvided === 'text/markdown' ||
    cleanProvided === 'text/csv' ||
    cleanProvided === 'application/json'
  ) {
    return cleanProvided;
  }
  return 'text/plain';
}

export function decodeBase64Payload(base64OrDataUrl: string): Buffer {
  const trimmed = base64OrDataUrl.trim();
  const commaIdx = trimmed.indexOf(',');
  const rawBase64 =
    trimmed.startsWith('data:') && commaIdx !== -1 ? trimmed.slice(commaIdx + 1) : trimmed;
  return Buffer.from(rawBase64, 'base64');
}

export function validateTextbookUploadPayload(params: {
  filename?: string;
  base64Data?: string;
  textContent?: string;
}): { valid: true; filename: string; buffer: Buffer } | { valid: false; error: string } {
  const filename = (params.filename || '').trim() || 'textbook-chapter.txt';

  if (typeof params.base64Data === 'string' && params.base64Data.trim().length > 0) {
    const buffer = decodeBase64Payload(params.base64Data);
    if (buffer.length === 0) {
      return { valid: false, error: 'Uploaded file payload is empty.' };
    }
    if (buffer.length > 25 * 1024 * 1024) {
      return { valid: false, error: 'Textbook file exceeds the 25 MB upload limit.' };
    }
    return { valid: true, filename, buffer };
  }

  if (typeof params.textContent === 'string' && params.textContent.trim().length >= 20) {
    const buffer = Buffer.from(params.textContent.trim(), 'utf-8');
    return { valid: true, filename, buffer };
  }

  return {
    valid: false,
    error: 'Please upload a PDF/TXT file or provide at least 20 characters of textbook content.',
  };
}

export function extractGroundingAttributions(response: any): GroundingAttribution[] {
  const metadata = response?.candidates?.[0]?.groundingMetadata;
  const chunks = Array.isArray(metadata?.groundingChunks) ? metadata.groundingChunks : [];
  const attributions: GroundingAttribution[] = [];
  const seen = new Set<string>();

  for (const chunk of chunks) {
    const ctx = chunk?.retrievedContext || chunk?.web;
    if (!ctx) continue;
    const title = String(ctx.title || ctx.fileSearchStore || 'Indexed Textbook Excerpt').trim();
    const snippet = String(ctx.text || ctx.snippet || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 320);
    const uri = typeof ctx.uri === 'string' ? ctx.uri : undefined;
    const dedupeKey = `${title}:${snippet.slice(0, 80)}`;
    if (!seen.has(dedupeKey) && (title || snippet)) {
      seen.add(dedupeKey);
      attributions.push({ title, snippet, uri });
    }
  }

  return attributions.slice(0, 8);
}
