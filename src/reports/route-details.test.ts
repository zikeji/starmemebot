import { describe, expect, it } from 'vitest';
import { DESCRIBED_WORDS, detailWords, isEmptyRoute, mergeSubmissions, nudgeText, precheck, routeSubmission, type MessageLike } from './route-details.js';

const ROUTE = 'a2a0ccea32023010/00000123--4ad5bc1a2e';
const TRACKER = { value: '[Mods Route Tracker →](https://discord.com/channels/1/2/3)' };

function starbot(description: string | null, extra: Partial<MessageLike> = {}): MessageLike {
  return { authorId: 'starbot', bot: true, content: '<@42>', embeds: [{ title: null, description, fields: [TRACKER] }], ...extra };
}

describe('routeSubmission', () => {
  it('reads StarBot additional reports', () => {
    expect(routeSubmission(starbot('No additional info'))).toEqual({ submitterId: '42', details: 'No additional info' });
  });

  it('ignores StarBot ready feedback, split threads and other embeds', () => {
    const titled = starbot('it braked', { embeds: [{ title: '💬 Feedback', description: 'it braked', fields: [TRACKER] }] });
    expect(routeSubmission(titled)).toBeNull();
    const split = starbot('x', { embeds: [{ title: null, description: 'x', fields: [TRACKER, { value: '[Original Report →](u)' }] }] });
    expect(routeSubmission(split)).toBeNull();
    expect(routeSubmission(starbot('x', { content: 'Route shared by <@42>' }))).toBeNull();
  });

  it('reads routes people paste themselves', () => {
    const pasted = { authorId: '7', bot: false, content: `https://connect.comma.ai/${ROUTE}`, embeds: [] };
    expect(routeSubmission(pasted)).toEqual({ submitterId: '7', details: pasted.content });
    expect(routeSubmission({ authorId: '7', bot: false, content: 'same thing again today', embeds: [] })).toBeNull();
  });
});

describe('detailWords', () => {
  it('does not count routes, links, labels or StarBot filler', () => {
    expect(detailWords('No additional info')).toBe(0);
    expect(detailWords(`${ROUTE} here you go`)).toBe(3);
    expect(detailWords('**[Route 2]** same issue again')).toBe(3);
    expect(detailWords(`https://connect.comma.ai/${ROUTE}/120/180 <@1>`)).toBe(0);
    expect(detailWords('No additional info\nNo additional info\nthanks')).toBe(1);
  });
});

describe('precheck', () => {
  const empty = { submitterId: '42', details: 'No additional info' };
  const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(' ');

  it('hands short or empty routes to the model', () => {
    expect(precheck(empty, [])).toBe('ask');
    expect(precheck({ submitterId: '42', details: 'here you go, hope this helps, thanks for looking into it' }, [])).toBe('ask');
  });

  it('skips the model once the submitter wrote enough, across messages', () => {
    expect(precheck({ submitterId: '42', details: words(DESCRIBED_WORDS) }, [])).toBe('described');
    const later = [
      { authorId: '42', bot: false, trusted: false, content: words(15) },
      { authorId: '42', bot: false, trusted: false, content: words(DESCRIBED_WORDS - 15) },
    ];
    expect(precheck(empty, later)).toBe('described');
    expect(precheck(empty, [{ authorId: '42', bot: false, trusted: false, content: words(DESCRIBED_WORDS - 1) }])).toBe('ask');
  });

  it('leaves it to a helper who already posted', () => {
    expect(precheck(empty, [{ authorId: '9', bot: false, trusted: true, content: 'what happened?' }])).toBe('trusted-cancelled');
  });

  it('does not count other people or bots as the submitter explaining', () => {
    const later = [
      { authorId: 'starbot', bot: true, trusted: false, content: words(40) },
      { authorId: '8', bot: false, trusted: false, content: words(40) },
    ];
    expect(precheck(empty, later)).toBe('ask');
  });
});

describe('isEmptyRoute', () => {
  it('is true only when almost nothing came with the route', () => {
    expect(isEmptyRoute({ submitterId: '42', details: 'No additional info' }, [])).toBe(true);
    expect(isEmptyRoute({ submitterId: '42', details: `${ROUTE} here` }, [])).toBe(true);
    expect(isEmptyRoute({ submitterId: '42', details: 'same issue again' }, [])).toBe(false);
    const merged = mergeSubmissions({ submitterId: '42', details: 'No additional info' }, { submitterId: '42', details: 'No additional info' });
    expect(isEmptyRoute(merged, [])).toBe(true);
  });
});

describe('mergeSubmissions', () => {
  it('keeps what came with each route', () => {
    expect(mergeSubmissions({ submitterId: '42', details: 'a' }, { submitterId: '42', details: 'b' })).toEqual({ submitterId: '42', details: 'a\nb' });
  });
});

describe('nudgeText', () => {
  it('pings the submitter and has no em dash', () => {
    expect(nudgeText('42')).toMatch(/^<@42> /);
    expect(nudgeText('42')).not.toContain('\u2014');
  });
});
