import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TRIANGULATION_SYSTEM_INSTRUCTION,
  sanitizeStoreDisplayName,
  sanitizeDocumentDisplayName,
  inferTextbookMimeType,
  validateTextbookUploadPayload,
  extractGroundingAttributions,
} from './textbookStore.ts';

test('TRIANGULATION_SYSTEM_INSTRUCTION enforces cross-referencing and original explanations', () => {
  assert.match(TRIANGULATION_SYSTEM_INSTRUCTION, /triangulate/i);
  assert.match(TRIANGULATION_SYSTEM_INSTRUCTION, /cross-reference/i);
  assert.match(TRIANGULATION_SYSTEM_INSTRUCTION, /Never copy-paste/i);
});

test('sanitizeStoreDisplayName and sanitizeDocumentDisplayName normalize names cleanly', () => {
  assert.equal(sanitizeStoreDisplayName('  My Anatomy & Physio! '), 'My Anatomy Physio');
  assert.equal(sanitizeStoreDisplayName(''), 'Medical_Textbooks_Store');
  assert.equal(sanitizeDocumentDisplayName('Harrison_Ch12.pdf'), 'Harrison_Ch12');
  assert.equal(sanitizeDocumentDisplayName('notes.txt', 'Cardiovascular Hemodynamics'), 'Cardiovascular Hemodynamics');
});

test('inferTextbookMimeType detects supported extensions and falls back safely', () => {
  assert.equal(inferTextbookMimeType('chapter1.pdf'), 'application/pdf');
  assert.equal(inferTextbookMimeType('notes.md'), 'text/markdown');
  assert.equal(inferTextbookMimeType('study.txt'), 'text/plain');
  assert.equal(inferTextbookMimeType('unknown.bin', 'application/pdf; charset=utf-8'), 'application/pdf');
  assert.equal(inferTextbookMimeType('unknown.bin', 'application/octet-stream'), 'text/plain');
});

test('validateTextbookUploadPayload validates base64 data URLs, plain text, and rejects empty payloads', () => {
  const b64 = Buffer.from('Sample cardiac physiology textbook section on Starling forces.').toString('base64');
  const res1 = validateTextbookUploadPayload({
    filename: 'cardiac.txt',
    base64Data: `data:text/plain;base64,${b64}`,
  });
  assert.equal(res1.valid, true);
  if (res1.valid) {
    assert.match(res1.buffer.toString('utf-8'), /Starling forces/);
  }

  const res2 = validateTextbookUploadPayload({
    filename: 'renal.txt',
    textContent: 'The loop of Henle establishes a corticomedullary osmotic gradient for water reabsorption.',
  });
  assert.equal(res2.valid, true);

  const res3 = validateTextbookUploadPayload({ filename: 'empty.txt', textContent: 'short' });
  assert.equal(res3.valid, false);
});

test('extractGroundingAttributions extracts and deduplicates retrievedContext chunks', () => {
  const mockResponse = {
    candidates: [
      {
        groundingMetadata: {
          groundingChunks: [
            {
              retrievedContext: {
                title: 'Guyton Physiology Ch 9',
                text: 'Stroke volume increases as end-diastolic volume stretches sarcomeres.',
              },
            },
            {
              retrievedContext: {
                title: 'Guyton Physiology Ch 9',
                text: 'Stroke volume increases as end-diastolic volume stretches sarcomeres.',
              },
            },
            {
              retrievedContext: {
                title: 'Robbins Pathology Ch 12',
                text: 'Chronic pressure overload leads to concentric left ventricular hypertrophy.',
              },
            },
          ],
        },
      },
    ],
  };

  const sources = extractGroundingAttributions(mockResponse);
  assert.equal(sources.length, 2);
  assert.equal(sources[0].title, 'Guyton Physiology Ch 9');
  assert.match(sources[1].snippet, /concentric left ventricular hypertrophy/);
});
