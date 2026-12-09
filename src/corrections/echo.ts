const NAME_END = /^(?:\s*\([^)]*\))?(?:\s*[:;,]|\s*[.!-](?=\s|$)|\s*$)/;
const ONE_WORD_NAME_END = /^(?:\s*\([^)]*\))?\s*[:;]/;
const SILENT_LINE = /^\s*(?:[^\s:]+:)?\s*stay_silent(?:\(\s*\))?\W*$/i;
const TAG = /@P\d+|<@!?\d+>/g;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function namePattern(name: string): string {
  return name.trim().split(/\s+/).map(escapeRegExp).join('\\s+');
}

export function dropEchoedName(text: string, displayName: string): string {
  const base = displayName.split('(')[0].trim();
  const names = [...new Set([displayName.trim(), base])].filter(Boolean);
  for (const name of names) {
    const match = new RegExp(`^${namePattern(name)}(?![\\p{L}\\p{N}])`, 'iu').exec(text);
    if (!match) continue;
    const oneWord = !/\s/.test(name);
    const end = (oneWord ? ONE_WORD_NAME_END : NAME_END).exec(text.slice(match[0].length));
    if (!end) continue;
    const rest = text.slice(match[0].length + end[0].length).trimStart();
    return rest || text;
  }
  return text;
}

export function dropSilentLines(text: string): string {
  return text
    .split('\n')
    .filter((line) => !SILENT_LINE.test(line.replace(TAG, '').replace(/[*~`]/g, '')))
    .join('\n')
    .trim();
}
