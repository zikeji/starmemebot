import { describe, expect, it } from 'vitest';
import { slugify } from './wiki.js';

describe('slugify', () => {
  it.each([
    ["What if it won't start?", 'what-if-it-wont-start'],
    ['Comma 3/3X', 'comma-33x'],
    ['Remote access {#pairing}', 'pairing'],
    ['Channel names and the one-time migration', 'channel-names-and-the-one-time-migration'],
    ['What does “Author tested on” mean?', 'what-does-author-tested-on-mean'],
  ])('matches the anchor the wiki generates for %s', (heading, anchor) => expect(slugify(heading)).toBe(anchor));
});
