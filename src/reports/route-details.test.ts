import { describe, expect, it } from 'vitest';
import { describesDrive, needsNudge, nudgeText, routeSubmission, type MessageLike } from './route-details.js';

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

describe('describesDrive', () => {
  it('does not count routes, links, labels or StarBot filler as a description', () => {
    expect(describesDrive('No additional info')).toBe(false);
    expect(describesDrive(`${ROUTE} here you go`)).toBe(false);
    expect(describesDrive('**[Route 2]** same issue again')).toBe(false);
    expect(describesDrive(`https://connect.comma.ai/${ROUTE}/120/180 <@1>`)).toBe(false);
  });

  it('accepts a sentence about the drive', () => {
    expect(describesDrive(`${ROUTE} braked hard at a green light around minute 5`)).toBe(true);
  });
});

describe('needsNudge', () => {
  const empty = { submitterId: '42', details: 'No additional info' };

  it('nudges when nobody explains the route', () => {
    expect(needsNudge(empty, [])).toBe(true);
    expect(needsNudge(empty, [{ authorId: '42', bot: false, trusted: false, content: 'there it is' }])).toBe(true);
  });

  it('stays quiet when the route came with details', () => {
    expect(needsNudge({ submitterId: '42', details: 'it phantom braked twice near the end of the drive' }, [])).toBe(false);
  });

  it('stays quiet when they explain it afterwards, across messages', () => {
    const later = [
      { authorId: '42', bot: false, trusted: false, content: 'it braked hard' },
      { authorId: '42', bot: false, trusted: false, content: 'about 12 minutes in' },
    ];
    expect(needsNudge(empty, later)).toBe(false);
  });

  it('leaves it to a helper who already posted', () => {
    expect(needsNudge(empty, [{ authorId: '9', bot: false, trusted: true, content: 'what happened?' }])).toBe(false);
  });

  it('ignores other bots and other people', () => {
    const later = [
      { authorId: 'starbot', bot: true, trusted: false, content: 'The report is now marked WAITING FOR DEV, a long message' },
      { authorId: '8', bot: false, trusted: false, content: 'I have the same problem on my car every single day' },
    ];
    expect(needsNudge(empty, later)).toBe(true);
  });
});

describe('nudgeText', () => {
  it('pings the submitter and has no em dash', () => {
    expect(nudgeText('42')).toMatch(/^<@42> /);
    expect(nudgeText('42')).not.toContain('\u2014');
  });
});
