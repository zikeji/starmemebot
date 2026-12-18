import type { Message, TextBasedChannel } from 'discord.js';
import { isUserDenylisted } from './config.js';

const HISTORY_LIMIT = 20;

const TRUSTED_MARKER_TEXT = /\[\s*trusted\s+helper\s*\]/gi;

function unforgeable(text: string): string {
  return text.replace(TRUSTED_MARKER_TEXT, '(trusted helper)');
}

export function formatMessageLine(m: Message): string {
  const displayName = unforgeable(m.member?.displayName ?? m.author.username);
  let line = `${displayName} (@${unforgeable(m.author.username)}, id: ${m.author.id}, mention: <@${m.author.id}>): ${unforgeable(m.content)}`;
  if (m.attachments.size > 0) {
    const attachments = [...m.attachments.values()]
      .map((a) => `[attachment: ${a.name} (${a.contentType ?? 'unknown'}, ${a.size} bytes)]`)
      .join(' ');
    line += ` ${attachments}`;
  }
  return line;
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
