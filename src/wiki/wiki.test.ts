import { describe, expect, it } from 'vitest';
import { buildSections, slugify } from './wiki.js';

describe('slugify', () => {
  it.each([
    ["What if it won't start?", 'what-if-it-wont-start'],
    ['Comma 3/3X', 'comma-33x'],
    ['Remote access {#pairing}', 'pairing'],
    ['Channel names and the one-time migration', 'channel-names-and-the-one-time-migration'],
    ['What does “Author tested on” mean?', 'what-does-author-tested-on-mean'],
  ])('matches the anchor the wiki generates for %s', (heading, anchor) => expect(slugify(heading)).toBe(anchor));
});

describe('buildSections', () => {
  it('numbers repeated headings like the site and leaves the id marker out of the title', () => {
    const filler = 'Enough text to be kept as a section.';
    const content = `# Page\n## Setup\n${filler}\n## Setup\n${filler}\n## Setup_1\n${filler}\n## Remote access {#pairing}\n${filler}`;
    const sections = buildSections({ path: 'p.md', title: 'Page', content, url: 'https://w/p/' }).slice(1);
    expect(sections.map((s) => s.url.split('#')[1])).toEqual(['setup', 'setup_1', 'setup_2', 'pairing']);
    expect(sections.at(-1)!.title).toBe('Page › Remote access');
  });
});
