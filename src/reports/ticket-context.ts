const MAX_FIELD_CHARS = 400;
const MAX_LINE_CHARS = 600;
const MAX_STARTER_CHARS = 2000;
const MAX_THREAD_CHARS = 6000;

export type Speaker = 'submitter' | 'trusted helper' | 'member' | 'StarBot' | 'Rebecca' | 'bot';

export interface ContextMessage {
  id: string;
  speaker: Speaker;
  content: string;
  embeds: Array<{ title: string | null; description: string | null; fields: Array<{ name: string; value: string }> }>;
}

export interface TicketContext {
  title: string;
  tags: string[];
  starter: ContextMessage | null;
  thread: ContextMessage[];
  triggerIds: string[];
  submitterId: string;
}

function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max)}...` : flat;
}

function hideMentions(text: string, submitterId: string): string {
  return text
    .replace(new RegExp(`<@!?${submitterId}>`, 'g'), '@submitter')
    .replace(/<@[!&]?\d+>/g, '@someone')
    .replace(/@(everyone|here)\b/g, '$1')
    .replace(/<\/?\s*ticket\b[^>]*>/gi, '');
}

function isLinkField(field: { name: string; value: string }): boolean {
  return /^[\s​]*$/.test(field.name) || /^\[[^\]]+→\]\(/.test(field.value);
}

function embedText(embed: ContextMessage['embeds'][number]): string {
  return [
    embed.title ? `title: ${clip(embed.title, MAX_FIELD_CHARS)}` : '',
    embed.description ? clip(embed.description, MAX_FIELD_CHARS) : '',
    ...embed.fields.filter((f) => f.value.trim() && !isLinkField(f)).map((f) => `${f.name}: ${clip(f.value, MAX_FIELD_CHARS)}`),
  ]
    .filter(Boolean)
    .join(' | ');
}

export function formatTicketLine(m: ContextMessage, submitterId: string, isTrigger = false, maxChars = MAX_LINE_CHARS): string {
  const body = [m.content, ...m.embeds.map(embedText)].map((part) => part.trim()).filter(Boolean).join(' || ');
  const marker = isTrigger ? ' (the route post)' : '';
  return `[${m.speaker}]${marker}: ${clip(hideMentions(body, submitterId), maxChars) || '(no text)'}`;
}

export function buildTicketContext(ticket: TicketContext): string {
  const triggers = new Set(ticket.triggerIds);
  const lines = ticket.thread.map((m) => formatTicketLine(m, ticket.submitterId, triggers.has(m.id)));
  while (lines.join('\n').length > MAX_THREAD_CHARS && lines.length > 1) lines.shift();
  return [
    `Ticket title: ${clip(hideMentions(ticket.title, ticket.submitterId), 200)}`,
    `Tags: ${ticket.tags.length ? hideMentions(ticket.tags.join(', '), ticket.submitterId) : '(none)'}`,
    `Opening post: ${ticket.starter ? formatTicketLine(ticket.starter, ticket.submitterId, false, MAX_STARTER_CHARS) : '(unavailable)'}`,
    'Thread, oldest first:',
    ...lines,
  ].join('\n');
}
