import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { loadConfig } from '../config.js';
import { createLogger } from '../logger.js';

const log = createLogger('temporary-facts');

export const MAX_TEMPORARY_FACTS = 5;
export const MAX_FACT_LENGTH = 500;
export const DEFAULT_HOURS = 72;
export const MAX_HOURS = 24 * 30;
const HOUR_MS = 60 * 60 * 1000;

export interface TemporaryFact {
  id: string;
  text: string;
  keywords: string[];
  setBy: string;
  setAt: string;
  expiresAt: string;
}

interface Stored {
  nextId: number;
  facts: TemporaryFact[];
}

let cache: Stored = { nextId: 1, facts: [] };
let writeQueue: Promise<unknown> = Promise.resolve();

function serialized<T>(write: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(write, write);
  writeQueue = run.catch(() => undefined);
  return run;
}

function active(stored: Stored, now: Date): TemporaryFact[] {
  return stored.facts.filter((f) => Date.parse(f.expiresAt) > now.getTime());
}

async function readStored(): Promise<Stored> {
  try {
    const parsed = JSON.parse(await readFile(loadConfig().temporaryFactsFile, 'utf8')) as Partial<Stored>;
    return { nextId: Number(parsed.nextId) || 1, facts: Array.isArray(parsed.facts) ? parsed.facts : [] };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return { nextId: 1, facts: [] };
    throw err;
  }
}

async function writeStored(stored: Stored): Promise<void> {
  const file = loadConfig().temporaryFactsFile;
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(stored, null, 2)}\n`, 'utf8');
  cache = stored;
}

export async function loadTemporaryFacts(): Promise<void> {
  cache = await readStored();
  log.info({ count: cache.facts.length }, 'Temporary facts loaded');
}

export function currentTemporaryFacts(now: Date = new Date()): TemporaryFact[] {
  return active(cache, now);
}

export function parseKeywords(raw: string | null | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((k) => k.trim().toLowerCase())
    .filter((k) => k.length >= 3)
    .slice(0, 10);
}

export function addTemporaryFact(
  input: { text: string; keywords: string[]; setBy: string; hours?: number | null },
  now: Date = new Date(),
): Promise<TemporaryFact | string> {
  return serialized(async () => {
    const stored = await readStored();
    const live = active(stored, now);
    const text = input.text.replace(/\s+/g, ' ').trim();
    if (!text) return 'The fact is empty.';
    if (text.length > MAX_FACT_LENGTH) return `Keep it under ${MAX_FACT_LENGTH} characters.`;
    if (live.length >= MAX_TEMPORARY_FACTS) return `There are already ${MAX_TEMPORARY_FACTS} active temporary facts; unset one first.`;
    const hours = Math.min(Math.max(Math.round(input.hours ?? DEFAULT_HOURS), 1), MAX_HOURS);
    const fact: TemporaryFact = {
      id: `T${stored.nextId}`,
      text,
      keywords: input.keywords,
      setBy: input.setBy,
      setAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + hours * HOUR_MS).toISOString(),
    };
    await writeStored({ nextId: stored.nextId + 1, facts: [...live, fact] });
    return fact;
  });
}

export function removeTemporaryFact(id: string, now: Date = new Date()): Promise<TemporaryFact[]> {
  return serialized(async () => {
    const stored = await readStored();
    const target = id.trim().toUpperCase();
    const live = active(stored, now);
    const removed = target === 'ALL' ? live : live.filter((f) => f.id === target);
    await writeStored({ nextId: stored.nextId, facts: live.filter((f) => !removed.includes(f)) });
    return removed;
  });
}

export function temporaryFactsPrompt(facts: TemporaryFact[] = currentTemporaryFacts()): string {
  if (facts.length === 0) return '';
  return [
    'Current notices from the maintainers (temporary; where one conflicts with the facts above, follow the notice):',
    ...facts.map((f) => `- ${f.text}`),
  ].join('\n');
}

export function matchesTemporaryKeyword(content: string, facts: TemporaryFact[] = currentTemporaryFacts()): boolean {
  const lower = content.toLowerCase();
  return facts.some((f) => f.keywords.some((k) => lower.includes(k)));
}
