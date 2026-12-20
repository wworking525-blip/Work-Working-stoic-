import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('Z-Anatomy asset files exist in public directory', () => {
  const cheatsheetPath = path.resolve('public/images/z_anatomy_cheatsheet.png');
  const splashPath = path.resolve('public/images/z_anatomy_splash.png');
  const ta2DictPath = path.resolve('public/data/ta2_dictionary.json');
  const ta2CsvPath = path.resolve('public/data/TA2.csv');

  assert.ok(fs.existsSync(cheatsheetPath), 'z_anatomy_cheatsheet.png must exist');
  assert.ok(fs.existsSync(splashPath), 'z_anatomy_splash.png must exist');
  assert.ok(fs.existsSync(ta2DictPath), 'ta2_dictionary.json must exist');
  assert.ok(fs.existsSync(ta2CsvPath), 'TA2.csv must exist');
});

test('ta2_dictionary.json contains indexed multilingual terms', () => {
  const ta2DictPath = path.resolve('public/data/ta2_dictionary.json');
  const rawData = fs.readFileSync(ta2DictPath, 'utf8');
  const dict = JSON.parse(rawData);

  const termCount = Object.keys(dict).length;
  assert.ok(termCount > 10000, `Expected > 10,000 indexed terms, got ${termCount}`);

  // Test standard anatomical structures
  assert.ok(dict['femur'], 'Dictionary should include femur');
  assert.equal(dict['femur'].en.toLowerCase(), 'femur');
  assert.equal(dict['femur'].la.toLowerCase(), 'os femoris');

  assert.ok(dict['heart'] || dict['cor'], 'Dictionary should include heart or cor');
  assert.ok(dict['humerus'], 'Dictionary should include humerus');
  assert.ok(dict['cranium'], 'Dictionary should include cranium');
});

test('Z-Anatomy TA2 translations provide Spanish, French, and Latin', () => {
  const ta2DictPath = path.resolve('public/data/ta2_dictionary.json');
  const dict = JSON.parse(fs.readFileSync(ta2DictPath, 'utf8'));

  const femur = dict['femur'];
  assert.ok(femur.id, 'Femur must have a TA2 ID');
  assert.ok(femur.es, 'Femur must have Spanish translation');
  assert.ok(femur.fr, 'Femur must have French translation');
  assert.ok(femur.la, 'Femur must have Latin translation');
});

test('cloned Models-of-human-anatomy repository contains full asset suite', () => {
  const repoDir = path.resolve('Models-of-human-anatomy');
  assert.ok(fs.existsSync(repoDir), 'Models-of-human-anatomy directory must exist');

  const expectedFiles = [
    'Anatomy-shortcuts.py',
    'CheatSheet.png',
    'icon.ico',
    'License.txt',
    'Readme.md',
    'TA2.csv',
    'TO DO List',
    'Z-Anatomy.zip',
    'Z-Biomechanics.7z',
  ];

  for (const file of expectedFiles) {
    const filePath = path.join(repoDir, file);
    assert.ok(fs.existsSync(filePath), `Cloned repository must include ${file}`);
    assert.ok(fs.statSync(filePath).size > 0, `${file} must not be empty`);
  }

  // Check master Blender 3D scene
  const startupBlend = path.join(repoDir, 'Z-Anatomy', 'Startup.blend');
  assert.ok(fs.existsSync(startupBlend), 'Startup.blend must exist in cloned Z-Anatomy');
  assert.ok(fs.statSync(startupBlend).size > 100000000, 'Startup.blend must be full uncompressed 300MB+ scene');
});

test('local E:\\Models-of-human-anatomy-master repository is linked and verified', () => {
  const eDriveDir = 'E:\\Models-of-human-anatomy-master';
  if (fs.existsSync(eDriveDir)) {
    assert.ok(fs.existsSync(path.join(eDriveDir, 'TA2.csv')), 'TA2.csv must exist on E: drive');
    assert.ok(fs.existsSync(path.join(eDriveDir, 'CheatSheet.png')), 'CheatSheet.png must exist on E: drive');
    assert.ok(fs.existsSync(path.join(eDriveDir, 'Z-Biomechanics.7z')), 'Z-Biomechanics.7z must exist on E: drive');
    assert.ok(fs.existsSync(path.join(eDriveDir, 'Z-Anatomy', 'Startup.blend')), 'Startup.blend must exist on E: drive');
  }
});

