import {
  getPublicGitHubRepository,
  InvalidGitHubRepositoryUrlError,
  parsePublicGitHubRepositoryUrl,
  PublicGitHubLookupError,
  PublicGitHubRepositoryNotFoundError,
} from "../../../../lib/github-app";
import {
  cloneRepository,
  getCheckedOutSha,
  updateRepository,
} from "../../../../lib/repository-git";
import {
  findRepository,
  getRepositoryClonePath,
  saveRepository,
} from "../../../../lib/repository-store";

interface ImportUrlRequest {
  url: string;
}

function isImportUrlRequest(value: unknown): value is ImportUrlRequest {
  return (
    typeof value === "object" && value !== null && "url" in value && typeof value.url === "string"
  );
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!isImportUrlRequest(body) || !body.url.trim()) {
    return Response.json({ error: "A GitHub repository URL is required" }, { status: 400 });
  }
  if (body.url.length > 2048) {
    return Response.json({ error: "GitHub repository URL is too long" }, { status: 400 });
  }

  try {
    const { owner: requestedOwner, repo: requestedRepo } = parsePublicGitHubRepositoryUrl(body.url);
    const repository = await getPublicGitHubRepository(requestedOwner, requestedRepo);
    const [owner, name] = repository.full_name.split("/");
    if (!owner || !name) {
      throw new PublicGitHubLookupError("GitHub returned invalid repository metadata");
    }

    const clonePath = getRepositoryClonePath(owner, name, repository.id);
    const existing = await findRepository(repository.id);
    const checkedOutSha = await getCheckedOutSha(clonePath);

    if (
      existing &&
      existing.headSha === repository.head_sha &&
      checkedOutSha === repository.head_sha
    ) {
      return Response.json({ repository: existing, status: "unchanged" });
    }

    if (checkedOutSha) {
      await updateRepository(owner, name, clonePath, repository.head_sha);
    } else {
      await cloneRepository(owner, name, clonePath);
    }

    const now = new Date().toISOString();
    const record = {
      id: repository.id,
      owner,
      name,
      fullName: repository.full_name,
      private: repository.private,
      defaultBranch: repository.default_branch,
      htmlUrl: repository.html_url,
      cloneUrl: repository.clone_url,
      headSha: repository.head_sha,
      clonePath,
      importedAt: existing?.importedAt ?? now,
      updatedAt: now,
    };
    await saveRepository(record);

    return Response.json({
      repository: record,
      status: existing ? "updated" : "imported",
    });
  } catch (error) {
    if (error instanceof InvalidGitHubRepositoryUrlError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof PublicGitHubRepositoryNotFoundError) {
      return Response.json({ error: "Public GitHub repository not found" }, { status: 404 });
    }
    if (error instanceof PublicGitHubLookupError) {
      return Response.json(
        { error: "Unable to verify the public GitHub repository right now" },
        { status: 502 },
      );
    }

    console.error("Public repository import failed", error);
    return Response.json({ error: "Unable to import public GitHub repository" }, { status: 500 });
  }
}
