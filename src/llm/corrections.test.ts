import type { Client, Message } from 'discord.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateCorrection } from './corrections.js';

vi.stubEnv('DISCORD_TOKEN', 'test-token');
vi.stubEnv('OPENAI_ENDPOINT', 'https://example.test');
vi.stubEnv('OPENAI_API_KEY', 'test-key');
vi.stubEnv('OPENAI_MODEL', 'test-model');

const anchor = { id: 'm1', guildId: 'g1', channelId: 'c1', author: { id: '42' } } as unknown as Message;
const candidate = { authorId: '42', displayName: 'Someone', messages: ['which branch'], installStringIssues: [] };

function modelReturns(finishReason: string, message: object): void {
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ choices: [{ finish_reason: finishReason, message }] })));
}

const run = () => generateCorrection({} as Client, anchor, 'context', [candidate]);

describe('generateCorrection', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('treats a reply cut off by the token cap as an error, not as silence', async () => {
    modelReturns('length', { role: 'assistant', content: '' });
    await expect(run()).rejects.toThrow('cut off');
  });

  it('never posts the fragment of a cut-off reply', async () => {
    modelReturns('length', { role: 'assistant', content: '@' });
    await expect(run()).rejects.toThrow('cut off');
  });

  it('stays silent only when the model asks to', async () => {
    modelReturns('tool_calls', {
      role: 'assistant',
      content: null,
      tool_calls: [{ id: 't1', type: 'function', function: { name: 'stay_silent', arguments: '{}' } }],
    });
    expect(await run()).toEqual({ kind: 'silent' });
  });

  it('drops the display name the model repeats after the mention', async () => {
    modelReturns('stop', { role: 'assistant', content: "@P1 Someone ('21 Bolt): use `stable`" });
    const taggedRun = () => generateCorrection({} as Client, anchor, 'context', [{ ...candidate, displayName: "Someone ('21 Bolt)" }]);
    expect(await taggedRun()).toEqual({ kind: 'reply', text: '<@42> use `stable`' });
  });

  it('drops stray punctuation the model leaves after the mention', async () => {
    modelReturns('stop', { role: 'assistant', content: '@P1; use `stable`' });
    expect(await run()).toEqual({ kind: 'reply', text: '<@42> use `stable`' });
  });

  it('strips echoed names on every line of a multi-person post', async () => {
    modelReturns('stop', { role: 'assistant', content: '@P1 Someone: use `stable`\n@P2 Bob: use `testing`' });
    const twoRun = () => generateCorrection({} as Client, anchor, 'context', [candidate, { ...candidate, authorId: '43', displayName: 'Bob' }]);
    expect(await twoRun()).toEqual({ kind: 'reply', text: '<@42> use `stable`\n<@43> use `testing`' });
  });

  it('keeps a sentence whose first word is also in the name', async () => {
    modelReturns('stop', { role: 'assistant', content: '@P1 Install with `install.firestar.link`' });
    const run2 = () => generateCorrection({} as Client, anchor, 'context', [{ ...candidate, displayName: 'Install Guy' }]);
    expect(await run2()).toEqual({ kind: 'reply', text: '<@42> Install with `install.firestar.link`' });
  });

  it('treats the tool name written as text as silence', async () => {
    modelReturns('stop', { role: 'assistant', content: '@P1 stay_silent' });
    expect(await run()).toEqual({ kind: 'silent' });
  });

  it('fills in the mention for a candidate tag', async () => {
    modelReturns('stop', { role: 'assistant', content: '@P1 use `stable`' });
    expect(await run()).toEqual({ kind: 'reply', text: '<@42> use `stable`' });
  });
});
