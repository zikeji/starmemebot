import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateSpaceReply } from './rebecca.js';

vi.stubEnv('DISCORD_TOKEN', 'test-token');
vi.stubEnv('OPENAI_ENDPOINT', 'https://example.test');
vi.stubEnv('OPENAI_API_KEY', 'test-key');
vi.stubEnv('OPENAI_MODEL', 'test-model');
vi.stubEnv('OPENAI_VISION', 'false');

describe('generateSpaceReply', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('retries a reply cut off by the token cap instead of posting the fragment', async () => {
    const budgets: number[] = [];
    const replies = [
      { finish_reason: 'length', message: { role: 'assistant', content: 'Z' } },
      { finish_reason: 'stop', message: { role: 'assistant', content: 'Flashing it is, here are the steps.' } },
    ];
    vi.stubGlobal('fetch', async (_url: string, init?: { body: string }) => {
      if (!init?.body) return new Response('', { status: 404 });
      const body = JSON.parse(init.body);
      budgets.push(body.max_tokens);
      return new Response(JSON.stringify({ choices: [replies[budgets.length - 1]] }));
    });
    expect(await generateSpaceReply('Zikeji: flash it')).toEqual({ kind: 'reply', text: 'Flashing it is, here are the steps.' });
    expect(budgets).toEqual([400, 800]);
  });

  it('does not post a reply still cut off at the ceiling', async () => {
    const budgets: number[] = [];
    vi.stubGlobal('fetch', async (_url: string, init?: { body: string }) => {
      if (!init?.body) return new Response('', { status: 404 });
      budgets.push(JSON.parse(init.body).max_tokens);
      return new Response(JSON.stringify({ choices: [{ finish_reason: 'length', message: { role: 'assistant', content: 'Z' } }] }));
    });
    await expect(generateSpaceReply('Zikeji: flash it')).rejects.toThrow('cut off');
    expect(budgets).toEqual([400, 800, 1600]);
  });
});
