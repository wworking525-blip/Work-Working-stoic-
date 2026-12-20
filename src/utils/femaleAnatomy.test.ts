import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  cleanFemaleMeshName,
  FEMALE_PART_CLINICAL_NOTES,
  FemaleCatalogEntry,
  getFemaleTa2LookupKeys,
  mapFemaleGroupToLayer,
} from './femaleAnatomyCatalog';
import { explanation } from './atlasData';

test('Female 3D anatomy assets exist and are valid', () => {
  const glbPath = path.resolve('public/models/female/anatomy-female.glb');
  const catalogPath = path.resolve('public/models/female/catalog.json');
  const attributionPath = path.resolve('public/models/female/ATTRIBUTION.md');

  assert.ok(fs.existsSync(glbPath), 'anatomy-female.glb must exist');
  assert.ok(fs.existsSync(catalogPath), 'female catalog.json must exist');
  assert.ok(fs.existsSync(attributionPath), 'female ATTRIBUTION.md must exist');

  assert.ok(fs.statSync(glbPath).size > 5_000_000, 'anatomy-female.glb must be full multi-system mesh');

  const buf = fs.readFileSync(glbPath);
  const jsonLen = buf.readUInt32LE(12);
  const gltfJson = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const nodeNames = new Set((gltfJson.nodes || []).map((n: { name?: string }) => n.name));

  for (const requiredGroup of ['skin', 'skeleton', 'muscles', 'organs', 'vessels', 'nerves']) {
    assert.ok(nodeNames.has(requiredGroup), `GLB must contain group node ${requiredGroup}`);
  }
  for (const femaleOrgan of [
    'uterus',
    'ovary_l',
    'ovary_r',
    'fallopian_tubes',
    'vagina',
    'breast_l',
    'breast_r',
  ]) {
    assert.ok(nodeNames.has(femaleOrgan), `GLB must contain female structure ${femaleOrgan}`);
  }
});

test('Female catalog provides joint hotspots and layer mappings', () => {
  const catalogPath = path.resolve('public/models/female/catalog.json');
  const catalog: FemaleCatalogEntry[] = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  const map = new Map<string, FemaleCatalogEntry>(catalog.map((c) => [c.key, c]));

  const femaleJoints = catalog.filter((c) => c.system === 'joints' && Array.isArray(c.anchorFemale));
  assert.equal(femaleJoints.length, 12, 'Expected 12 female joint hotspot anchors');

  assert.equal(mapFemaleGroupToLayer('skin', 'skin'), 'skin');
  assert.equal(mapFemaleGroupToLayer('skeleton', 'pelvis'), 'skeleton');
  assert.equal(mapFemaleGroupToLayer('muscles', 'pelvic_floor'), 'muscles');
  assert.equal(mapFemaleGroupToLayer('organs', 'uterus'), 'organs');
  assert.equal(mapFemaleGroupToLayer('organs', 'spleen'), 'lymphatic');
  assert.equal(mapFemaleGroupToLayer('organs', 'thymus'), 'lymphatic');
  assert.equal(mapFemaleGroupToLayer('vessels', 'aorta'), 'circulatory');
  assert.equal(mapFemaleGroupToLayer('nerves', 'spinal_cord'), 'nervous');

  assert.equal(cleanFemaleMeshName('ovary_l', map), 'Ovary (Left)');
  assert.equal(cleanFemaleMeshName('breast_r', map), 'Breast (Right)');
  assert.equal(cleanFemaleMeshName('uterus', map), 'Uterus');

  const ta2Keys = getFemaleTa2LookupKeys('fallopian_tubes', 'Fallopian Tubes');
  assert.ok(ta2Keys.includes('uterine tube'), 'Expected uterine tube TA2 lookup alias');
  assert.ok(FEMALE_PART_CLINICAL_NOTES.uterus.highYieldFact.length > 20);
  assert.match(explanation('reproductive', 'reproductive', 'female'), /ovaries|uterus/i);
});
