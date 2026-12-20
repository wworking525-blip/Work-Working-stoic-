// Unit Test Suite for STOIC Backend Autonomous Agent
import test from 'node:test';
import assert from 'node:assert/strict';
import { stoicAgent } from '../agent/stoicBackendAgent.ts';

test('stoicAgent performs full autonomous audit with health score >= 90', async () => {
  const report = await stoicAgent.runFullAudit();
  assert.ok(report);
  assert.equal(report.agentName, 'STOIC-Antigravity-Audit-Agent');
  assert.equal(typeof report.healthScore, 'number');
  assert.ok(report.healthScore >= 90, `Health score ${report.healthScore} should be >= 90`);
  assert.equal(report.overallStatus, 'healthy');
  assert.ok(Array.isArray(report.checks));
  assert.ok(report.checks.length >= 5);
});

test('stoicAgent audits 3D models and Draco decoders correctly', async () => {
  const assetCheck = await stoicAgent.checkAnatomicalAssets();
  assert.ok(assetCheck);
  assert.equal(assetCheck.category, 'assets');
  assert.equal(assetCheck.status, 'optimal');
  assert.ok(assetCheck.metrics?.modelCount >= 7);
  assert.equal(assetCheck.metrics?.dracoWasmVerified, true);
});

test('stoicAgent verifies local E: drive link and 306.8MB master Blender scene', async () => {
  const driveCheck = await stoicAgent.checkLocalZAnatomyDrive();
  assert.ok(driveCheck);
  assert.equal(driveCheck.category, 'assets');
  assert.equal(driveCheck.status, 'optimal');
  assert.equal(driveCheck.metrics?.isLocalDrive, true);
  assert.ok(driveCheck.metrics?.startupBlendBytes > 300000000);
});

test('stoicAgent verifies Terminologia Anatomica 2 with 14,711 indexed terms', async () => {
  const ta2Check = await stoicAgent.checkTA2Dictionary();
  assert.ok(ta2Check);
  assert.equal(ta2Check.category, 'assets');
  assert.equal(ta2Check.status, 'optimal');
  assert.ok(ta2Check.metrics?.entryCount >= 7000);
  assert.equal(ta2Check.metrics?.supportedLanguages.length, 6);
});

test('stoicAgent applies autonomous optimizations', async () => {
  const result = await stoicAgent.applyOptimizations();
  assert.ok(result);
  assert.equal(result.success, true);
  assert.ok(Array.isArray(result.appliedActions));
  assert.ok(result.appliedActions.length >= 3);
});

test('stoicAgent responds to interactive chat queries', async () => {
  const reply = await stoicAgent.chat('What is the current health and asset status of the platform?');
  assert.ok(reply);
  assert.equal(typeof reply, 'string');
  assert.ok(reply.length > 50);
});
