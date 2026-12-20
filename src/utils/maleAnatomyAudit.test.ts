import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { lookupMaleTa2Entry, TA2Entry } from './anatomyTA2Aliases';

test('unused duplicate GLB files are removed from public/models', () => {
  const removed = [
    'ecorche.glb',
    'muscles.glb',
    'organs.glb',
    'nervous-system.glb',
    'circulatory-system.glb',
  ];
  for (const name of removed) {
    assert.equal(
      fs.existsSync(path.resolve('public/models', name)),
      false,
      `${name} should have been removed`
    );
  }
  assert.ok(
    fs.existsSync(path.resolve('public/models/skeleton.glb')),
    'skeleton.glb fallback should remain available'
  );
});

test('100% of muscular.glb meshes resolve in ta2_dictionary.json using TA2 aliases', () => {
  const ta2: Record<string, TA2Entry> = JSON.parse(
    fs.readFileSync(path.resolve('public/data/ta2_dictionary.json'), 'utf8')
  );
  const buf = fs.readFileSync(path.resolve('public/models/muscular.glb'));
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const meshNodes: string[] = (gltf.nodes || [])
    .filter((n: { mesh?: number }) => n.mesh !== undefined)
    .map((n: { name?: string }) => n.name || '');

  assert.equal(meshNodes.length, 669, 'Expected 669 muscular.glb mesh nodes');

  const missing: string[] = [];
  for (const raw of meshNodes) {
    const cleaned = raw
      .replace(/\.l$/i, ' (Left)')
      .replace(/\.r$/i, ' (Right)')
      .replace(/^\(|\)$/g, '')
      .replace(/[_]+/g, ' ')
      .trim();
    if (!lookupMaleTa2Entry(raw, cleaned, ta2)) {
      missing.push(raw);
    }
  }
  assert.deepEqual(missing, [], `Expected 0 missing TA2 entries, got: ${missing.join(', ')}`);
});
