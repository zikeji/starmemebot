import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildExport } from '../self-learning/export.js';
import { matchesCorrectionTrigger } from './facts.js';
import {
  addTemporaryFact,
  currentTemporaryFacts,
  loadTemporaryFacts,
  MAX_TEMPORARY_FACTS,
  parseKeywords,
  removeTemporaryFact,
  temporaryFactsPrompt,
  type TemporaryFact,
} from './temporary-facts.js';

process.env.DISCORD_TOKEN ??= 'test-token';
process.env.OPENAI_ENDPOINT ??= 'https://example.invalid/v1';
process.env.OPENAI_API_KEY ??= 'test-key';
process.env.OPENAI_MODEL ??= 'test-model';

const HOUR = 60 * 60 * 1000;

describe('temporary facts', () => {
  let dir: string;

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'tempfacts-'));
    process.env.TEMPORARY_FACTS_FILE = join(dir, 'temporary-facts.json');
    await loadTemporaryFacts();
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
    delete process.env.TEMPORARY_FACTS_FILE;
  });

  it('adds, lists and expires facts with sequential ids', async () => {
    const now = new Date('2026-12-01T00:00:00Z');
    const first = (await addTemporaryFact({ text: '  GitHub is   down. ', keywords: [], setBy: 'u1', hours: 2 }, now)) as TemporaryFact;
    const second = (await addTemporaryFact({ text: 'Second', keywords: [], setBy: 'u1' }, now)) as TemporaryFact;
    expect([first.id, second.id]).toEqual(['T1', 'T2']);
    expect(first.text).toBe('GitHub is down.');
    expect(currentTemporaryFacts(now).map((f) => f.id)).toEqual(['T1', 'T2']);
    expect(currentTemporaryFacts(new Date(now.getTime() + 3 * HOUR)).map((f) => f.id)).toEqual(['T2']);
    await loadTemporaryFacts();
    expect(currentTemporaryFacts(now)).toHaveLength(2);
  });

  it('refuses empty facts and more than the cap', async () => {
    expect(await addTemporaryFact({ text: '   ', keywords: [], setBy: 'u' })).toMatch(/empty/);
    for (let i = 0; i < MAX_TEMPORARY_FACTS; i++) await addTemporaryFact({ text: `fact ${i}`, keywords: [], setBy: 'u' });
    expect(await addTemporaryFact({ text: 'one too many', keywords: [], setBy: 'u' })).toMatch(/unset one first/);
  });

  it('removes one fact or all of them, and ids are not reused', async () => {
    await addTemporaryFact({ text: 'a', keywords: [], setBy: 'u' });
    await addTemporaryFact({ text: 'b', keywords: [], setBy: 'u' });
    expect((await removeTemporaryFact('t1')).map((f) => f.id)).toEqual(['T1']);
    expect(await removeTemporaryFact('T9')).toEqual([]);
    const third = (await addTemporaryFact({ text: 'c', keywords: [], setBy: 'u' })) as TemporaryFact;
    expect(third.id).toBe('T3');
    expect((await removeTemporaryFact('all')).map((f) => f.id)).toEqual(['T2', 'T3']);
    expect(currentTemporaryFacts()).toEqual([]);
  });

  it('builds the prompt block and extra triggers from active facts', async () => {
    expect(temporaryFactsPrompt()).toBe('');
    expect(matchesCorrectionTrigger('is starpilot down right now?')).toBe(false);
    await addTemporaryFact({ text: 'GitHub hid the org; working installs need nothing.', keywords: parseKeywords('github, Down ,x'), setBy: 'u' });
    expect(temporaryFactsPrompt()).toContain('- GitHub hid the org; working installs need nothing.');
    expect(matchesCorrectionTrigger('is starpilot down right now?')).toBe(true);
    expect(buildExport([], new Date(), currentTemporaryFacts())).toContain(': GitHub hid the org; working installs need nothing.');
  });

  it('parses keywords and drops very short ones', () => {
    expect(parseKeywords(' GitHub, down ,x, ,mirror')).toEqual(['github', 'down', 'mirror']);
    expect(parseKeywords(undefined)).toEqual([]);
  });
});
