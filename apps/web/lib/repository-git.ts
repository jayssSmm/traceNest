import { execFile } from "node:child_process";
import { mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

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

function authArgs(token: string): string[] {
  return ["-c", `http.extraHeader=Authorization: Bearer ${token}`];
}

export async function getCheckedOutSha(clonePath: string): Promise<string | null> {
  if (!(await fileExists(path.join(clonePath, ".git")))) {
    return null;
  }
  try {
    const { stdout } = await execFileAsync("git", ["-C", clonePath, "rev-parse", "HEAD"], {
      encoding: "utf8",
    });
    return stdout.trim();
  } catch {
    return null;
  }
}

export async function cloneRepository(
  owner: string,
  repo: string,
  destination: string,
  token: string,
): Promise<void> {
  await mkdir(path.dirname(destination), { recursive: true });
  const privateUrl = publicGitUrl(owner, repo);

  await execFileAsync(
    "git",
    [...authArgs(token), "clone", "--depth", "1", privateUrl, destination],
    { encoding: "utf8", timeout: 5 * 60 * 1000 },
  );

  await execFileAsync("git", ["-C", destination, "remote", "set-url", "origin", privateUrl], {
    encoding: "utf8",
  });
}

export async function updateRepository(
  owner: string,
  repo: string,
  clonePath: string,
  sha: string,
  token: string,
): Promise<void> {
  const privateUrl = publicGitUrl(owner, repo);

  await execFileAsync(
    "git",
    [
      ...authArgs(token),
      "-C",
      clonePath,
      "fetch",
      "--depth",
      "1",
      "origin",
      sha,
    ],
    { encoding: "utf8", timeout: 5 * 60 * 1000 },
  );
  await execFileAsync("git", ["-C", clonePath, "checkout", "--detach", sha], {
    encoding: "utf8",
  });
  await execFileAsync("git", ["-C", clonePath, "reset", "--hard", sha], {
    encoding: "utf8",
  });
  await execFileAsync("git", ["-C", clonePath, "remote", "set-url", "origin", privateUrl], {
    encoding: "utf8",
  });
}
