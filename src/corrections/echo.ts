const NAME_END = /^\s*[:;]/;
const TAGGED_NAME_END = /^(?:\s*\([^)]*\))?\s*[:;]/;
const SILENT_LINE = /^\s*(?:[^:\n]{1,40}:)?\s*_?stay_silent_?(?:\(\s*(?:\{\s*\})?\s*\))?[^\p{L}\p{N}]*$/iu;
const TAG = /@P\d+|<@!?\d+>/g;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function namePattern(name: string): string {
  return name.trim().split(/\s+/).map(escapeRegExp).join('\\s+');
}

export function dropEchoedName(text: string, displayName: string): string {
  const full = displayName.trim();
  const base = full.split('(')[0].trim();
  const tag = /\([^)]*[\p{L}\p{N}][^)]*\)/u.exec(full)?.[0];
  if (tag) {
    const echoed = new RegExp(`^${namePattern(tag)}(?:\\s*[:;,]\\s*|\\s+)`, 'iu').exec(text);
    const rest = echoed ? text.slice(echoed[0].length) : '';
    if (rest) return rest;
  }
  const candidates: Array<[string, RegExp]> = [[full, NAME_END]];
  if (base && base !== full) candidates.push([base, TAGGED_NAME_END]);
  for (const [name, ending] of candidates) {
    const match = new RegExp(`^${namePattern(name)}(?![\\p{L}\\p{N}])`, 'iu').exec(text);
    if (!match) continue;
    const end = ending.exec(text.slice(match[0].length));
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
