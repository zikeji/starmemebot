import type { Client, Message } from 'discord.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.stubEnv('DISCORD_TOKEN', 'test-token');
vi.stubEnv('OPENAI_ENDPOINT', 'https://example.test');
vi.stubEnv('OPENAI_API_KEY', 'test-key');
vi.stubEnv('OPENAI_MODEL', 'test-model');
vi.stubEnv('REPORT_FORUM_IDS', 'forum');
vi.stubEnv('TRUSTED_ROLE_IDS', 'sage');

const decide = vi.fn();
const recorded: Array<{ outcome: string; reason: string | null }> = [];

vi.mock('../llm/route-nudge.js', async (original) => ({ ...(await original<typeof import('../llm/route-nudge.js')>()), decideRouteNudge: (ctx: string, recheck?: unknown) => decide(ctx, recheck) }));
vi.mock('../llm/tools.js', () => ({ isDenylistedWithAncestors: async () => false }));
vi.mock('../self-learning/store.js', () => ({
  appendEntry: async (entry: { outcome: string; reason: string | null }) => {
    recorded.push(entry);
  },
}));
vi.mock('../store.js', () => ({
  createStore: () => {
    const map = new Map<string, unknown>();
    return { get: async (k: string) => map.get(k), set: async (k: string, v: unknown) => map.set(k, v), delete: async (k: string) => map.delete(k) };
  },
}));

const { observeReportMessage } = await import('./watcher.js');

const ROUTE = 'a2a0ccea32023010/00000123--4ad5bc1a2e';
const DELAY = 3 * 60 * 1000;
const client = { user: { id: 'rebecca' } } as unknown as Client;
let threadCount = 0;

function makeThread() {
  threadCount += 1;
  const id = `thread${threadCount}`;
  const messages: Message[] = [];
  const sent: string[] = [];
  const members = new Map([
    ['42', { roles: { cache: [{ id: 'member' }] } }],
    ['sage1', { roles: { cache: [{ id: 'sage' }] } }],
  ]);
  const guild = { id: 'g', members: { cache: { get: (k: string) => members.get(k) }, fetch: async (k: string) => members.get(k) ?? null } };
  let failNewerFetch = false;
  const thread = {
    id,
    name: 'Bug Report - Longitudinal',
    parentId: 'forum',
    parent: null,
    appliedTags: [],
    archived: false,
    locked: false,
    sendable: true,
    isThread: () => true,
    isDMBased: () => false,
    fetch: async () => thread,
    fetchStarterMessage: async () => null,
    messages: {
      fetch: async (opts: string | { limit: number; after?: string }) => {
        if (typeof opts === 'string') return messages.find((m) => m.id === opts) ?? Promise.reject(new Error('unknown'));
        if (opts.after) {
          if (failNewerFetch) throw new Error('fetch failed');
          const after = messages.find((m) => m.id === opts.after)!;
          return new Map(messages.filter((m) => m.createdTimestamp > after.createdTimestamp).map((m) => [m.id, m]));
        }
        return new Map(messages.slice(-opts.limit).map((m) => [m.id, m]));
      },
    },
    send: async ({ content }: { content: string }) => {
      sent.push(content);
      return post('rebecca', content, true);
    },
  };
  let clock = 0;
  function post(authorId: string, content: string, bot = false): Message {
    clock += 1000;
    const message = {
      id: `${id}-m${messages.length}`,
      author: { id: authorId, bot },
      content,
      embeds: [],
      createdTimestamp: clock,
      channel: thread,
      channelId: id,
      guild,
      guildId: 'g',
    } as unknown as Message;
    messages.push(message);
    return message;
  }
  return { post, sent, failNextRecheck: () => (failNewerFetch = true) };
}

async function settle(): Promise<void> {
  for (let i = 0; i < 40; i++) await new Promise((resolve) => setImmediate(resolve));
}

async function share(t: ReturnType<typeof makeThread>, text: string, authorId = '42'): Promise<void> {
  await observeReportMessage(t.post(authorId, text), client);
}

describe('observeReportMessage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    decide.mockReset();
    recorded.length = 0;
  });
  afterEach(() => vi.useRealTimers());

  it('posts the model ask after the wait, pinging only the submitter', async () => {
    const t = makeThread();
    decide.mockResolvedValue({ kind: 'ask', text: 'Roughly when did it brake?' });
    await share(t, ROUTE);
    await vi.advanceTimersByTimeAsync(DELAY - 1000);
    await settle();
    expect(t.sent).toEqual([]);
    await vi.advanceTimersByTimeAsync(1000);
    await settle();
    expect(t.sent).toEqual(['<@42> Roughly when did it brake?']);
    expect(recorded.map((r) => r.outcome)).toEqual(['posted']);
  });

  it('rechecks a silent decision on an empty route and posts the ask it then writes', async () => {
    const t = makeThread();
    decide
      .mockResolvedValueOnce({ kind: 'silent', reason: 'I need to ask whether the wobble returned' })
      .mockResolvedValueOnce({ kind: 'ask', text: 'Did the wobble come back?' });
    await share(t, ROUTE);
    await vi.advanceTimersByTimeAsync(DELAY);
    await settle();
    expect(decide).toHaveBeenCalledTimes(2);
    expect(decide.mock.calls[1][1]).toEqual({ reason: 'I need to ask whether the wobble returned', routeHadDescription: false });
    expect(t.sent).toEqual(['<@42> Did the wobble come back?']);
    expect(recorded.map((r) => r.outcome)).toEqual(['posted']);
  });

  it('stays silent on an empty route only when the recheck agrees, keeping both reasons', async () => {
    const t = makeThread();
    decide
      .mockResolvedValueOnce({ kind: 'silent', reason: 'the timing needs to be asked' })
      .mockResolvedValueOnce({ kind: 'silent', reason: 'a helper asked for this exact route' });
    await share(t, ROUTE);
    await vi.advanceTimersByTimeAsync(DELAY);
    await settle();
    expect(t.sent).toEqual([]);
    expect(recorded).toMatchObject([{ outcome: 'silent', reason: 'the timing needs to be asked (rechecked: a helper asked for this exact route)' }]);
  });

  it('keeps the first silence when the recheck fails, instead of posting the fallback', async () => {
    const t = makeThread();
    decide
      .mockResolvedValueOnce({ kind: 'silent', reason: 'I should ask when it happened' })
      .mockRejectedValueOnce(new Error('API error 429'));
    await share(t, ROUTE);
    await vi.advanceTimersByTimeAsync(DELAY);
    await settle();
    expect(t.sent).toEqual([]);
    expect(recorded).toMatchObject([{ outcome: 'silent', reason: 'I should ask when it happened (recheck failed: API error 429)' }]);
  });

  it('posts the fallback when the recheck tries to ask but its text is rejected, keeping the first reason', async () => {
    const t = makeThread();
    decide
      .mockResolvedValueOnce({ kind: 'silent', reason: 'I need to ask about the wobble' })
      .mockResolvedValueOnce({ kind: 'rejected', text: 'Ask <@7> about it', reason: 'contains a mention' });
    await share(t, ROUTE);
    await vi.advanceTimersByTimeAsync(DELAY);
    await settle();
    expect(t.sent[0]).toMatch(/^<@42> thanks for the route!/);
    expect(recorded[0].outcome).toBe('fallback');
    expect(recorded[0].reason).toContain('first silent: I need to ask about the wobble');
  });

  it('does not second-guess a silence whose reason asks for nothing', async () => {
    const t = makeThread();
    decide.mockResolvedValue({ kind: 'silent', reason: 'The submitter already pinpointed the issue on their retest route, segment 22.' });
    await share(t, ROUTE);
    await vi.advanceTimersByTimeAsync(DELAY);
    await settle();
    expect(decide).toHaveBeenCalledTimes(1);
    expect(recorded.map((r) => r.outcome)).toEqual(['silent']);
  });

  it('says a bare route post had no note even when the submitter wrote elsewhere', async () => {
    const t = makeThread();
    decide
      .mockResolvedValueOnce({ kind: 'silent', reason: 'I should ask when it happened' })
      .mockResolvedValueOnce({ kind: 'silent', reason: 'still explained' });
    t.post('42', 'braked hard again today');
    await share(t, ROUTE);
    await vi.advanceTimersByTimeAsync(DELAY);
    await settle();
    expect(decide.mock.calls[1][1]).toEqual({ reason: 'I should ask when it happened', routeHadDescription: false });
  });

  it('rechecks silence on a route with a short note too, saying it had one', async () => {
    const t = makeThread();
    decide
      .mockResolvedValueOnce({ kind: 'silent', reason: 'the timing still needs to be asked' })
      .mockResolvedValueOnce({ kind: 'ask', text: 'Roughly when did the set speed change?' });
    await share(t, `${ROUTE} i had the feeling it changed the set speed`);
    await vi.advanceTimersByTimeAsync(DELAY);
    await settle();
    expect(decide.mock.calls[1][1]).toEqual({ reason: 'the timing still needs to be asked', routeHadDescription: true });
    expect(t.sent).toEqual(['<@42> Roughly when did the set speed change?']);
    expect(recorded.map((r) => [r.outcome, r.reason])).toEqual([['posted', 'first silent: the timing still needs to be asked']]);
  });

  it('falls back to the fixed ask when the model fails on an empty route', async () => {
    const t = makeThread();
    decide.mockRejectedValue(new Error('429'));
    await share(t, ROUTE);
    await vi.advanceTimersByTimeAsync(DELAY);
    await settle();
    expect(t.sent[0]).toMatch(/^<@42> thanks for the route!/);
    expect(recorded.map((r) => r.outcome)).toEqual(['fallback']);
  });

  it('does not fall back when the submitter explained the drive just before the route', async () => {
    const t = makeThread();
    decide.mockRejectedValue(new Error('429'));
    t.post('42', 'car braked hard at about five minutes in');
    await share(t, ROUTE);
    await vi.advanceTimersByTimeAsync(DELAY);
    await settle();
    expect(t.sent).toEqual([]);
    expect(recorded.map((r) => r.outcome)).toEqual(['error']);
  });

  it('drops the ask when a trusted member posts while it is being written', async () => {
    const t = makeThread();
    decide.mockImplementation(async () => {
      t.post('sage1', 'looking at it now');
      return { kind: 'ask', text: 'Roughly when did it brake?' };
    });
    await share(t, ROUTE);
    await vi.advanceTimersByTimeAsync(DELAY);
    await settle();
    expect(t.sent).toEqual([]);
    expect(recorded.map((r) => r.outcome)).toEqual(['trusted-cancelled']);
  });

  it('does not post when the thread cannot be re-read', async () => {
    const t = makeThread();
    decide.mockImplementation(async () => {
      t.failNextRecheck();
      return { kind: 'ask', text: 'Roughly when did it brake?' };
    });
    await share(t, ROUTE);
    await vi.advanceTimersByTimeAsync(DELAY);
    await settle();
    expect(t.sent).toEqual([]);
    expect(recorded.map((r) => r.outcome)).toEqual(['error']);
  });

  it('checks again later when the submitter shares another route while the ask is being written', async () => {
    const t = makeThread();
    let calls = 0;
    decide.mockImplementation(async () => {
      calls += 1;
      if (calls === 1) await share(t, `${ROUTE.slice(0, -1)}f`);
      return { kind: 'ask', text: 'Roughly when did it brake?' };
    });
    await share(t, ROUTE);
    await vi.advanceTimersByTimeAsync(DELAY);
    await settle();
    expect(t.sent).toEqual([]);
    expect(recorded.map((r) => r.outcome)).toEqual(['superseded']);
    await vi.advanceTimersByTimeAsync(DELAY);
    await settle();
    expect(t.sent).toEqual(['<@42> Roughly when did it brake?']);
    expect(calls).toBe(2);
  });

  it('never nudges trusted members about their own routes', async () => {
    const t = makeThread();
    decide.mockResolvedValue({ kind: 'ask', text: 'Roughly when did it brake?' });
    await share(t, ROUTE, 'sage1');
    await vi.advanceTimersByTimeAsync(DELAY);
    await settle();
    expect(decide).not.toHaveBeenCalled();
    expect(t.sent).toEqual([]);
  });
});
