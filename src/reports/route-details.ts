const ROUTE_ID = /[a-f0-9]{16}(?:[/|]|%7C)[a-f0-9]{8}--[a-f0-9]{10}(?:\/\d+){0,2}/gi;
const TRACKER_FIELD_PREFIX = '[Mods Route Tracker →]';
const STARBOT_EMPTY_DETAILS = /^no additional info$/i;
const LONE_MENTION = /^<@!?(\d+)>$/;
const MIN_DETAIL_WORDS = 6;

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

export function detailWords(text: string): number {
  const stripped = text
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(ROUTE_ID, ' ')
    .replace(/\*\*\[Route \d+\]\*\*/g, ' ')
    .replace(/<[@#][!&]?\d+>/g, ' ')
    .trim();
  if (STARBOT_EMPTY_DETAILS.test(stripped)) return 0;
  return (stripped.match(/[\p{L}\p{N}']+/gu) ?? []).length;
}

export function describesDrive(text: string): boolean {
  return detailWords(text) >= MIN_DETAIL_WORDS;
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

export function needsNudge(submission: RouteSubmission, later: LaterMessage[]): boolean {
  if (describesDrive(submission.details)) return false;
  if (later.some((m) => m.trusted && !m.bot)) return false;
  const followUp = later.filter((m) => m.authorId === submission.submitterId && !m.bot).map((m) => m.content).join('\n');
  return !describesDrive(followUp);
}

export function nudgeText(submitterId: string): string {
  return (
    `<@${submitterId}> thanks for the route! Please reply with what happened on this drive: about when it happened ` +
    '(minutes into the drive), what the car did, and what you expected. If this was a retest, say whether the problem came back. ' +
    "The logs don't show what you noticed."
  );
}
