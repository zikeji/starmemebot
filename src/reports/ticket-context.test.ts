import { describe, expect, it } from 'vitest';
import { buildTicketContext, formatTicketLine, type ContextMessage } from './ticket-context.js';

const msg = (id: string, speaker: ContextMessage['speaker'], content: string, embeds: ContextMessage['embeds'] = []): ContextMessage => ({ id, speaker, content, embeds });

describe('formatTicketLine', () => {
  it('reads StarBot embeds and drops the tracker link fields', () => {
    const line = formatTicketLine(
      msg('1', 'StarBot', '<@42>', [{ title: null, description: 'No additional info', fields: [{ name: '​', value: '[Mods Route Tracker →](https://x)' }] }]),
      '42',
    );
    expect(line).toBe('[StarBot]: @submitter || No additional info');
  });

  it('keeps the report fields and hides other people behind roles', () => {
    const starter = msg('s', 'StarBot', '', [{
      title: null,
      description: null,
      fields: [{ name: 'By', value: '<@42>' }, { name: 'Observed Behavior', value: 'brakes hard for <@7> @everyone' }],
    }]);
    expect(formatTicketLine(starter, '42')).toBe('[StarBot]: By: @submitter | Observed Behavior: brakes hard for @someone everyone');
  });
});

describe('buildTicketContext', () => {
  it('marks the route post and lists the ticket metadata', () => {
    const text = buildTicketContext({
      title: 'Bug Report - Longitudinal',
      tags: ['OPEN', 'BUG'],
      starter: null,
      thread: [msg('a', 'trusted helper', 'can you retest on testing?'), msg('b', 'submitter', 'abc')],
      triggerIds: ['b'],
      submitterId: '42',
    });
    expect(text).toContain('Ticket title: Bug Report - Longitudinal');
    expect(text).toContain('Tags: OPEN, BUG');
    expect(text).toContain('Opening post: (unavailable)');
    expect(text).toContain('[trusted helper]: can you retest on testing?');
    expect(text).toContain('[submitter] (the route post): abc');
  });

  it('drops the oldest thread lines to stay within budget', () => {
    const thread = Array.from({ length: 30 }, (_, i) => msg(String(i), 'member', `${i} ${'x'.repeat(500)}`));
    const text = buildTicketContext({ title: 't', tags: [], starter: null, thread, triggerIds: [], submitterId: '42' });
    expect(text).not.toContain('[member]: 0 x');
    expect(text).toContain('[member]: 29 x');
  });
});
