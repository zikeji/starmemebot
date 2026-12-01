export const STABLE_INSTALL = 'install.firestar.link';
export const TESTING_INSTALL = 'install.firestar.link/testing';

const OLD_OWNER = 'starpilothq';
const BRANCHES = ['stable', 'testing'];
const RENAMED_BRANCHES: Record<string, string> = { dom: 'testing' };
const MAX_OWNER_TYPO_DISTANCE = 3;
const MAX_BRANCH_TYPO_DISTANCE = 2;
const MAX_HOST_TYPO_DISTANCE = 2;
const OLD_STRING = /([a-z0-9_.-]{4,})\s*\/\s*([a-z0-9_.-]+)/gi;
const NEW_STRING = /(?:https?:\/\/)?([a-z0-9-]+)\.([a-z0-9-]+)\.([a-z]+)(\/[A-Za-z0-9_.-]*)?/gi;

function installFor(branch: string): string {
  return branch === 'testing' ? TESTING_INSTALL : STABLE_INSTALL;
}

function intendedBranch(typed: string): string | undefined {
  const lower = typed.toLowerCase();
  return RENAMED_BRANCHES[lower] ?? BRANCHES.find((b) => editDistance(lower, b) <= MAX_BRANCH_TYPO_DISTANCE);
}

function oldStringIssues(content: string): string[] {
  const issues: string[] = [];
  for (const [typed, owner, branch] of content.matchAll(OLD_STRING)) {
    const ownerLower = owner.toLowerCase();
    if (ownerLower !== OLD_OWNER && editDistance(ownerLower, OLD_OWNER) > MAX_OWNER_TYPO_DISTANCE) continue;
    const intended = intendedBranch(branch);
    if (!intended) continue;
    issues.push(`typed "${typed}": that is the old install string, it is now "${installFor(intended)}"`);
  }
  return issues;
}

function newStringIssues(content: string): string[] {
  const issues: string[] = [];
  for (const [typed, subdomain, domain, tld, path] of content.matchAll(NEW_STRING)) {
    const sub = subdomain.toLowerCase();
    const dom = domain.toLowerCase();
    if (editDistance(sub, 'install') > MAX_HOST_TYPO_DISTANCE || editDistance(dom, 'firestar') > MAX_HOST_TYPO_DISTANCE) continue;
    const problems: string[] = [];
    if (sub !== 'install' || dom !== 'firestar' || tld.toLowerCase() !== 'link') {
      problems.push(`the address is misspelled, it should be "${STABLE_INSTALL}"`);
    }
    const branch = (path ?? '').replace(/^\//, '').replace(/\/$/, '');
    if (branch) {
      const lower = branch.toLowerCase();
      const intended = intendedBranch(branch);
      if (RENAMED_BRANCHES[lower]) {
        problems.push(`"/${branch}" is an old branch name, use "${installFor(RENAMED_BRANCHES[lower])}"`);
      } else if (BRANCHES.includes(lower) && branch !== lower) {
        problems.push(`"/${branch}" must be all lowercase: "${installFor(lower)}"`);
      } else if (!BRANCHES.includes(lower) && intended) {
        problems.push(`"/${branch}" is misspelled, it should be "${installFor(intended)}"`);
      }
    }
    if (problems.length > 0) issues.push(`typed "${typed}": ${problems.join('; ')}`);
  }
  return issues;
}

export function installStringIssues(content: string): string[] {
  return [...oldStringIssues(content), ...newStringIssues(content)];
}

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}
