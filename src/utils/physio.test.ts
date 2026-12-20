import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PHYSIO_REGIONS,
  PHYSIO_SYSTEM_FILTERS,
  doesMeshMatchPhysioRegion,
  mapSystemFilterToLayerSet,
} from './physioFilter';
import {
  findPhysioStructureForPart,
  loadNeuroRoots,
  loadPhysioQuizCards,
  loadPhysioStructures,
} from './physioDataLoader';

test('Physio system filters map strictly to MSK & neuro layers (no visceral organs)', () => {
  assert.equal(PHYSIO_SYSTEM_FILTERS.length, 5);
  const all = mapSystemFilterToLayerSet('all');
  assert.equal(all.skeleton, true);
  assert.equal(all.muscles, true);
  assert.equal(all.joints, true);
  assert.equal(all.nervous, true);
  assert.equal(all.organs, false);
  assert.equal(all.circulatory, false);
  assert.equal(all.lymphatic, false);
});

test('Physio region matcher identifies structures by TA2/name and vertical fallback', () => {
  assert.equal(PHYSIO_REGIONS.length, 7);
  assert.equal(doesMeshMatchPhysioRegion('supraspinatus.l', 'Supraspinatus (Left)', 'shoulder'), true);
  assert.equal(doesMeshMatchPhysioRegion('anterior_cruciate_ligament', 'ACL', 'knee'), true);
  assert.equal(doesMeshMatchPhysioRegion('sciatic_nerve.r', 'Sciatic Nerve (Right)', 'hip_pelvis'), true);
  assert.equal(doesMeshMatchPhysioRegion('unknown_mesh_1', 'Unknown Mesh', 'ankle_foot', 0.15, 0.08), true);
  assert.equal(doesMeshMatchPhysioRegion('unknown_mesh_2', 'Unknown Mesh', 'ankle_foot', 1.4, 0.05), false);
});

test('Lazy-loaded physio JSON datasets are valid and clinically populated', async () => {
  const [structures, roots, quizzes] = await Promise.all([
    loadPhysioStructures(),
    loadNeuroRoots(),
    loadPhysioQuizCards(),
  ]);

  assert.ok(structures.length >= 15, 'Should include comprehensive MSK & neuro structures');
  assert.ok(roots.length === 12, 'Should cover C4–S2 (12 spinal roots)');
  assert.ok(quizzes.length >= 12, 'Should include rapid-fire offline quiz deck');

  const match = await findPhysioStructureForPart('supraspinatus.l', 'Supraspinatus (Left)');
  assert.ok(match, 'Should fuzzy-match bilateral GLB mesh name to supraspinatus entry');
  assert.equal(match?.region, 'shoulder');
  assert.ok(match!.specialTests.length >= 2);
});
