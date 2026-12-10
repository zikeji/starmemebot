import { MessageFlags, type Client, type GuildMember, type Message } from 'discord.js';
import { isUserDenylisted, loadConfig } from '../config.js';
import { createLogger } from '../logger.js';
import { appendEntry } from '../self-learning/store.js';
import { createStore } from '../store.js';
import { needsNudge, nudgeText, routeSubmission, type LaterMessage, type RouteSubmission } from './route-details.js';

const log = createLogger('route-details');
const NUDGE_DELAY_MS = 3 * 60 * 1000;
const NUDGE_COOLDOWN_MS = 12 * 60 * 60 * 1000;
const LATER_FETCH_LIMIT = 50;

const nudged = createStore<true>('route-detail-nudges', { ttl: NUDGE_COOLDOWN_MS });
const pending = new Map<string, NodeJS.Timeout>();

export async function observeReportMessage(message: Message, client: Client): Promise<void> {
  const { reportForumIds, trustedRoleIds } = loadConfig();
  const channel = message.channel;
  if (!message.guild || !channel.isThread() || !channel.parentId || !reportForumIds.includes(channel.parentId)) return;
  if (message.author.id === client.user?.id) return;

  const submission = routeSubmission({
    authorId: message.author.id,
    bot: message.author.bot,
    content: message.content,
    embeds: message.embeds.map((e) => ({ title: e.title, description: e.description, fields: e.fields })),
  });
  if (!submission || isUserDenylisted(submission.submitterId)) return;
  const submitter = await message.guild.members.fetch(submission.submitterId).catch(() => null);
  if (!submitter || isTrustedMember(submitter, trustedRoleIds)) return;

  const key = `${channel.id}:${submission.submitterId}`;
  if (await nudged.get(key).catch(() => undefined)) return;
  clearTimeout(pending.get(key));
  pending.set(
    key,
    setTimeout(() => {
      pending.delete(key);
      void nudgeIfStillEmpty(message, submission, key).catch((err) => log.error({ err, threadId: channel.id }, 'Route detail nudge failed'));
    }, NUDGE_DELAY_MS),
  );
}

async function nudgeIfStillEmpty(trigger: Message, submission: RouteSubmission, key: string): Promise<void> {
  const { trustedRoleIds } = loadConfig();
  const channel = trigger.channel;
  if (!channel.isSendable() || (await nudged.get(key).catch(() => undefined))) return;
  const newer = await channel.messages.fetch({ after: trigger.id, limit: LATER_FETCH_LIMIT });
  const later: LaterMessage[] = [...newer.values()].map((m) => ({
    authorId: m.author.id,
    bot: m.author.bot,
    trusted: Boolean(m.member && isTrustedMember(m.member, trustedRoleIds)),
    content: m.content,
  }));
  if (!needsNudge(submission, later)) {
    log.info({ threadId: channel.id, submitterId: submission.submitterId }, 'Route came with details; no nudge');
    return;
  }

  const sent = await channel.send({
    content: nudgeText(submission.submitterId),
    allowedMentions: { parse: [], users: [submission.submitterId] },
    flags: MessageFlags.SuppressEmbeds,
  });
  await nudged.set(key, true).catch((err) => log.warn({ err }, 'Failed to remember route detail nudge'));
  log.info({ threadId: channel.id, submitterId: submission.submitterId }, 'Asked for route details');
  await appendEntry({
    kind: 'route-nudge',
    guildId: trigger.guildId ?? '',
    channelId: channel.id,
    messageId: sent.id,
    triggerMessageId: trigger.id,
    submitterId: submission.submitterId,
    details: submission.details,
  }).catch((err) => log.error({ err }, 'Failed to record route detail nudge'));
}

function isTrustedMember(member: GuildMember, trustedRoleIds: string[]): boolean {
  return member.roles.cache.some((r) => trustedRoleIds.includes(r.id));
}
