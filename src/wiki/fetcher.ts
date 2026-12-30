import fs from 'fs';
import path from 'path';
import { createLogger } from '../logger.js';
import type { WikiPage } from './types.js';

const log = createLogger('wiki:fetcher');

const DOCS_SUBDIR = 'docs';
const GITHUB_API = 'https://api.github.com';

function extractTitle(content: string, filename: string): string {
  const match = content.match(/^#\s+(.+)/m);
  if (match) return match[1].trim();
  return filename.replace(/\.md$/, '').replace(/[-_]/g, ' ');
}

function pageUrl(relativePath: string, edition = ''): string {
  const withoutExt = relativePath.replace(/\.md$/, '');
  const cleaned = withoutExt.replace(/\/?index$/, '');
  const suffix = cleaned ? `${cleaned}/` : '';
  return `https://wiki.firestar.link/${edition}${suffix}`;
}

async function getTreeSha(repo: string, branch: string): Promise<string> {
  const res = await fetch(`${GITHUB_API}/repos/${repo}/git/refs/heads/${branch}`, {
    headers: { 'User-Agent': 'starmemebot', Accept: 'application/vnd.github.v3+json' },
  });
  if (!res.ok) throw new Error(`GitHub refs API: ${res.status} ${res.statusText}`);
  const data = (await res.json()) as { object: { sha: string } };
  return data.object.sha;
}

async function getTree(repo: string, treeSha: string) {
  const res = await fetch(`${GITHUB_API}/repos/${repo}/git/trees/${treeSha}?recursive=1`, {
    headers: { 'User-Agent': 'starmemebot', Accept: 'application/vnd.github.v3+json' },
  });
  if (!res.ok) throw new Error(`GitHub trees API: ${res.status} ${res.statusText}`);
  const data = (await res.json()) as {
    tree: Array<{ path: string; sha: string; type: string }>;
    truncated: boolean;
  };
  if (data.truncated) throw new Error('GitHub tree response truncated');
  return data.tree;
}

function docsMarkdown(items: Array<{ path: string; sha: string; type: string }>) {
  return items.filter((f) => f.type === 'blob' && f.path.startsWith(DOCS_SUBDIR + '/') && f.path.endsWith('.md'));
}

async function getBlob(repo: string, fileSha: string): Promise<string> {
  const res = await fetch(`${GITHUB_API}/repos/${repo}/git/blobs/${fileSha}`, {
    headers: { 'User-Agent': 'starmemebot', Accept: 'application/vnd.github.v3+json' },
  });
  if (!res.ok) throw new Error(`GitHub blobs API: ${res.status} ${res.statusText}`);
  const data = (await res.json()) as { content: string; encoding: string };
  if (data.encoding !== 'base64') throw new Error(`Unexpected blob encoding: ${data.encoding}`);
  return Buffer.from(data.content, 'base64').toString('utf-8');
}

async function fetchTestingOnlyPages(repo: string, testingSha: string, mainPaths: Set<string>): Promise<WikiPage[]> {
  const testingOnly = docsMarkdown(await getTree(repo, testingSha)).filter((f) => !mainPaths.has(f.path));
  const pages: WikiPage[] = [];
  for (const file of testingOnly) {
    const content = await getBlob(repo, file.sha);
    const relPath = file.path.slice(DOCS_SUBDIR.length + 1);
    pages.push({
      title: `${extractTitle(content, path.basename(relPath))} (testing branch only)`,
      content,
      path: relPath,
      url: pageUrl(relPath, 'testing/'),
    });
  }
  return pages;
}

export async function fetchWikiPages(
  repo: string,
  cacheDir: string,
  branch: string = 'main',
  testingBranch: string = 'testing',
): Promise<WikiPage[]> {
  fs.mkdirSync(cacheDir, { recursive: true });

  const treeShaPath = path.join(cacheDir, 'wiki-tree-sha.json');
  const pagesPath = path.join(cacheDir, 'wiki-pages.json');

  const mainSha = await getTreeSha(repo, branch);
  const testingSha = await getTreeSha(repo, testingBranch).catch((err) => {
    log.warn({ err }, 'Testing wiki unavailable; indexing the main wiki only');
    return null;
  });
  const currentSha = testingSha ? `${mainSha}+${testingSha}` : mainSha;

  let cachedSha: string | undefined;
  try {
    cachedSha = (JSON.parse(fs.readFileSync(treeShaPath, 'utf-8')) as { sha: string }).sha;
  } catch {}

  const cacheHasTestingPages = !testingSha && cachedSha?.startsWith(`${mainSha}+`);
  if (cachedSha === currentSha || cacheHasTestingPages) {
    try {
      const cached = JSON.parse(fs.readFileSync(pagesPath, 'utf-8')) as WikiPage[];
      if (cached.length > 0) {
        log.info(`Wiki loaded from cache (${cached.length} pages)`);
        return cached;
      }
    } catch {}
  }

  const mdFiles = docsMarkdown(await getTree(repo, mainSha));
  const mainPaths = new Set(mdFiles.map((f) => f.path));

  const pages: WikiPage[] = [];
  for (const file of mdFiles) {
    const content = await getBlob(repo, file.sha);
    const relPath = file.path.slice(DOCS_SUBDIR.length + 1);
    pages.push({
      title: extractTitle(content, path.basename(relPath)),
      content,
      path: relPath,
      url: pageUrl(relPath),
    });
  }

  let indexedSha = mainSha;
  if (testingSha) {
    try {
      pages.push(...(await fetchTestingOnlyPages(repo, testingSha, mainPaths)));
      indexedSha = currentSha;
    } catch (err) {
      log.warn({ err }, 'Testing wiki fetch failed; indexing the main wiki only');
    }
  }

  fs.writeFileSync(pagesPath, JSON.stringify(pages), 'utf-8');
  fs.writeFileSync(treeShaPath, JSON.stringify({ sha: indexedSha }), 'utf-8');
  log.info(`Wiki fetched from GitHub (${pages.length} pages)`);

  return pages;
}
