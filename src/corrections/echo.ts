const AFTER_NAME = /^[\s:;,.!-]/;
const DELIMITER_AFTER = /^\s*[:;,.!-]/;
const TAG_THEN_DELIMITER = /^\s*\([^)]*\)(?=\s*[:;,.!-])/;
const SILENT_LINE = /^\s*(?:@P\d+|<@!?\d+>)?\s*[:,;-]?\s*`?stay_silent(?:\(\s*\))?`?\W*$/i;

function nameTokens(displayName: string): string[] {
  return displayName.replace(/\(/g, ' (').split(/\s+/).filter(Boolean);
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function dropEchoedName(text: string, displayName: string): string {
  const tokens = nameTokens(displayName);
  for (let length = tokens.length; length > 0; length--) {
    for (let start = 0; start + length <= tokens.length; start++) {
      const run = tokens.slice(start, start + length).map(escapeRegExp).join('\\s*');
      const match = new RegExp(`^${run}`, 'i').exec(text);
      if (!match) continue;
      const tag = TAG_THEN_DELIMITER.exec(text.slice(match[0].length))?.[0] ?? '';
      const after = text.slice(match[0].length + tag.length);
      if (after && !AFTER_NAME.test(after)) continue;
      if (length === 1 && !tag && !DELIMITER_AFTER.test(after)) continue;
      return after.replace(/^\s*[:;,.!-]*\s*/, '');
    }
  }
  return text;
}

export function dropSilentLines(text: string): string {
  return text
    .split('\n')
    .filter((line) => !SILENT_LINE.test(line))
    .join('\n')
    .trim();
}
