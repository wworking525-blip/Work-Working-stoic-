import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  dedupeScreenLabels,
  DermatomeEntry,
  extractSpinalRoots,
  filterStudyCards,
  getDefaultSeedStudyCards,
  isSuperficialMuscleMesh,
  matchPhysioStructure,
  matchesPhysioRegion,
  matchesPhysioSystem,
  PHYSIO_REGION_FOCUS_TARGETS,
  PHYSIO_REGION_OPTIONS,
  PhysioQuizQuestion,
  PhysioStructureEntry,
  shuffleQuizOptions,
} from './physioAtlas.ts';

function readJson<T>(relativePath: string): T {
  const fullPath = path.resolve(process.cwd(), relativePath);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as T;
}

const SAMPLE_ENTRIES: PhysioStructureEntry[] = [
  {
    id: 'supraspinatus',
    name: 'Supraspinatus',
    aliases: ['supraspinatus muscle', 'supraspinatus'],
    system: 'muscles',
    region: 'shoulder',
    depth: 'deep',
    origin: 'Supraspinous fossa',
    insertion: 'Greater tubercle',
    innervation: 'Suprascapular nerve (C5–C6)',
    roots: ['C5', 'C6'],
    bloodSupply: 'Suprascapular artery',
    primaryAction: 'Initiates abduction',
    secondaryAction: 'Dynamic stabilization',
    agonist: 'Deltoid',
    antagonist: 'Latissimus dorsi',
    normalRom: '0–180°',
    palpation: 'Above scapular spine',
    injuries: ['Tendinopathy'],
    redFlags: ['Acute loss of elevation'],
    specialTests: ['Empty Can'],
    rehab: { acute: 'Isometrics', mobility: 'Sleeper stretch', strengthening: 'Loaded scaption' },
    tags: ['Rotator Cuff'],
  },
  {
    id: 'acl',
    name: 'Anterior Cruciate Ligament (ACL)',
    aliases: ['anterior cruciate ligament', 'acl'],
    system: 'joints',
    region: 'knee',
    depth: 'deep',
    origin: 'Lateral femoral condyle',
    insertion: 'Anterior intercondylar tibia',
    innervation: 'Tibial articular branch',
    roots: ['L4', 'L5', 'S1'],
    bloodSupply: 'Middle genicular artery',
    primaryAction: 'Resists anterior tibial translation',
    secondaryAction: 'Proprioception',
    agonist: 'Hamstrings',
    antagonist: 'Quadriceps',
    normalRom: '0–135°',
    palpation: 'Intra-articular',
    injuries: ['ACL rupture'],
    redFlags: ['Rapid hemarthrosis'],
    specialTests: ['Lachman Test'],
    rehab: { acute: 'Extension', mobility: 'Heel slides', strengthening: 'Closed-chain' },
    tags: ['Knee'],
  },
];

test('matchPhysioStructure matches exact, lateralized (.l/.r), and alias names', () => {
  assert.equal(matchPhysioStructure(SAMPLE_ENTRIES, 'Supraspinatus muscle.l')?.id, 'supraspinatus');
  assert.equal(matchPhysioStructure(SAMPLE_ENTRIES, 'Anterior cruciate ligament')?.id, 'acl');
  assert.equal(matchPhysioStructure(SAMPLE_ENTRIES, 'Stomach'), null);
});

test('matchesPhysioRegion and matchesPhysioSystem filter MSK anatomy strictly', () => {
  assert.equal(matchesPhysioRegion('Supraspinatus muscle.r', 'shoulder'), true);
  assert.equal(matchesPhysioRegion('Supraspinatus muscle.r', 'knee'), false);
  assert.equal(matchesPhysioRegion('Sciatic nerve.l', 'hip-pelvis'), true);
  assert.equal(matchesPhysioRegion('Anterior talofibular ligament', 'ankle-foot'), true);

  assert.equal(matchesPhysioSystem('skeleton', 'bones'), true);
  assert.equal(matchesPhysioSystem('muscles', 'bones'), false);
  assert.equal(matchesPhysioSystem('nervous', 'nerves'), true);
  assert.equal(matchesPhysioSystem('organs', 'all'), false);
  assert.equal(matchesPhysioSystem('circulatory', 'all'), false);
});

test('isSuperficialMuscleMesh identifies superficial muscles for layer peeling', () => {
  assert.equal(isSuperficialMuscleMesh('Clavicular head of pectoralis major muscle.l', 'muscles'), true);
  assert.equal(isSuperficialMuscleMesh('Deltoid muscle.r', 'muscles'), true);
  assert.equal(isSuperficialMuscleMesh('Supraspinatus muscle.l', 'muscles'), false);
  assert.equal(isSuperficialMuscleMesh('Femur.l', 'skeleton'), false);
});

test('extractSpinalRoots expands ranges and deduplicates roots', () => {
  assert.deepEqual(extractSpinalRoots('Suprascapular nerve (C5–C6)'), ['C5', 'C6']);
  assert.deepEqual(extractSpinalRoots('Brachial plexus C5-T1, also C6'), ['C5', 'C6', 'C7', 'C8', 'T1']);
  assert.deepEqual(extractSpinalRoots('No roots here'), []);
});

test('dedupeScreenLabels prevents overlapping 3D viewport pills and prioritizes high-priority labels', () => {
  const labels = dedupeScreenLabels(
    [
      { id: 'a', label: 'Low', x: 100, y: 100, priority: 1 },
      { id: 'b', label: 'High', x: 112, y: 108, priority: 10 },
      { id: 'c', label: 'Far', x: 320, y: 200, priority: 5 },
    ],
    { maxCount: 6, minDistX: 120, minDistY: 30 }
  );
  assert.equal(labels.length, 2);
  assert.equal(labels[0].id, 'b');
  assert.equal(labels[1].id, 'c');
});

test('shuffleQuizOptions preserves options, tracks answer index, and distributes answers across A-D', () => {
  const quiz = readJson<PhysioQuizQuestion[]>('src/data/physio/quiz-bank.json');
  const dist = [0, 0, 0, 0];

  for (const q of quiz) {
    const res1 = shuffleQuizOptions(q, 1);
    const res2 = shuffleQuizOptions(q, 1);
    assert.deepEqual(res1, res2, 'Shuffle should be deterministic for the same salt');
    assert.equal(res1.options.length, q.options.length);
    assert.deepEqual([...res1.options].sort(), [...q.options].sort());
    assert.equal(res1.options[res1.answerIndex], q.options[q.answer]);
    dist[res1.answerIndex] += 1;
  }

  for (let i = 0; i < 4; i += 1) {
    assert.ok(dist[i] >= 3, `Expected answer index ${i} to appear at least 3 times, got ${dist[i]}`);
  }
});

test('filterStudyCards filters accurately by text query and color tag', () => {
  const seed = getDefaultSeedStudyCards();
  assert.equal(filterStudyCards(seed, '', 'all').length, seed.length);
  assert.equal(filterStudyCards(seed, 'lachman', 'all').length, 1);
  assert.equal(filterStudyCards(seed, 'lachman', 'all')[0].id, 'seed-acl');
  assert.equal(filterStudyCards(seed, '', 'amber').length, 1);
  assert.equal(filterStudyCards(seed, 'supraspinatus', 'rose').length, 0);
});

test('physio JSON datasets have valid schemas, unique IDs, and balanced region coverage', () => {
  const structures = readJson<PhysioStructureEntry[]>('src/data/physio/structures.json');
  assert.ok(structures.length >= 42, `Expected >=42 structures, got ${structures.length}`);
  const sIds = new Set<string>();
  for (const s of structures) {
    assert.ok(s.id && !sIds.has(s.id), `Duplicate or missing structure id: ${s.id}`);
    sIds.add(s.id);
    assert.ok(s.name && s.aliases.length > 0, `Structure ${s.id} missing name/aliases`);
    assert.ok(s.origin && s.insertion && s.innervation, `Structure ${s.id} missing core anatomy`);
    assert.ok(s.rehab?.acute && s.rehab?.mobility && s.rehab?.strengthening, `Structure ${s.id} missing rehab`);
  }

  const dermatomes = readJson<DermatomeEntry[]>('src/data/physio/dermatomes.json');
  const roots = new Set(dermatomes.map((d) => d.root));
  assert.equal(roots.size, dermatomes.length, 'Duplicate dermatome roots detected');
  for (const requiredRoot of ['C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'T1', 'L2', 'L3', 'L4', 'L5', 'S1', 'S2', 'S3', 'S4']) {
    assert.ok(roots.has(requiredRoot), `Missing dermatome root: ${requiredRoot}`);
  }

  const quiz = readJson<PhysioQuizQuestion[]>('src/data/physio/quiz-bank.json');
  assert.ok(quiz.length >= 36, `Expected >=36 quiz questions, got ${quiz.length}`);
  const qIds = new Set<string>();
  const byRegion = new Map<string, number>();
  for (const q of quiz) {
    assert.ok(q.id && !qIds.has(q.id), `Duplicate or missing quiz id: ${q.id}`);
    qIds.add(q.id);
    assert.equal(q.options.length, 4, `Quiz ${q.id} should have 4 options`);
    assert.ok(q.answer >= 0 && q.answer < q.options.length, `Quiz ${q.id} invalid answer index`);
    assert.ok(q.prompt && q.explanation, `Quiz ${q.id} missing prompt or explanation`);
    byRegion.set(q.region, (byRegion.get(q.region) || 0) + 1);
  }

  for (const opt of PHYSIO_REGION_OPTIONS) {
    if (opt.id === 'all') continue;
    assert.ok((byRegion.get(opt.id) || 0) >= 6, `Region ${opt.id} should have >=6 questions`);
    assert.ok(PHYSIO_REGION_FOCUS_TARGETS[opt.id]?.rawName, `Missing focus target for region ${opt.id}`);
  }
});
