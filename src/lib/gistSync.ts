import { Expense, SyncSettings } from '../types';
import { mergeExpenseLists } from './db';

const GIST_FILENAME = 'spendlog-expenses.json';
const GIST_DESCRIPTION = 'SpendLog Personal Expense Tracker Backup (Private)';

interface GistFilePayload {
  version: number;
  updatedAt: string;
  expenses: Expense[];
}

interface GitHubGistResponse {
  id: string;
  files: Record<
    string,
    {
      filename?: string;
      content?: string;
      truncated?: boolean;
      raw_url?: string;
    }
  >;
}

export interface SyncResult {
  mergedExpenses: Expense[];
  gistId: string;
  syncedAt: number;
  remoteCount: number;
}

function authHeaders(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };
}

async function parseErrorMessage(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { message?: string };
    return data.message || `GitHub API error (${res.status})`;
  } catch {
    return `GitHub API error (${res.status})`;
  }
}

async function findExistingGist(token: string): Promise<GitHubGistResponse | null> {
  const res = await fetch('https://api.github.com/gists?per_page=50', {
    headers: authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  const gists = (await res.json()) as GitHubGistResponse[];
  return gists.find((g) => Boolean(g.files && g.files[GIST_FILENAME])) ?? null;
}

async function readGistExpenses(
  gist: GitHubGistResponse,
  token: string
): Promise<Expense[]> {
  const file = gist.files?.[GIST_FILENAME];
  if (!file) return [];

  let rawContent = file.content ?? '';
  if (file.truncated && file.raw_url) {
    const rawRes = await fetch(file.raw_url, {
      headers: { Authorization: `Bearer ${token.trim()}` },
    });
    if (rawRes.ok) {
      rawContent = await rawRes.text();
    }
  }

  if (!rawContent.trim()) return [];
  const parsed = JSON.parse(rawContent) as Partial<GistFilePayload> | Expense[];
  if (Array.isArray(parsed)) return parsed;
  return Array.isArray(parsed.expenses) ? parsed.expenses : [];
}

function serializePayload(expenses: Expense[]): string {
  const payload: GistFilePayload = {
    version: 1,
    updatedAt: new Date().toISOString(),
    expenses,
  };
  return JSON.stringify(payload, null, 2);
}

export async function syncWithGitHubGist(
  settings: SyncSettings,
  localExpenses: Expense[]
): Promise<SyncResult> {
  const token = settings.githubToken.trim();
  if (!token) {
    throw new Error('GitHub token is required.');
  }

  let gistId = settings.gistId.trim();
  let remoteExpenses: Expense[] = [];

  if (gistId) {
    const res = await fetch(`https://api.github.com/gists/${gistId}`, {
      headers: authHeaders(token),
    });
    if (res.status === 404) {
      gistId = '';
    } else if (!res.ok) {
      throw new Error(await parseErrorMessage(res));
    } else {
      const gist = (await res.json()) as GitHubGistResponse;
      remoteExpenses = await readGistExpenses(gist, token);
    }
  }

  if (!gistId) {
    const existing = await findExistingGist(token);
    if (existing) {
      gistId = existing.id;
      const detailRes = await fetch(`https://api.github.com/gists/${gistId}`, {
        headers: authHeaders(token),
      });
      if (!detailRes.ok) {
        throw new Error(await parseErrorMessage(detailRes));
      }
      const detailGist = (await detailRes.json()) as GitHubGistResponse;
      remoteExpenses = await readGistExpenses(detailGist, token);
    }
  }

  const merged = mergeExpenseLists(localExpenses, remoteExpenses);
  const remoteSorted = mergeExpenseLists([], remoteExpenses);
  const needsRemoteWrite =
    !gistId || JSON.stringify(merged) !== JSON.stringify(remoteSorted);
  const content = serializePayload(merged);

  if (!gistId) {
    const createRes = await fetch('https://api.github.com/gists', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        description: GIST_DESCRIPTION,
        public: false,
        files: {
          [GIST_FILENAME]: { content },
        },
      }),
    });
    if (!createRes.ok) {
      throw new Error(await parseErrorMessage(createRes));
    }
    const created = (await createRes.json()) as GitHubGistResponse;
    gistId = created.id;
  } else if (needsRemoteWrite) {
    const updateRes = await fetch(`https://api.github.com/gists/${gistId}`, {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify({
        description: GIST_DESCRIPTION,
        files: {
          [GIST_FILENAME]: { content },
        },
      }),
    });
    if (!updateRes.ok) {
      throw new Error(await parseErrorMessage(updateRes));
    }
  }

  return {
    mergedExpenses: merged,
    gistId,
    syncedAt: Date.now(),
    remoteCount: remoteExpenses.filter((e) => !e.deleted).length,
  };
}
