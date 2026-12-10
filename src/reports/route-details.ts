const ROUTE_ID = /[a-f0-9]{16}(?:[/|]|%7C)[a-f0-9]{8}--[a-f0-9]{10}(?:\/\d+){0,2}/gi;
const TRACKER_FIELD_PREFIX = '[Mods Route Tracker →]';
const STARBOT_EMPTY_DETAILS = /^\s*no additional info\s*$/gim;
const LONE_MENTION = /^<@!?(\d+)>$/;
export const DESCRIBED_WORDS = 25;
const EMPTY_WORDS = 2;

export interface RouteSubmission {
  submitterId: string;
  details: string;
}

interface EmbedLike {
  title: string | null;
  description: string | null;
  fields: Array<{ value: string }>;
}

export interface MessageLike {
  authorId: string;
  bot: boolean;
  content: string;
  embeds: EmbedLike[];
}

export interface LaterMessage {
  authorId: string;
  bot: boolean;
  trusted: boolean;
  content: string;
}

export type Precheck = 'trusted-cancelled' | 'described' | 'ask';

export function detailWords(text: string): number {
  const stripped = text
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(ROUTE_ID, ' ')
    .replace(/\*\*\[Route \d+\]\*\*/g, ' ')
    .replace(/<[@#][!&]?\d+>/g, ' ')
    .replace(STARBOT_EMPTY_DETAILS, ' ');
  return (stripped.match(/[\p{L}\p{N}']+/gu) ?? []).length;
}

export function routeSubmission(message: MessageLike): RouteSubmission | null {
  if (message.bot) return starbotAdditionalReport(message);
  const hasRoute = new RegExp(ROUTE_ID.source, 'i').test(message.content);
  return hasRoute ? { submitterId: message.authorId, details: message.content } : null;
}

function starbotAdditionalReport(message: MessageLike): RouteSubmission | null {
  const submitterId = message.content.trim().match(LONE_MENTION)?.[1];
  const [embed] = message.embeds;
  if (!submitterId || message.embeds.length !== 1 || embed.title) return null;
  const isAdditionalReport = embed.fields.length === 1 && embed.fields[0].value.startsWith(TRACKER_FIELD_PREFIX);
  return isAdditionalReport ? { submitterId, details: embed.description ?? '' } : null;
}

export function submitterText(submission: RouteSubmission, later: LaterMessage[]): string {
  const followUps = later.filter((m) => m.authorId === submission.submitterId && !m.bot).map((m) => m.content);
  return [submission.details, ...followUps].join('\n');
}

export function submitterWords(submission: RouteSubmission, later: LaterMessage[]): number {
  return detailWords(submitterText(submission, later));
}

export function precheck(submission: RouteSubmission, later: LaterMessage[]): Precheck {
  if (later.some((m) => m.trusted && !m.bot)) return 'trusted-cancelled';
  return submitterWords(submission, later) >= DESCRIBED_WORDS ? 'described' : 'ask';
}

export function isEmptyRoute(submission: RouteSubmission, later: LaterMessage[]): boolean {
  return submitterWords(submission, later) <= EMPTY_WORDS;
}

export function mergeSubmissions(first: RouteSubmission, next: RouteSubmission): RouteSubmission {
  return { submitterId: first.submitterId, details: [first.details, next.details].filter((d) => d.trim()).join('\n') };
}

export function nudgeText(submitterId: string): string {
  return (
    `<@${submitterId}> thanks for the route! Please reply with what happened on this drive: about when it happened ` +
    '(minutes into the drive), what the car did, and what you expected. If this was a retest, say whether the problem came back. ' +
    "The logs don't show what you noticed."
  );
}
