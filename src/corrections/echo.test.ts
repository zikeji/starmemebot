import { describe, expect, it } from 'vitest';
import { dropEchoedName, dropSilentLines } from './echo.js';

describe('dropEchoedName', () => {
  it.each([
    ["bradley.exe ('21 Mazda CX-30): Unplug, wait 60s", "bradley.exe ('21 Mazda CX-30)", 'Unplug, wait 60s'],
    ["bradley.exe ('21 Mazda CX-30): Unplug, wait 60s", "bradley.exe ('21 Mazda CX-30)", 'Unplug, wait 60s'],
    ['bradley.exe: Unplug, wait 60s', "bradley.exe ('21 Mazda CX-30)", 'Unplug, wait 60s'],
    ['Swieder711: If it stays stuck', 'Swieder711', 'If it stays stuck'],
    ['Bob: use `stable`', 'Bob', 'use `stable`'],
    ["('21 Ev6) Yes, connect.comma.ai works", "jaxon ('21 Ev6)", 'Yes, connect.comma.ai works'],
    ["('21 EV6): Yes, it works", "jaxon ('21 Ev6)", 'Yes, it works'],
    ["(C3X)'s logs go in connect", 'Alex (C3X)', "(C3X)'s logs go in connect"],
    ['() use stable', 'Alex ()', '() use stable'],
    ['(C3X) Alex: use `stable`', '(C3X) Alex', 'use `stable`'],
    ['john doe (2023 Chevy Bolt EUV Premier): use `stable`', 'John Doe (2023 Chevy Bolt EUV Premier)', 'use `stable`'],
  ])('removes an echoed name from %j', (text, name, expected) => expect(dropEchoedName(text, name)).toBe(expected));

  it.each([
    ['Install with `install.firestar.link`', 'Install Guy'],
    ['install.firestar.link is for stable', 'Install'],
    ['Flash, then replug and rerun setup', 'Flash'],
    ['No, the reset comes first', 'No'],
    ['Do not flash yet, try the reset first', 'Do Not Disturb'],
    ['Use stable, not testing.', 'Use Stable'],
    ['In Galaxy, go to Tools', 'In Galaxy'],
    ['StarPilot uses `stable`', 'Star Pilot'],
    ['One-time migration runs on its own', 'One'],
    ['Bolt EUV tuning goes through a Feedback ticket', 'Joe - 2023 Bolt EUV'],
    ['Someone\nuse `stable`', 'Someone'],
    ['Someone (if on testing): update', 'Someone'],
    ['Someone, (if on testing) update', 'Someone'],
    ['John Doe (23 Bolt)', 'John Doe (23 Bolt)'],
  ])('keeps a real sentence: %j', (text, name) => expect(dropEchoedName(text, name)).toBe(text));
});

describe('dropSilentLines', () => {
  it.each([
    '@P1 stay_silent',
    '@P1 stay_silent\n@P2 stay_silent',
    '@P1 `stay_silent`',
    '@P1 **stay_silent**',
    '@P1 _stay_silent_',
    '@P1 stay_silent({})',
    '<@1> Swieder711: stay_silent',
    'John Doe: stay_silent',
  ])('treats %j as silence', (text) => expect(dropSilentLines(text)).toBe(''));

  it('keeps the real lines and real answers that mention the word', () => {
    expect(dropSilentLines('@P1 stay_silent\n@P2 use `stable`')).toBe('@P2 use `stable`');
    expect(dropSilentLines('never stay_silent when asked')).toBe('never stay_silent when asked');
    expect(dropSilentLines('TL;DR: stay silent')).toBe('TL;DR: stay silent');
    expect(dropSilentLines('stay_silent 日本語')).toBe('stay_silent 日本語');
  });
});
