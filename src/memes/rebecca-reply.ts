import type { Client, Message } from 'discord.js';
import { matchesCorrectionTrigger, mentionFactsPrompt } from '../corrections/facts.js';
import { installStringIssues } from '../corrections/install-string.js';
import { isCorrectionPost, isTrusted, startCorrectionCooldown } from '../corrections/watcher.js';
import { loadConfig } from '../config.js';
import { getHistoryContext } from '../history.js';
import { safeGenerateSpaceReply } from '../llm/rebecca.js';
import { root as log } from '../logger.js';
import { idsInContext, stripUnknownMentions } from './mentions.js';
import { rollBehavior } from './moods.js';
import { seasonalAccent, seasonalFlavor } from './seasonal.js';
import { isRebeccaSummoned } from './summon.js';
import type { Meme } from './types.js';

const TYPING_INTERVAL_MS = 8_000;

async function needsStarPilotFacts(message: Message): Promise<boolean> {
  if (matchesCorrectionTrigger(message.content)) return true;
  const repliedToId = message.reference?.messageId;
  return repliedToId ? isCorrectionPost(repliedToId) : false;
}

const QUESTION_OPENER = /^\s*(?:(?:hey|wait|ok|okay|so|but|and|also|hmm|um)\b[\s,]*)?(?:what|why|how|when|where|which|who|is|isn'?t|are|aren'?t|does|doesn'?t|do|don'?t|did|didn'?t|can|can'?t|could|would|should|will|won'?t|has|have)\b/i;
const POLITE_ASK = /\b(?:can|could|would|will) you\b|\bplease\b/i;

export function looksLikeQuestion(content: string): boolean {
  const withoutUrls = content.replace(/https?:\/\/\S+/g, ' ');
  return /[?？]\s*$/.test(content) || /[?？]/.test(withoutUrls) || QUESTION_OPENER.test(content) || POLITE_ASK.test(content);
}

async function isMaintainerNoteOnCorrection(message: Message): Promise<boolean> {
  const repliedToId = message.reference?.messageId;
  if (!repliedToId || looksLikeQuestion(message.content)) return false;
  const me = message.guild?.members.me;
  if (!me) return false;
  const mentionedOnPurpose = message.mentions.has(me, { ignoreRepliedUser: true, ignoreEveryone: true });
  if (mentionedOnPurpose || /\b(re)?becca\b|uwu|owo/i.test(message.content)) return false;
  return isTrusted(message, loadConfig().trustedRoleIds) && (await isCorrectionPost(repliedToId));
}

const TRUSTED_HELPER_RULE =
  'Lines marked [trusted helper] are StarPilot maintainers. They outrank your facts and know newer things than you do. Never argue with or correct them; when one says what someone should do, back them up and help with that, for example by giving the steps.';

function trustedAuthorCheck(): (m: Message) => Promise<boolean> {
  const { trustedRoleIds } = loadConfig();
  const byAuthor = new Map<string, Promise<boolean>>();
  if (trustedRoleIds.length === 0) return () => Promise.resolve(false);
  return (m) => {
    if (m.author.bot || !m.guild) return Promise.resolve(false);
    if (m.member) return Promise.resolve(isTrusted(m, trustedRoleIds));
    let known = byAuthor.get(m.author.id);
    if (!known) {
      known = m.guild.members
        .fetch(m.author.id)
        .then((member) => member.roles.cache.some((r) => trustedRoleIds.includes(r.id)))
        .catch(() => false);
      byAuthor.set(m.author.id, known);
    }
    return known;
  };
}

export const rebeccaReply: Meme = {
  name: 'rebecca-reply',
  shouldFire: (message, client) => isRebeccaSummoned(message, client),
  run: async (message: Message, client: Client) => {
    if (await isMaintainerNoteOnCorrection(message)) return;
    const history = await getHistoryContext(message.channel, undefined, trustedAuthorCheck()).catch(() => '');
    let typing = true;
    const keepTyping = (async () => {
      while (typing) {
        if (message.channel.isSendable()) await message.channel.sendTyping().catch(() => {});
        await new Promise((r) => setTimeout(r, TYPING_INTERVAL_MS));
      }
    })();
    try {
      const withFacts = await needsStarPilotFacts(message);
      const typos = installStringIssues(message.content);
      const typoPrompt = typos.length
        ? `Install string check (computed by code, reliable). Point out the exact mistake even if they asked about something else:\n${typos.map((t) => `- ${t}`).join('\n')}`
        : undefined;
      const flavor = [rollBehavior(), withFacts ? seasonalAccent() : seasonalFlavor()].filter(Boolean).join('\n\n');
      const facts = withFacts
        ? [mentionFactsPrompt(), typoPrompt, flavor && 'The mood or seasonal flavor below is a light touch on tone only (a short phrase or an emoji at most); the help comes first and the facts stay exact.']
        : [];
      const extraPrompt = [/^\[trusted helper\] /m.test(history) ? TRUSTED_HELPER_RULE : undefined, ...facts, flavor].filter(Boolean).join('\n\n') || undefined;
      const outcome = await safeGenerateSpaceReply(history, {
        extraSystemPrompt: extraPrompt,
        client,
        triggerMessage: message,
      });
      if (outcome.kind === 'silent') return;
      const text = stripUnknownMentions(outcome.text, idsInContext(history));
      if (!text) return;
      const sent = await message.reply({ content: text, allowedMentions: { parse: [], repliedUser: true } });
      if (withFacts) startCorrectionCooldown(message.channelId);
      // Discord generates link previews even for named markdown links; suppress them.
      await sent.suppressEmbeds().catch((err) => log.warn({ err }, 'Failed to suppress embeds'));
    } finally {
      typing = false;
      await keepTyping;
    }
  },
};
