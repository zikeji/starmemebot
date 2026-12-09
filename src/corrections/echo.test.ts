import { describe, expect, it } from 'vitest';
import { dropEchoedName, dropSilentLines } from './echo.js';

describe('dropEchoedName', () => {
  it.each([
    ["bradley.exe ('21 Mazda CX-30): Unplug, wait 60s", "bradley.exe ('21 Mazda CX-30)", 'Unplug, wait 60s'],
    ['Sound System(23 BoltEUV) Since this is a StarPort issue', 'Trinity Sound System(23 BoltEUV)', 'Since this is a StarPort issue'],
    ['Swieder711: If it stays stuck', 'Swieder711', 'If it stays stuck'],
    ["Someone ('21 Bolt): use `stable`", 'Someone', 'use `stable`'],
    ['Someone, (if on testing) update', 'Someone', '(if on testing) update'],
    ['Bob: use `stable`', 'Bob', 'use `stable`'],
    ['john doe (2023 Chevy Bolt EUV Premier): use `stable`', 'John Doe (2023 Chevy Bolt EUV Premier)', 'use `stable`'],
    ['Someone\nuse `stable`', 'Someone Else', 'Someone\nuse `stable`'],
  ])('removes an echoed name from %j', (text, name, expected) => expect(dropEchoedName(text, name)).toBe(expected));

  it.each([
    ['Install with `install.firestar.link`', 'Install Guy'],
    ['Flash it with https://flash.firestar.link', 'Flash Gordon'],
    ['Some things to try: the reset', 'Someone Else'],
    ['Open a ticket in the feedback channel', 'OpenRoad'],
    ['Bolt tuning goes through a Feedback ticket', 'Some Thing (23 Bolt)'],
    ['Harness try a reset first', 'LKAS Harness'],
  ])('keeps a real sentence: %j', (text, name) => expect(dropEchoedName(text, name)).toBe(text));
});

describe('dropSilentLines', () => {
  it('removes tool names written as text, in any line', () => {
    expect(dropSilentLines('@P1 stay_silent')).toBe('');
    expect(dropSilentLines('@P1 stay_silent\n@P2 stay_silent')).toBe('');
    expect(dropSilentLines('@P1 `stay_silent`')).toBe('');
    expect(dropSilentLines('@P1 stay_silent\n@P2 use `stable`')).toBe('@P2 use `stable`');
  });

  it('keeps real answers that mention the word', () => {
    expect(dropSilentLines('never stay_silent when asked')).toBe('never stay_silent when asked');
  });
});
