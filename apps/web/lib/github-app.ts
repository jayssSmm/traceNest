import { readFile } from "node:fs/promises";
import path from "node:path";
import { createPrivateKey } from "node:crypto";
import { SignJWT } from "jose";

const GITHUB_API = "https://api.github.com";

export interface GitHubInstallation {
  id: number;
  account: {
    login: string;
    type: string;
  } | null;
}

export interface GitHubRepository {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  default_branch: string;
  html_url: string;
  clone_url: string;
  updated_at: string;
}

export class InvalidGitHubRepositoryUrlError extends Error {}

export class PublicGitHubRepositoryNotFoundError extends Error {}

export class PublicGitHubLookupError extends Error {}

function requiredEnvironment(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is not configured`);
  }
  return value;
}

async function privateKey(): Promise<string> {
  const inlineKey = process.env.GITHUB_APP_PRIVATE_KEY?.trim();
  if (inlineKey) {
    return inlineKey.replace(/\\n/g, "\n");
  }

  const configuredPath =
    process.env.GITHUB_APP_PRIVATE_KEY_PATH?.trim() ||
    process.env.GITHUB_APP_PRIVATE_KEY_FILE?.trim();
  if (!configuredPath) {
    throw new Error("GITHUB_APP_PRIVATE_KEY or GITHUB_APP_PRIVATE_KEY_PATH is not configured");
  }

  const absolutePath = path.resolve(process.cwd(), configuredPath);
  return readFile(absolutePath, "utf8");
}

export async function createGitHubAppJwt(): Promise<string> {
  const appId = requiredEnvironment("GITHUB_APP_ID");
  const key = createPrivateKey(await privateKey());
  const now = Math.floor(Date.now() / 1000);

  return new SignJWT({})
    .setProtectedHeader({ alg: "RS256" })
    .setIssuedAt(now - 60)
    .setExpirationTime(now + 9 * 60)
    .setIssuer(appId)
    .sign(key);
}

async function githubRequest<T>(pathName: string, jwt: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${GITHUB_API}${pathName}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${jwt}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...init?.headers,
    },
  });

  if (!response.ok) {
    throw new Error(`GitHub API returned ${response.status}`);
  }

  return (await response.json()) as T;
}

async function publicGitHubRequest<T>(pathName: string): Promise<T> {
  const response = await fetch(`${GITHUB_API}${pathName}`, {
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });

  if (response.status === 404) {
    throw new PublicGitHubRepositoryNotFoundError("Public GitHub repository not found");
  }
  if (!response.ok) {
    throw new PublicGitHubLookupError("Unable to verify public GitHub repository");
  }

  return (await response.json()) as T;
}

export function parsePublicGitHubRepositoryUrl(value: string): { owner: string; repo: string } {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new InvalidGitHubRepositoryUrlError("Enter a valid public GitHub repository URL");
  }

  const match =
    url.protocol === "https:" &&
    url.hostname === "github.com" &&
    !url.username &&
    !url.password &&
    !url.port &&
    !url.search &&
    !url.hash
      ? /^\/([A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/.exec(
          url.pathname,
        )
      : null;

  if (!match) {
    throw new InvalidGitHubRepositoryUrlError(
      "Enter a public GitHub repository URL such as https://github.com/owner/repository",
    );
  }

  return { owner: match[1], repo: match[2] };
}

export async function getPublicGitHubRepository(
  owner: string,
  repo: string,
): Promise<GitHubRepository & { head_sha: string }> {
  const repository = await publicGitHubRequest<GitHubRepository>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
  );
  if (repository.private) {
    throw new PublicGitHubRepositoryNotFoundError("Public GitHub repository not found");
  }

  let branch: { sha: string };
  try {
    branch = await publicGitHubRequest<{ sha: string }>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(repository.default_branch)}`,
    );
  } catch (error) {
    if (error instanceof PublicGitHubRepositoryNotFoundError) {
      throw new PublicGitHubLookupError("Unable to read the repository's default branch");
    }
    throw error;
  }

  return { ...repository, head_sha: branch.sha };
}

export async function listGitHubInstallations(): Promise<GitHubInstallation[]> {
  const jwt = await createGitHubAppJwt();
  const installations = await githubRequest<
    Array<{ id: number; account: { login: string; type: string } | null }>
  >("/app/installations?per_page=100", jwt);

  return installations;
}

export async function createInstallationAccessToken(installationId: number): Promise<string> {
  if (!Number.isSafeInteger(installationId) || installationId <= 0) {
    throw new Error("A valid installation ID is required");
  }

  const jwt = await createGitHubAppJwt();
  const result = await githubRequest<{ token: string }>(
    `/app/installations/${installationId}/access_tokens`,
    jwt,
    { method: "POST" },
  );
  return result.token;
}

export async function listInstallationRepositories(
  installationId: number,
): Promise<GitHubRepository[]> {
  const token = await createInstallationAccessToken(installationId);
  const result = await githubRequest<{ repositories: GitHubRepository[] }>(
    `/installation/repositories?per_page=100`,
    token,
  );
  return result.repositories;
}

export async function getRepository(
  installationId: number,
  owner: string,
  repo: string,
): Promise<GitHubRepository & { head_sha: string }> {
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/.test(owner)) {
    throw new Error("Invalid repository owner");
  }
  if (!/^[A-Za-z0-9._-]+$/.test(repo)) {
    throw new Error("Invalid repository name");
  }

  const token = await createInstallationAccessToken(installationId);
  const repository = await githubRequest<GitHubRepository & { head_sha?: string }>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
    token,
  );
  const branch = await githubRequest<{ sha: string }>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(repository.default_branch)}`,
    token,
  );

  return { ...repository, head_sha: branch.sha };
}
