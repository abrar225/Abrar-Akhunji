import assert from 'node:assert/strict';
import test from 'node:test';
import portfolio from '../../src/data/portfolio.json' with { type: 'json' };
import services from '../../src/data/services.json' with { type: 'json' };
import { caseContent } from '../../src/patchbay/caseContent.js';
import { serviceProof } from '../../src/patchbay/flightContent.js';
import { writingEntries } from '../../src/patchbay/writingContent.js';

test('every case study shows real architecture and either decisions or features', () => {
  for (const project of portfolio.projects) {
    const { steps, decisions, features } = caseContent(project);
    assert.ok(steps.length >= 3, project.slug);
    assert.ok(steps.every(({ title, detail }) => title && detail !== 'Part of the project architecture.'), project.slug);
    assert.ok(decisions.length || features.length, project.slug);
  }
});

test('every Hire service links to projects that exist', () => {
  for (const service of services.services) {
    assert.ok(service.proof.length > 0, service.id);
    assert.equal(serviceProof(service, portfolio.projects).length, service.proof.length, service.id);
  }
});

test('the homepage shows the newest post followed by the two pinned ones', () => {
  const pinned = ['fixo-flow-local-whisper-mlx-desktop-voice-dictation-architecture', 'packetlark-local-first-api-workbench-quickjs-openapi-mcp'];
  const posts = ['newest', 'second', ...pinned].map(slug => ({ slug, title: slug, date: '2026-12-23' }));
  assert.deepEqual(writingEntries(posts).map(({ title }) => title), ['newest', ...pinned]);
  assert.deepEqual(writingEntries(posts.slice(2)).map(({ title }) => title), pinned);
});
