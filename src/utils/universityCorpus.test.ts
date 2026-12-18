import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  HARVARD_STANFORD_CORPUS,
  loadTrainedCorpus,
  getCorpusStats,
  extractHighYieldFacts,
  inferMedicalSystemTag,
  buildCorpusJsonlEntries,
  serializeCorpusToJsonl,
} from './universityCorpus.ts';
import {
  answerGroundedQuestionLocally,
  answerTriangulatedCorpusQuestion,
} from './groundedQA.ts';
import { generateFirstPrinciples, generateMCQSet } from './medicalEngine.ts';

describe('Harvard & Stanford university curriculum corpus engine', () => {
  it('bundles both Harvard Medical School and Stanford Medicine curriculum modules', () => {
    const harvardDocs = HARVARD_STANFORD_CORPUS.filter(
      (d) => d.university === 'Harvard Medical School'
    );
    const stanfordDocs = HARVARD_STANFORD_CORPUS.filter(
      (d) => d.university === 'Stanford Medicine'
    );

    assert.ok(harvardDocs.length >= 5, 'Should contain 5+ Harvard Medical School modules');
    assert.ok(stanfordDocs.length >= 4, 'Should contain 4+ Stanford Medicine modules');
    assert.ok(
      HARVARD_STANFORD_CORPUS.every((d) => d.factsCount >= 5 && d.wordCount >= 120),
      'Every curriculum module must contain rich factual density'
    );
  });

  it('computes accurate corpus statistics across built-in university books', () => {
    const docs = loadTrainedCorpus();
    const stats = getCorpusStats(docs);
    assert.equal(stats.totalBooks, HARVARD_STANFORD_CORPUS.length);
    assert.equal(stats.activeBooks, HARVARD_STANFORD_CORPUS.length);
    assert.ok(stats.harvardCount >= 5);
    assert.ok(stats.stanfordCount >= 4);
    assert.ok(stats.totalFacts >= 45);
  });

  it('extracts concrete high-yield facts and infers anatomical systems accurately', () => {
    const sample =
      'Type II pneumocytes synthesize pulmonary surfactant dipalmitoylphosphatidylcholine to prevent alveolar collapse. According to Fick law, diffusion scales with surface area.';
    const facts = extractHighYieldFacts(sample);
    assert.equal(facts.length, 2);
    assert.equal(inferMedicalSystemTag('Pulmonary Notes', sample), 'Respiratory');
  });

  it('triangulates grounded answers across Harvard & Stanford modules with explicit source attribution', () => {
    const res = answerTriangulatedCorpusQuestion(
      HARVARD_STANFORD_CORPUS,
      'How do NKCC2 loop diuretics and Winters formula apply in renal physiology?'
    );
    assert.equal(res.canBeAnswered, true);
    assert.ok(res.citations.length > 0);
    assert.ok(res.citations[0].section?.includes('Harvard Medical School'));
    assert.ok(res.citations[0].exactQuote.length > 20);
  });

  it('triangulates Stanford Medicine rehabilitation biophysics and refuses unknown queries', () => {
    const okRes = answerTriangulatedCorpusQuestion(
      HARVARD_STANFORD_CORPUS,
      'What is the difference between rheobase and chronaxie in nerve denervation?'
    );
    assert.equal(okRes.canBeAnswered, true);
    assert.ok(okRes.citations[0].university === 'Stanford Medicine');

    const missRes = answerTriangulatedCorpusQuestion(
      HARVARD_STANFORD_CORPUS,
      'What is the orbital period of Jupiter moon Europa?'
    );
    assert.equal(missRes.canBeAnswered, false);
    assert.equal(missRes.citations.length, 0);
  });

  it('matches pluralized medical terms in local grounded Q&A via light stemmer', () => {
    const note =
      'The aortic baroreceptor responds to arterial wall stretch by firing signals along cranial nerve IX.';
    const res = answerGroundedQuestionLocally(note, 'How do aortic baroreceptors respond to stretch?');
    assert.equal(res.canBeAnswered, true);
    assert.ok(res.citations[0].exactQuote.includes('baroreceptor'));
  });

  it('serializes valid JSONL training pairs from trained university modules', () => {
    const entries = buildCorpusJsonlEntries(HARVARD_STANFORD_CORPUS.slice(0, 2));
    assert.ok(entries.length >= 6);
    const jsonl = serializeCorpusToJsonl(HARVARD_STANFORD_CORPUS.slice(0, 2));
    const lines = jsonl.split('\n').filter(Boolean);
    assert.equal(lines.length, entries.length);
    const parsed = JSON.parse(lines[0]);
    assert.ok(parsed.instruction && parsed.input && parsed.output);
  });

  it('anchors First Principles and MCQs dynamically in trained Stanford textbook content', () => {
    const stanfordElectro = HARVARD_STANFORD_CORPUS.find((d) => d.id === 'stanford-electrotherapy-rehab')!;
    const fp = generateFirstPrinciples(stanfordElectro.content, stanfordElectro.title);
    assert.ok(fp.includes('strength-duration curve') || fp.includes('Rheobase') || fp.includes('chronaxie'));

    const mcqs = generateMCQSet(stanfordElectro.content, 10, 'mixed', stanfordElectro.title);
    assert.equal(mcqs.length, 10);
    assert.ok(mcqs.some((m) => /rheobase|chronaxie|TENS|Henneman|Wallerian/i.test(m.q + m.evidence)));
  });
});
