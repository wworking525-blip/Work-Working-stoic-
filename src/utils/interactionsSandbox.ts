import path from 'path';
import crypto from 'node:crypto';
export {
  INTERACTIONS_FREE_MODEL,
  AGENT_PERSONA_OPTIONS,
  SANDBOX_PRESET_PROMPTS,
  type AgentPersonaId,
  type AgentPersonaOption,
  type AgentSandboxStep,
  type SandboxFileEntry,
  type AgentSandboxRunResponse,
  type SandboxPresetPrompt,
  type InteractionUsageMetrics,
} from './interactionsShared.ts';
import type { AgentPersonaId } from './interactionsShared.ts';

export const MAX_SANDBOX_FILE_BYTES = 1024 * 1024;
export const MAX_PYTHON_OUTPUT_CHARS = 16_000;
export const PYTHON_EXECUTION_TIMEOUT_MS = 15_000;
export const MAX_FETCH_BYTES = 200_000;
export const FETCH_TIMEOUT_MS = 8_000;

export const SANDBOX_SYSTEM_INSTRUCTION = [
  'You are Stoic Computation Agent running in an isolated per-session workspace with Python 3, web fetch, PDF creation, and file tools.',
  'When the user asks to write code, generate sequences/charts/plots, fetch public feeds (for example Hacker News via https://hacker-news.firebaseio.com/v0/topstories.json and https://hacker-news.firebaseio.com/v0/item/{id}.json), or produce a PDF:',
  '1. Use fetch_url to retrieve public web data or API responses cleanly.',
  '2. Use write_file and run_python to compute values, generate charts (save .svg or .png if plotting libraries are available, or generate clean SVG/ASCII distribution charts via standard-library Python), and verify text/CSV outputs.',
  '3. Use write_pdf whenever asked to save a report as a PDF with a crisp title, statistics, and structured sections.',
  '4. Use read_file or list_files whenever asked to verify generated file contents.',
  '5. Always ground your final answer strictly in observed tool outputs and workspace files.',
].join(' ');

export function buildPersonaSystemInstruction(persona?: AgentPersonaId): string {
  switch (persona) {
    case 'fibonacci-analyst':
      return `${SANDBOX_SYSTEM_INSTRUCTION} Active specialty: fibonacci-analyst (mathematical sequences, prime/Fibonacci analytics, distribution visualizations in SVG/ASCII, and structured PDF reports).`;
    case 'clinical-quant':
      return `${SANDBOX_SYSTEM_INSTRUCTION} Active specialty: clinical-quant (biomedical modeling, hemodynamic & acid-base calculations, tabular clinical summaries).`;
    case 'research-synthesizer':
      return `${SANDBOX_SYSTEM_INSTRUCTION} Active specialty: research-synthesizer (structured web retrieval, concise multi-source synthesis, and downloadable PDF digests).`;
    default:
      return SANDBOX_SYSTEM_INSTRUCTION;
  }
}

export function sanitizeEnvironmentId(rawId?: string): string {
  const cleaned = (rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 48);
  return cleaned || `env_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`;
}

/**
 * Resolves a relative filename inside an isolated sandbox workspace directory.
 * Rejects path traversal, absolute paths, empty paths, null bytes, and hidden dotfiles.
 */
export function resolveSandboxFilePath(envDir: string, requestedName: string): {
  safeRelativePath: string;
  absolutePath: string;
} {
  const trimmed = (requestedName || '').trim();
  if (!trimmed) {
    throw new Error('File path cannot be empty.');
  }
  if (trimmed.includes('\0')) {
    throw new Error('Invalid null byte in file path.');
  }
  if (path.isAbsolute(trimmed) || /^[a-zA-Z]:/.test(trimmed)) {
    throw new Error('Absolute file paths are not allowed inside the sandbox.');
  }

  const normalized = path.posix.normalize(trimmed.replace(/\\/g, '/'));
  if (
    !normalized ||
    normalized === '.' ||
    normalized.startsWith('../') ||
    normalized === '..' ||
    normalized.includes('/../')
  ) {
    throw new Error('Directory traversal outside the sandbox workspace is not permitted.');
  }

  const segments = normalized.split('/').filter(Boolean);
  if (segments.length === 0) {
    throw new Error('File path cannot resolve to workspace root.');
  }
  if (segments.some((seg) => seg.startsWith('.'))) {
    throw new Error('Hidden files or dot-prefixed segments are not allowed.');
  }

  const safeRelativePath = segments.join('/');
  const resolvedRoot = path.resolve(envDir);
  const resolvedTarget = path.resolve(resolvedRoot, safeRelativePath);

  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(resolvedRoot + path.sep)) {
    throw new Error('Resolved path escapes the sandbox workspace.');
  }

  return {
    safeRelativePath,
    absolutePath: resolvedTarget,
  };
}

/**
 * Validates public HTTP(S) URLs before server fetch and blocks loopback/private network SSRF targets.
 */
export function validatePublicFetchUrl(rawUrl: string): URL {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    throw new Error('URL cannot be empty.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid URL format.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http:// and https:// URLs are permitted.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    throw new Error('Private network and loopback addresses cannot be fetched.');
  }

  return parsed;
}

/**
 * Strips script/style tags and HTML markup to produce readable plain text for LLM context.
 */
export function stripHtmlToText(rawBody: string, contentType = ''): string {
  if (contentType.includes('application/json') || rawBody.trim().startsWith('{') || rawBody.trim().startsWith('[')) {
    return rawBody.slice(0, 24_000);
  }
  return rawBody
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24_000);
}

/**
 * Generates a valid multi-page PDF 1.4 Buffer using standard Helvetica Type1 fonts
 * with zero external npm dependencies.
 */
export function buildMinimalPdfBuffer(title: string, bodyText: string): Buffer {
  const sanitizeAscii = (input: string) =>
    input
      .replace(/[^\x20-\x7E\n]/g, ' ')
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)');

  const wrapParagraph = (paragraph: string, maxChars = 86): string[] => {
    const clean = sanitizeAscii(paragraph.trim());
    if (!clean) return [''];
    const words = clean.split(/\s+/);
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= maxChars) {
        current += ' ' + word;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines;
  };

  const allLines: string[] = [];
  if (title.trim()) {
    allLines.push(...wrapParagraph(title.trim().toUpperCase(), 76));
    allLines.push('');
  }
  for (const para of bodyText.split(/\r?\n/)) {
    allLines.push(...wrapParagraph(para, 86));
  }
  if (allLines.length === 0) {
    allLines.push('Document generated cleanly.');
  }

  const linesPerPage = 44;
  const pageSlices: string[][] = [];
  for (let i = 0; i < allLines.length; i += linesPerPage) {
    pageSlices.push(allLines.slice(i, i + linesPerPage));
  }

  // Build PDF objects:
  // 1: Catalog, 2: Pages, 3: Helvetica Font
  // For each page p (0..N-1): Page obj = 4 + p*2, Content obj = 5 + p*2
  const objects: string[] = [];
  const pageObjNums = pageSlices.map((_, idx) => 4 + idx * 2);

  objects[1] = '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n';
  objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageSlices.length} >>\nendobj\n`;
  objects[3] = '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n';

  pageSlices.forEach((lines, idx) => {
    const pageObjNum = 4 + idx * 2;
    const contentObjNum = pageObjNum + 1;

    const streamOps: string[] = ['BT', '/F1 10 Tf', '54 756 Td', '14 TL'];
    lines.forEach((line, lineIdx) => {
      if (lineIdx === 0) {
        streamOps.push(`(${line}) Tj`);
      } else {
        streamOps.push(`T* (${line}) Tj`);
      }
    });
    streamOps.push('ET');
    const contentStream = streamOps.join('\n');

    objects[pageObjNum] =
      `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObjNum} 0 R >>\nendobj\n`;
    objects[contentObjNum] =
      `${contentObjNum} 0 obj\n<< /Length ${Buffer.byteLength(contentStream, 'utf8')} >>\nstream\n${contentStream}\nendstream\nendobj\n`;
  });

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let i = 1; i < objects.length; i++) {
    offsets[i] = Buffer.byteLength(pdf, 'utf8');
    pdf += objects[i];
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

/**
 * Tool declarations formatted strictly for the @google/genai Interactions API
 * using lowercase JSON Schema strings compatible with gemini-4-hydrogen.
 */
export function buildAgentSandboxTools(options?: { enableGoogleSearch?: boolean }): Array<Record<string, unknown>> {
  const tools: Array<Record<string, unknown>> = [
    {
      type: 'function',
      name: 'write_file',
      description: 'Write UTF-8 text or Python source code to a file in the isolated session workspace.',
      parameters: {
        type: 'object',
        properties: {
          filename: {
            type: 'string',
            description: 'Relative filename within the workspace, e.g. fibonacci.py or fibonacci.txt.',
          },
          content: {
            type: 'string',
            description: 'Exact UTF-8 text content to write to the file.',
          },
        },
        required: ['filename', 'content'],
      },
    },
    {
      type: 'function',
      name: 'read_file',
      description: 'Read UTF-8 text content from an existing file inside the isolated session workspace.',
      parameters: {
        type: 'object',
        properties: {
          filename: {
            type: 'string',
            description: 'Relative filename inside the workspace to read.',
          },
        },
        required: ['filename'],
      },
    },
    {
      type: 'function',
      name: 'list_files',
      description: 'List all files currently stored in the isolated session workspace.',
      parameters: {
        type: 'object',
        properties: {},
      },
    },
    {
      type: 'function',
      name: 'run_python',
      description:
        'Execute Python 3 code in the isolated session workspace. Provide either a saved workspace script_path or inline python code.',
      parameters: {
        type: 'object',
        properties: {
          script_path: {
            type: 'string',
            description: 'Optional relative path to a Python script inside the workspace to run.',
          },
          code: {
            type: 'string',
            description: 'Optional inline Python 3 source code to run if script_path is omitted.',
          },
        },
      },
    },
    {
      type: 'function',
      name: 'fetch_url',
      description:
        'Fetch public web pages, articles, or JSON APIs (e.g. Hacker News https://hacker-news.firebaseio.com/v0/topstories.json) cleanly over HTTPS.',
      parameters: {
        type: 'object',
        properties: {
          url: {
            type: 'string',
            description: 'Public http:// or https:// URL to fetch.',
          },
        },
        required: ['url'],
      },
    },
    {
      type: 'function',
      name: 'write_pdf',
      description:
        'Generate a clean formatted multi-page PDF document in the workspace so the user can preview and download it.',
      parameters: {
        type: 'object',
        properties: {
          filename: {
            type: 'string',
            description: 'PDF output filename (e.g. hacker_news_top5.pdf).',
          },
          title: {
            type: 'string',
            description: 'Document heading title.',
          },
          content: {
            type: 'string',
            description: 'Structured plain-text paragraphs and numbered items to render into the PDF.',
          },
        },
        required: ['filename', 'title', 'content'],
      },
    },
  ];

  if (options?.enableGoogleSearch) {
    tools.push({ type: 'google_search' });
  }

  return tools;
}

export function extractThoughtText(step: unknown): string {
  if (!step || typeof step !== 'object') return '';
  const summary = (step as { summary?: unknown }).summary;
  if (!Array.isArray(summary)) return '';
  return summary
    .filter(
      (part): part is { type?: string; text?: string } =>
        Boolean(part && typeof part === 'object' && (part as { type?: string }).type === 'text')
    )
    .map((part) => (typeof part.text === 'string' ? part.text : ''))
    .join('')
    .trim();
}

export function collectInteractionOutputText(steps: unknown, fallbackOutputText?: unknown): string {
  if (Array.isArray(steps)) {
    const collected = steps
      .filter(
        (step): step is { type?: string; content?: unknown[] } =>
          Boolean(step && typeof step === 'object' && (step as { type?: string }).type === 'model_output')
      )
      .flatMap((step) => (Array.isArray(step.content) ? step.content : []))
      .filter(
        (part): part is { type?: string; text?: string } =>
          Boolean(part && typeof part === 'object' && (part as { type?: string }).type === 'text')
      )
      .map((part) => (typeof part.text === 'string' ? part.text : ''))
      .filter(Boolean)
      .join('\n\n')
      .trim();

    if (collected) return collected;
  }

  return typeof fallbackOutputText === 'string' ? fallbackOutputText.trim() : '';
}

export function formatInteractionErrorMessage(err: unknown): { status: number; message: string } {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
      ? err
      : err && typeof err === 'object' && 'message' in err
      ? String((err as { message: unknown }).message)
      : 'Unknown upstream Gemini Interactions API error.';

  const lower = raw.toLowerCase();

  if (lower.includes('api_key') && lower.includes('not configured')) {
    return {
      status: 503,
      message: 'GEMINI_API_KEY is not configured on the server. Add your free-tier Gemini API key in Secrets to run interactive Python agent tasks.',
    };
  }
  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'Free-tier Gemini rate limit reached (429 RESOURCE_EXHAUSTED). Please wait a moment and try again.',
    };
  }
  if (lower.includes('403') || lower.includes('permission_denied') || lower.includes('api key not valid')) {
    return {
      status: 403,
      message: `Gemini API permission denied: ${raw}`,
    };
  }
  if (lower.includes('400') || lower.includes('invalid_argument')) {
    return {
      status: 400,
      message: `Invalid request to Gemini Interactions API: ${raw}`,
    };
  }
  if (lower.includes('timeout')) {
    return {
      status: 504,
      message:
        'Timed out connecting to the Gemini Interactions API. Check your free-tier GEMINI_API_KEY or network connectivity and try again.',
    };
  }

  return {
    status: 502,
    message: raw || 'Failed to complete Gemini Interaction.',
  };
}
