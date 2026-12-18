import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FEMALE_HRA_STRUCTURES,
  SEXUAL_DIMORPHISM_COMPARISONS,
  FEMALE_MUSCLE_BIOMECHANICS_NOTES,
  computeBodyMorphTransform,
  computeMuscularAtlasSexScale,
  lookupFemaleStructureSpec,
} from './femaleAnatomyRepo';

test('FEMALE_HRA_STRUCTURES maps key HuBMAP Visible Human Female GLB nodes cleanly', () => {
  const uterineArtery = lookupFemaleStructureSpec('uterine-arteries');
  assert.ok(uterineArtery, 'Should resolve uterine-arteries node from GLB');
  assert.equal(uterineArtery.system, 'cardiovascular');
  assert.match(uterineArtery.highYieldFact, /ureter/i);
  assert.ok(uterineArtery.fmaId?.startsWith('FMA:'));

  const ampulla = lookupFemaleStructureSpec('ampulla');
  assert.ok(ampulla, 'Should resolve ampulla node from GLB');
  assert.match(ampulla.commonPathology, /ectopic/i);

  const mammary = lookupFemaleStructureSpec('Mammary gland.l');
  assert.ok(mammary, 'Should resolve Mammary gland.l');
  assert.equal(mammary.uberonId, 'UBERON:0001911');
  assert.match(mammary.highYieldFact, /axillary/i);

  const cardinal = lookupFemaleStructureSpec('cardinal-ligaments');
  assert.ok(cardinal);
  assert.match(cardinal.displayName, /Cardinal/i);

  assert.ok(FEMALE_HRA_STRUCTURES.length >= 14);
  assert.ok(SEXUAL_DIMORPHISM_COMPARISONS.length >= 5);
  assert.ok(FEMALE_MUSCLE_BIOMECHANICS_NOTES.quads.includes('Q-angle'));
});

test('computeBodyMorphTransform applies neutral identity in male mode and gynecoid dimorphism in female mode', () => {
  const maleHip = computeBodyMorphTransform('Hip bone.l', 'skeleton', 'male');
  assert.deepEqual(maleHip.scale, [1, 1, 1]);
  assert.deepEqual(maleHip.offset, [0, 0, 0]);

  const femaleHipLeft = computeBodyMorphTransform('Hip bone.l', 'skeleton', 'female');
  assert.ok(femaleHipLeft.scale[0] > 1.05, 'Female pelvis should broaden transversely');
  assert.ok(femaleHipLeft.offset[0] > 0, 'Left hip bone should shift laterally +X');

  const femaleHipRight = computeBodyMorphTransform('Hip bone.r', 'skeleton', 'female');
  assert.ok(femaleHipRight.offset[0] < 0, 'Right hip bone should shift laterally -X');

  const femaleClavicle = computeBodyMorphTransform('Clavicle.l', 'skeleton', 'female');
  assert.ok(femaleClavicle.scale[0] < 1.0, 'Female biacromial clavicle span should taper slightly');
});

test('computeMuscularAtlasSexScale differentiates glutes vs shoulder girdle in female mode', () => {
  const maleGlutes = computeMuscularAtlasSexScale('glutes', 'left', 'male');
  assert.deepEqual(maleGlutes.scale, [1, 1, 1]);

  const femaleGlutes = computeMuscularAtlasSexScale('glutes', 'left', 'female');
  assert.ok(femaleGlutes.scale[0] > 1.02 && femaleGlutes.offset[0] > 0);

  const femaleShoulders = computeMuscularAtlasSexScale('front-shoulders', 'left', 'female');
  assert.ok(femaleShoulders.scale[0] < 0.95 && femaleShoulders.offset[0] < 0);
});
