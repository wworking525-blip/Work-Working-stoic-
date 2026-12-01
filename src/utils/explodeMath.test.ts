import test from 'node:test';
import assert from 'node:assert/strict';
import { computeExplodeVector, getLayerExplodeMultiplier } from './explodeMath';

test('getLayerExplodeMultiplier ranks superficial layers further outward than skeletal core', () => {
  assert.ok(getLayerExplodeMultiplier('muscles') > getLayerExplodeMultiplier('organs'));
  assert.ok(getLayerExplodeMultiplier('organs') > getLayerExplodeMultiplier('skeleton'));
  assert.ok(getLayerExplodeMultiplier('lymphatic') > getLayerExplodeMultiplier('joints'));
});

test('computeExplodeVector separates left and right symmetric structures oppositely along X', () => {
  const left = computeExplodeVector(0.22, 0.95, 0.02, 'muscles', 'Deltoid.l');
  const right = computeExplodeVector(-0.22, 0.95, 0.02, 'muscles', 'Deltoid.r');

  assert.ok(left.dx > 0.5, 'left lateral structure explodes +X');
  assert.ok(right.dx < -0.5, 'right lateral structure explodes -X');
  assert.ok(Math.abs(left.dx + right.dx) < 1e-6, 'bilateral vectors mirror across midline');
  assert.ok(left.dy > 0, 'upper-body structure rises slightly when exploded');
});

test('computeExplodeVector handles zero-origin midline landmarks using anatomical naming hints', () => {
  const heart = computeExplodeVector(0, 1.08, 0, 'organs', 'Heart');
  const vertebra = computeExplodeVector(0, 1.0, 0, 'skeleton', 'Thoracic vertebra T6');
  const leftRib = computeExplodeVector(0, 1.05, 0, 'skeleton', 'Rib 5.l');

  assert.ok(heart.dz > 0.5, 'anterior visceral organs pull forward (+Z)');
  assert.ok(vertebra.dz < -0.2, 'posterior vertebral structures separate backward (-Z)');
  assert.ok(leftRib.dx > 0.2, 'left-named origin fallback separates +X');
});

test('computeExplodeVector separates cranial vs caudal regions vertically within clamped bounds', () => {
  const skull = computeExplodeVector(0, 1.62, 0.04, 'skeleton', 'Cranium');
  const femur = computeExplodeVector(0.12, 0.25, 0.01, 'skeleton', 'Femur.l');

  assert.ok(skull.dy > 0);
  assert.ok(femur.dy < 0);
  assert.ok(skull.dy <= 0.45 && femur.dy >= -0.36);
});
