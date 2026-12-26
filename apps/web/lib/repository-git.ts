import { execFile } from "node:child_process";
import { mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const GIT_TIMEOUT_MS = 5 * 60 * 1000;

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await stat(filePath);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return false;
    }
    throw error;
  }
}

export function publicGitUrl(owner: string, repo: string): string {
  return `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}.git`;
}

// Passes auth through the environment, so the token never appears in argv
// (or in execFile error messages) and is never written to .git/config.
function gitEnv(token?: string): NodeJS.ProcessEnv {
  if (token !== undefined && !token) {
    throw new Error("An installation access token is required");
  }

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    GIT_TERMINAL_PROMPT: "0",
    GCM_INTERACTIVE: "never",
    GIT_CONFIG_COUNT: token ? "1" : "0",
  };

  if (token) {
    const basic = Buffer.from(`x-access-token:${token}`).toString("base64");
    env.GIT_CONFIG_KEY_0 = "http.https://github.com/.extraHeader";
    env.GIT_CONFIG_VALUE_0 = `Authorization: Basic ${basic}`;
  } else {
    delete env.GIT_CONFIG_KEY_0;
    delete env.GIT_CONFIG_VALUE_0;
  }

  return env;
}

async function git(args: string[], env?: NodeJS.ProcessEnv): Promise<string> {
  const { stdout } = await execFileAsync("git", args, {
    encoding: "utf8",
    timeout: GIT_TIMEOUT_MS,
    env,
  });
  return stdout.trim();
}

export async function getCheckedOutSha(clonePath: string): Promise<string | null> {
  if (!(await fileExists(path.join(clonePath, ".git")))) {
    return null;
  }
  try {
    return await git(["-C", clonePath, "rev-parse", "HEAD"]);
  } catch {
    return null;
  }
}

export async function cloneRepository(
  owner: string,
  repo: string,
  destination: string,
  token?: string,
): Promise<void> {
  await mkdir(path.dirname(destination), { recursive: true });
  await git(["clone", "--depth", "1", publicGitUrl(owner, repo), destination], gitEnv(token));
}

export async function updateRepository(
  owner: string,
  repo: string,
  clonePath: string,
  sha: string,
  token?: string,
): Promise<void> {
  await git(["-C", clonePath, "remote", "set-url", "origin", publicGitUrl(owner, repo)]);
  await git(["-C", clonePath, "fetch", "--depth", "1", "origin", sha], gitEnv(token));
  await git(["-C", clonePath, "checkout", "--force", "--detach", sha]);
}
