import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchWikiPages } from './fetcher.js';

const TREES: Record<string, Array<{ path: string; sha: string; type: string }>> = {
  main1: [{ path: 'docs/faq.md', sha: 'faq-main', type: 'blob' }],
  testing1: [
    { path: 'docs/faq.md', sha: 'faq-testing', type: 'blob' },
    { path: 'docs/usage/zerog.md', sha: 'zerog', type: 'blob' },
    { path: 'README.md', sha: 'readme', type: 'blob' },
  ],
  testing2: [{ path: 'docs/usage/new.md', sha: 'zerog', type: 'blob' }],
};
const BLOBS: Record<string, string> = { 'faq-main': '# FAQ', 'faq-testing': '# FAQ next', zerog: '# ZeroG\n\n## Install a module' };

let dir: string;
let testingRefStatus: number;
let testingSha: string;
let brokenPath: string | null;
let requests: string[];

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wiki-'));
  testingRefStatus = 200;
  testingSha = 'testing1';
  brokenPath = null;
  requests = [];
  vi.stubGlobal('fetch', async (url: string) => {
    requests.push(url);
    if (brokenPath && url.includes(brokenPath)) return new Response('', { status: 403 });
    const ref = url.match(/heads\/(\w+)$/)?.[1];
    if (ref === 'testing' && testingRefStatus !== 200) return new Response('', { status: testingRefStatus });
    if (ref) return Response.json({ object: { sha: ref === 'main' ? 'main1' : testingSha } });
    const tree = url.match(/trees\/([\w-]+)/)?.[1];
    if (tree) return Response.json({ tree: TREES[tree], truncated: false });
    const blob = url.match(/blobs\/([\w-]+)/)![1];
    return Response.json({ content: Buffer.from(BLOBS[blob]).toString('base64'), encoding: 'base64' });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('fetchWikiPages', () => {
  it('adds pages that only the testing docs have, linked to the testing wiki', async () => {
    const pages = await fetchWikiPages('o/r', dir);
    expect(pages.map((p) => [p.title, p.url, p.content.split('\n')[0]])).toEqual([
      ['FAQ', 'https://wiki.firestar.link/faq/', '# FAQ'],
      ['ZeroG (testing branch only)', 'https://wiki.firestar.link/testing/usage/zerog/', '# ZeroG'],
    ]);
  });

  it('refetches when only the testing docs moved', async () => {
    await fetchWikiPages('o/r', dir);
    testingSha = 'testing2';
    expect((await fetchWikiPages('o/r', dir)).map((p) => p.path)).toEqual(['faq.md', 'usage/new.md']);
  });

  it('still serves the main wiki when the testing docs are unavailable', async () => {
    testingRefStatus = 404;
    expect((await fetchWikiPages('o/r', dir)).map((p) => p.path)).toEqual(['faq.md']);
  });

  it.each(['trees/testing1', 'blobs/zerog'])('serves the main wiki when %s fails, and picks the testing pages up next time', async (broken) => {
    brokenPath = broken;
    expect((await fetchWikiPages('o/r', dir)).map((p) => p.path)).toEqual(['faq.md']);
    brokenPath = null;
    expect((await fetchWikiPages('o/r', dir)).map((p) => p.path)).toEqual(['faq.md', 'usage/zerog.md']);
  });

  it('serves the cache without refetching pages, even while the testing docs are unavailable', async () => {
    await fetchWikiPages('o/r', dir);
    for (const status of [200, 503]) {
      testingRefStatus = status;
      requests = [];
      expect((await fetchWikiPages('o/r', dir)).map((p) => p.path)).toEqual(['faq.md', 'usage/zerog.md']);
      expect(requests.every((url) => url.includes('/refs/'))).toBe(true);
    }
  });
});
