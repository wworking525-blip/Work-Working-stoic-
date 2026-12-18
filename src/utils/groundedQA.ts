/**
 * STOIC Grounded Q&A and Citation Engine
 * Enforces strict material grounding:
 * 1. Answers strictly based on uploaded study materials & trained university books.
 * 2. Explicitly states when a question cannot be answered from the material.
 * 3. Extracts and verifies verbatim source quotes with exact character locations and book attribution.
 */

export interface GroundedCitation {
  sourceNumber: number;
  exactQuote: string;
  startIndex?: number;
  endIndex?: number;
  section?: string;
  bookTitle?: string;
  university?: string;
  relevance: string;
  verifiedInText: boolean;
}

export interface GroundedQAResult {
  answer: string;
  canBeAnswered: boolean;
  unansweredReason?: string;
  citations: GroundedCitation[];
  keyTakeaway?: string;
  searchedBooksCount?: number;
}

export interface CorpusSearchDocInput {
  id: string;
  university: string;
  courseCode: string;
  title: string;
  content: string;
  isActiveInTraining?: boolean;
}

const STOP_WORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'in', 'to', 'of', 'for',
  'with', 'what', 'how', 'why', 'who', 'when', 'where', 'does', 'do', 'can', 'from',
  'about', 'regarding', 'explain', 'describe', 'tell', 'me', 'please', 'are', 'was',
  'were', 'been', 'has', 'have', 'had', 'its', 'their', 'this', 'that', 'these', 'those',
  'between', 'differs', 'differ', 'difference', 'role', 'function', 'primary', 'main'
]);

/**
 * Extract meaningful semantic keywords from user query
 */
export function extractKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word));
}

function getStemVariants(word: string): string[] {
  const variants = new Set<string>([word]);
  if (word.length > 4 && word.endsWith('s')) {
    variants.add(word.slice(0, -1));
  }
  if (word.length > 5 && word.endsWith('es')) {
    variants.add(word.slice(0, -2));
  }
  if (word.length > 6 && (word.endsWith('ing') || word.endsWith('ion'))) {
    variants.add(word.slice(0, -3));
  }
  if (word.length > 5 && word.endsWith('ed')) {
    variants.add(word.slice(0, -2));
  }
  return Array.from(variants);
}

/**
 * Verify if a quote exists verbatim or near-verbatim in the material
 */
export function verifyCitationInMaterial(material: string, quote: string): boolean {
  if (!material || !quote) return false;
  const cleanMaterial = material.toLowerCase().replace(/\s+/g, ' ');
  const cleanQuote = quote.toLowerCase().replace(/\s+/g, ' ').trim();

  if (cleanMaterial.includes(cleanQuote)) return true;

  // Check if a substantial 40-character substring matches
  if (cleanQuote.length > 40) {
    const chunk = cleanQuote.slice(0, 40);
    return cleanMaterial.includes(chunk);
  }
  return false;
}

/**
 * Split text into distinct sentences with positional tracking
 */
export function splitIntoSentences(text: string): { sentence: string; start: number; end: number }[] {
  const result: { sentence: string; start: number; end: number }[] = [];
  const regex = /(?:[^.!?]|\.(?=\d))+[.!?]+(?=\s+|$)|(?:[^.!?]|\.(?=\d))+$/g;
  let match;
  while ((match = regex.exec(text)) !== null) {
    const trimmed = match[0].trim();
    if (trimmed.length > 10) {
      result.push({
        sentence: trimmed,
        start: match.index,
        end: match.index + match[0].length,
      });
    }
  }
  return result;
}

function scoreSentence(sentenceLower: string, keywords: string[]): number {
  let score = 0;
  for (const kw of keywords) {
    if (sentenceLower.includes(kw)) {
      score += kw.length > 5 ? 2.5 : 1.2;
    } else {
      const variants = getStemVariants(kw);
      if (variants.some((v) => v.length >= 4 && sentenceLower.includes(v))) {
        score += 1.0;
      }
    }
  }
  return score;
}

/**
 * Deterministic local Grounded QA Fallback engine.
 * Ensures zero-fail response while strictly adhering to grounding rules:
 * Refuses if content is missing, cites sources if content is present.
 */
export function answerGroundedQuestionLocally(material: string, question: string): GroundedQAResult {
  if (!material || material.trim().length === 0) {
    return {
      answer: 'No study material has been uploaded. Please upload a PDF or paste medical text first.',
      canBeAnswered: false,
      unansweredReason: 'No source material provided.',
      citations: [],
      keyTakeaway: 'Please provide clinical study material.',
    };
  }

  const cleanQuestion = question.trim();
  if (!cleanQuestion) {
    return {
      answer: 'Please ask a specific question related to your uploaded study material.',
      canBeAnswered: false,
      unansweredReason: 'Empty question.',
      citations: [],
    };
  }

  const keywords = extractKeywords(cleanQuestion);
  const sentences = splitIntoSentences(material);

  const scored = sentences.map((s) => ({
    ...s,
    score: scoreSentence(s.sentence.toLowerCase(), keywords),
  }));

  const matchingSentences = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score);

  // Check if query is completely absent from the material
  if (matchingSentences.length === 0 || (keywords.length > 2 && matchingSentences[0].score < 2)) {
    return {
      answer: `This question cannot be answered from the provided study material. The uploaded text does not contain information regarding "${cleanQuestion}".\n\nUnder strict STOIC grounding rules, the Clinical Tutor only provides facts, explanations, and mechanisms explicitly documented in your uploaded material and will not extrapolate external clinical assumptions.`,
      canBeAnswered: false,
      unansweredReason: `The uploaded text lacks coverage of key terms: ${keywords.join(', ')}.`,
      citations: [],
      keyTakeaway: 'STOIC Clinical Tutor will not guess or extrapolate beyond your uploaded text.',
    };
  }

  const topMatches = matchingSentences.slice(0, 3);
  const citations: GroundedCitation[] = topMatches.map((m, idx) => ({
    sourceNumber: idx + 1,
    exactQuote: m.sentence,
    startIndex: m.start,
    endIndex: m.end,
    relevance: `Direct statement addressing "${keywords.slice(0, 3).join(', ')}"`,
    verifiedInText: true,
  }));

  const answerParagraphs = [
    `Based directly on your provided study material [Source 1], ${topMatches[0].sentence}`,
  ];

  if (topMatches.length > 1) {
    answerParagraphs.push(
      `Furthermore, the material notes [Source 2]: "${topMatches[1].sentence}"`
    );
  }

  if (topMatches.length > 2) {
    answerParagraphs.push(
      `Additionally, the text specifies [Source 3]: "${topMatches[2].sentence}"`
    );
  }

  return {
    answer: answerParagraphs.join('\n\n'),
    canBeAnswered: true,
    citations,
    keyTakeaway: topMatches[0].sentence.slice(0, 140) + '...',
  };
}

/**
 * Triangulated multi-book Grounded Q&A across all trained Harvard, Stanford, and uploaded PDF books.
 * Cross-references sentences from multiple volumes while enforcing strict verbatim evidence.
 */
export function answerTriangulatedCorpusQuestion(
  docs: CorpusSearchDocInput[],
  question: string
): GroundedQAResult {
  const activeDocs = docs.filter((d) => d.isActiveInTraining !== false && d.content.trim().length > 0);
  if (activeDocs.length === 0) {
    return {
      answer: 'No books or PDFs are currently enabled in your trained corpus. Enable at least one Harvard, Stanford, or uploaded PDF book to run cross-book search.',
      canBeAnswered: false,
      unansweredReason: 'Trained corpus has zero active documents.',
      citations: [],
      searchedBooksCount: 0,
    };
  }

  const cleanQuestion = question.trim();
  if (!cleanQuestion) {
    return {
      answer: 'Please enter a clinical or anatomical question to search across the trained university books and PDFs.',
      canBeAnswered: false,
      unansweredReason: 'Empty question.',
      citations: [],
      searchedBooksCount: activeDocs.length,
    };
  }

  const keywords = extractKeywords(cleanQuestion);
  interface ScoredCorpusMatch {
    doc: CorpusSearchDocInput;
    sentence: string;
    start: number;
    end: number;
    score: number;
  }

  const allMatches: ScoredCorpusMatch[] = [];
  for (const doc of activeDocs) {
    const sentences = splitIntoSentences(doc.content);
    for (const s of sentences) {
      const score = scoreSentence(s.sentence.toLowerCase(), keywords);
      if (score > 0) {
        allMatches.push({
          doc,
          sentence: s.sentence,
          start: s.start,
          end: s.end,
          score,
        });
      }
    }
  }

  allMatches.sort((a, b) => b.score - a.score);

  if (allMatches.length === 0 || (keywords.length > 2 && allMatches[0].score < 2)) {
    return {
      answer: `This question cannot be answered from your ${activeDocs.length} active trained university books/PDFs. None of the indexed volumes contain verified coverage for "${cleanQuestion}".\n\nUpload the relevant textbook PDF into the University Corpus Trainer or rephrase your clinical query.`,
      canBeAnswered: false,
      unansweredReason: `No indexed book matched key terms: ${keywords.join(', ')}.`,
      citations: [],
      searchedBooksCount: activeDocs.length,
    };
  }

  // Pick up to 4 diverse citations (preferring cross-book triangulation when tied/close)
  const picked: ScoredCorpusMatch[] = [];
  const usedQuotes = new Set<string>();
  const usedDocs = new Set<string>();

  for (const m of allMatches) {
    if (picked.length >= 4) break;
    const key = m.sentence.slice(0, 60).toLowerCase();
    if (usedQuotes.has(key)) continue;
    // Encourage second distinct book if score is reasonably high
    if (picked.length === 1 && usedDocs.has(m.doc.id)) {
      const alt = allMatches.find(
        (cand) =>
          !usedDocs.has(cand.doc.id) &&
          !usedQuotes.has(cand.sentence.slice(0, 60).toLowerCase()) &&
          cand.score >= m.score * 0.7
      );
      if (alt) {
        picked.push(alt);
        usedQuotes.add(alt.sentence.slice(0, 60).toLowerCase());
        usedDocs.add(alt.doc.id);
        continue;
      }
    }
    picked.push(m);
    usedQuotes.add(key);
    usedDocs.add(m.doc.id);
  }

  const citations: GroundedCitation[] = picked.map((m, idx) => ({
    sourceNumber: idx + 1,
    exactQuote: m.sentence,
    startIndex: m.start,
    endIndex: m.end,
    section: `${m.doc.university} (${m.doc.courseCode}) — ${m.doc.title}`,
    bookTitle: m.doc.title,
    university: m.doc.university,
    relevance: `${m.doc.university} • ${m.doc.courseCode}`,
    verifiedInText: true,
  }));

  const answerParagraphs = [
    `Cross-referencing ${activeDocs.length} trained university books & PDFs, ${picked[0].doc.university} (${picked[0].doc.courseCode} — ${picked[0].doc.title}) establishes [Source 1]: ${picked[0].sentence}`,
  ];

  for (let i = 1; i < picked.length; i++) {
    const item = picked[i];
    const connector =
      item.doc.id !== picked[0].doc.id ? 'Triangulating with' : 'Supporting detail from';
    answerParagraphs.push(
      `${connector} ${item.doc.university} (${item.doc.courseCode}) [Source ${i + 1}]: "${item.sentence}"`
    );
  }

  return {
    answer: answerParagraphs.join('\n\n'),
    canBeAnswered: true,
    citations,
    keyTakeaway: `${picked[0].doc.university} (${picked[0].doc.courseCode}): ${picked[0].sentence.slice(0, 130)}...`,
    searchedBooksCount: activeDocs.length,
  };
}
