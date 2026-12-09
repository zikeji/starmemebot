import { describe, expect, it } from 'vitest';
import { looksLikeQuestion } from './rebecca-reply.js';

describe('looksLikeQuestion', () => {
  it.each([
    'can you link the wiki page',
    'You meant https://flash.firestar.link?',
    'Hey, what branch is that on',
    'wait why did you suggest flashing',
    "isn't that only on testing",
    'please add the mirror link',
    'is that right？',
  ])('treats %j as a question for her', (text) => expect(looksLikeQuestion(text)).toBe(true));

  it.each([
    'He needs to do mayday.firestar.link or flash again. See the announcements',
    'Fresh installs. People still stuck on GitHub need to use MayDay',
    'kind of confidently incorrect there becca, they can use the new install URL',
    'see https://www.youtube.com/watch?v=abc for the walkthrough',
  ])('treats %j as a note', (text) => expect(looksLikeQuestion(text)).toBe(false));
});
