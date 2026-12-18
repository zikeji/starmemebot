import type { Message, TextBasedChannel } from 'discord.js';
import { isUserDenylisted } from './config.js';

const HISTORY_LIMIT = 20;

const INVISIBLE = /[\u00AD\u180E\u200B-\u200F\u2060-\u2064\uFEFF]/g;
const TRUSTED_MARKER_TEXT = /[[(]\s*trusted\s+helper\s*[\])]/gi;

export function unforgeable(text: string): string {
  return text.replace(INVISIBLE, '').replace(TRUSTED_MARKER_TEXT, '(unverified)');
}

export function formatMessageLine(m: Message): string {
  const displayName = m.member?.displayName ?? m.author.username;
  let line = `${displayName} (@${m.author.username}, id: ${m.author.id}, mention: <@${m.author.id}>): ${m.content}`;
  if (m.attachments.size > 0) {
    const attachments = [...m.attachments.values()]
      .map((a) => `[attachment: ${a.name} (${a.contentType ?? 'unknown'}, ${a.size} bytes)]`)
      .join(' ');
    line += ` ${attachments}`;
  }
  return unforgeable(line);
}

export async function getHistoryContext(
  channel: TextBasedChannel,
  tokenLimit = 1000,
  isTrusted: (m: Message) => boolean | Promise<boolean> = () => false,
): Promise<string> {
  const messages = await channel.messages.fetch({ limit: HISTORY_LIMIT });
  const kept = [...messages.values()].reverse().filter((m) => m.content.trim().length > 0 && !isUserDenylisted(m.author.id));
  const lines = await Promise.all(kept.map(async (m) => `${(await isTrusted(m)) ? '[trusted helper] ' : ''}${formatMessageLine(m)}`));

  const maxChars = tokenLimit * 4;
  let context = lines.join('\n');
  while (context.length > maxChars && lines.length > 1) {
    lines.shift();
    context = lines.join('\n');
  }
  return context;
}
