import { ChannelType, MessageFlags, type Client, type Guild, type Message, type ThreadChannel } from 'discord.js';
import { isUserDenylisted, loadConfig } from '../config.js';
import { decideRouteNudge, type NudgeDecision } from '../llm/route-nudge.js';
import { isDenylistedWithAncestors } from '../llm/tools.js';
import { createLogger } from '../logger.js';
import { appendEntry, type RouteNudgeOutcome } from '../self-learning/store.js';
import { createStore } from '../store.js';
import {
  isEmptyRoute,
  mergeSubmissions,
  nudgeText,
  precheck,
  routeSubmission,
  submitterText,
  type LaterMessage,
  type RouteSubmission,
} from './route-details.js';
import { buildTicketContext, type ContextMessage, type Speaker } from './ticket-context.js';

const log = createLogger('route-details');
const NUDGE_DELAY_MS = 3 * 60 * 1000;
const NUDGE_COOLDOWN_MS = 12 * 60 * 60 * 1000;
const THREAD_FETCH_LIMIT = 40;
const RECHECK_FETCH_LIMIT = 20;

const nudged = createStore<true>('route-detail-nudges', { ttl: NUDGE_COOLDOWN_MS });

interface PendingNudge {
  timer: NodeJS.Timeout;
  trigger: Message;
  triggerIds: string[];
  submission: RouteSubmission;
}

const pending = new Map<string, PendingNudge>();
const inFlight = new Set<string>();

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
  if (await isDenylistedWithAncestors(client, message.guild.id, channel.id)) return;
  const submitter = await message.guild.members.fetch(submission.submitterId).catch(() => null);
  if (!submitter || submitter.roles.cache.some((r) => trustedRoleIds.includes(r.id))) return;

  const key = `${channel.id}:${submission.submitterId}`;
  if (await nudged.get(key).catch(() => undefined)) return;
  if (inFlight.has(key)) return;
  const earlier = pending.get(key);
  if (earlier) clearTimeout(earlier.timer);
  const next: PendingNudge = {
    trigger: earlier?.trigger ?? message,
    triggerIds: [...(earlier?.triggerIds ?? []), message.id],
    submission: earlier ? mergeSubmissions(earlier.submission, submission) : submission,
    timer: setTimeout(() => {
      pending.delete(key);
      inFlight.add(key);
      void runNudge(key, next, client)
        .catch((err) => log.error({ err, threadId: channel.id }, 'Route detail nudge failed'))
        .finally(() => inFlight.delete(key));
    }, NUDGE_DELAY_MS),
  };
  pending.set(key, next);
}

async function runNudge(key: string, first: PendingNudge, client: Client): Promise<void> {
  const guild = first.trigger.guild;
  const channel = (await first.trigger.channel.fetch().catch(() => null)) as ThreadChannel | null;
  if (!guild || !channel || !canPost(channel) || (await nudged.get(key).catch(() => undefined))) return;

  const fetched: Message[] = [...(await channel.messages.fetch({ limit: THREAD_FETCH_LIMIT })).values()].sort((a, b) => a.createdTimestamp - b.createdTimestamp);
  const live = await liveTriggers(channel, fetched, first);
  if (!live) return;
  const { trigger, submission } = live;
  const record = (outcome: RouteNudgeOutcome, extra: { text?: string | null; reason?: string | null; messageId?: string | null; details?: string } = {}) =>
    appendEntry({
      kind: 'route-nudge',
      outcome,
      guildId: guild.id,
      channelId: channel.id,
      messageId: extra.messageId ?? null,
      triggerMessageId: trigger.id,
      submitterId: submission.submitterId,
      ticketTitle: channel.name,
      details: (extra.details ?? submission.details).slice(0, 1000),
      text: extra.text ?? null,
      reason: extra.reason ?? null,
    }).catch((err) => log.error({ err }, 'Failed to record route detail nudge'));

  const recent = fetched.filter((m) => !hidesDenylisted(m));
  if (!recent.some((m) => m.id === trigger.id)) recent.unshift(trigger);
  const trusted = await trustedAuthors(guild, recent);
  const later = toLater(recent.filter((m) => m.createdTimestamp > trigger.createdTimestamp && !first.triggerIds.includes(m.id)), trusted);

  const verdict = precheck(submission, later);
  if (verdict !== 'ask') {
    log.info({ threadId: channel.id, verdict }, 'No route detail nudge needed');
    await record(verdict, { details: submitterText(submission, later) });
    return;
  }

  const fetchedStarter = await channel.fetchStarterMessage().catch(() => null);
  const starter = fetchedStarter && !hidesDenylisted(fetchedStarter) ? fetchedStarter : null;
  const speakerOf = (m: Message): Speaker =>
    m.author.id === client.user?.id ? 'Rebecca'
      : m.author.bot ? 'StarBot'
        : m.author.id === submission.submitterId ? 'submitter'
          : trusted.has(m.author.id) ? 'trusted helper' : 'member';
  const toContext = (m: Message): ContextMessage => ({
    id: m.id,
    speaker: speakerOf(m),
    content: m.content,
    embeds: m.embeds.map((e) => ({ title: e.title, description: e.description, fields: e.fields })),
  });
  const context = buildTicketContext({
    title: channel.name,
    tags: appliedTagNames(channel),
    starter: starter ? toContext(starter) : null,
    thread: recent.filter((m) => m.id !== fetchedStarter?.id).map(toContext),
    triggerIds: first.triggerIds,
    submitterId: submission.submitterId,
  });

  let decision: NudgeDecision | { kind: 'error'; reason: string };
  try {
    decision = await decideRouteNudge(context);
  } catch (err) {
    log.error({ err, threadId: channel.id }, 'Route nudge LLM call failed');
    decision = { kind: 'error', reason: err instanceof Error ? err.message : String(err) };
  }

  let outcome: RouteNudgeOutcome;
  let text: string;
  let reason: string | null = null;
  if (decision.kind === 'ask') {
    outcome = 'posted';
    text = `<@${submission.submitterId}> ${decision.text}`;
  } else if (decision.kind === 'silent') {
    await record('silent', { reason: decision.reason });
    return;
  } else if (isEmptyRoute(submission, later)) {
    outcome = 'fallback';
    text = nudgeText(submission.submitterId);
    reason = `model ${decision.kind}: ${decision.reason}${'text' in decision ? `; draft: ${decision.text}` : ''}`;
  } else {
    await record(decision.kind, { text: 'text' in decision ? decision.text : null, reason: decision.reason });
    return;
  }

  const lastSeenId = fetched.at(-1)?.id ?? trigger.id;
  const newer = [...(await channel.messages.fetch({ after: lastSeenId, limit: RECHECK_FETCH_LIMIT }).catch(() => new Map<string, Message>())).values()];
  const newerTrusted = await trustedAuthors(guild, newer);
  if (newer.some((m) => !m.author.bot && newerTrusted.has(m.author.id))) {
    await record('trusted-cancelled', { text, reason: 'a trusted member posted while the nudge was being written' });
    return;
  }
  if (newer.some((m) => m.author.id === submission.submitterId || submissionOf(m)?.submitterId === submission.submitterId)) {
    await record('superseded', { text, reason: 'the submitter posted while the nudge was being written' });
    return;
  }
  const current = (await channel.fetch().catch(() => null)) as ThreadChannel | null;
  if (!current || !canPost(current)) {
    await record('error', { text, reason: 'the ticket was closed or Rebecca cannot post in it' });
    return;
  }

  let sent: Message;
  try {
    sent = await current.send({
      content: text.slice(0, 2000),
      allowedMentions: { parse: [], users: [submission.submitterId] },
      flags: MessageFlags.SuppressEmbeds,
    });
  } catch (err) {
    log.error({ err, threadId: channel.id }, 'Failed to post route detail nudge');
    await record('error', { text, reason: `send failed: ${err instanceof Error ? err.message : String(err)}` });
    return;
  }
  await nudged.set(key, true).catch((err) => log.warn({ err }, 'Failed to remember route detail nudge'));
  log.info({ threadId: channel.id, submitterId: submission.submitterId, outcome }, 'Asked for route details');
  await record(outcome, { text: sent.content, reason: reason ?? ('reason' in decision ? decision.reason : null), messageId: sent.id });
}

function canPost(channel: ThreadChannel): boolean {
  return !channel.archived && !channel.locked && channel.sendable;
}

function submissionOf(m: Message): RouteSubmission | null {
  return routeSubmission({
    authorId: m.author.id,
    bot: m.author.bot,
    content: m.content,
    embeds: m.embeds.map((e) => ({ title: e.title, description: e.description, fields: e.fields })),
  });
}

async function liveTriggers(
  channel: ThreadChannel,
  fetched: Message[],
  first: PendingNudge,
): Promise<{ trigger: Message; submission: RouteSubmission } | null> {
  const messages: Message[] = [];
  for (const id of first.triggerIds) {
    const message = fetched.find((m) => m.id === id) ?? (await channel.messages.fetch(id).catch(() => null));
    if (message) messages.push(message);
  }
  const submissions = messages
    .map((m) => ({ message: m, submission: submissionOf(m) }))
    .filter((s): s is { message: Message; submission: RouteSubmission } => s.submission?.submitterId === first.submission.submitterId);
  if (submissions.length === 0) return null;
  return {
    trigger: submissions[0].message,
    submission: submissions.slice(1).reduce((merged, s) => mergeSubmissions(merged, s.submission), submissions[0].submission),
  };
}

function hidesDenylisted(m: Message): boolean {
  if (isUserDenylisted(m.author.id)) return true;
  if (!m.author.bot) return false;
  const text = [m.content, ...m.embeds.flatMap((e) => [e.description ?? '', ...e.fields.map((f) => f.value)])].join(' ');
  return [...text.matchAll(/<@!?(\d+)>/g)].some(([, id]) => isUserDenylisted(id));
}

function toLater(messages: Message[], trusted: Set<string>): LaterMessage[] {
  return messages.map((m) => ({ authorId: m.author.id, bot: m.author.bot, trusted: trusted.has(m.author.id), content: m.content }));
}

async function trustedAuthors(guild: Guild, messages: Message[]): Promise<Set<string>> {
  const { trustedRoleIds } = loadConfig();
  const trusted = new Set<string>();
  if (trustedRoleIds.length === 0) return trusted;
  const ids = [...new Set(messages.filter((m) => !m.author.bot).map((m) => m.author.id))];
  for (const id of ids) {
    const member = guild.members.cache.get(id) ?? (await guild.members.fetch(id).catch(() => null));
    if (member?.roles.cache.some((r) => trustedRoleIds.includes(r.id))) trusted.add(id);
  }
  return trusted;
}

function appliedTagNames(channel: ThreadChannel): string[] {
  const parent = channel.parent;
  if (!parent || parent.type !== ChannelType.GuildForum) return [];
  return channel.appliedTags.map((id) => parent.availableTags.find((t) => t.id === id)?.name).filter((n): n is string => Boolean(n));
}
