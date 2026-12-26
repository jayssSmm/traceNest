import { getRepository, createInstallationAccessToken } from "../../../../lib/github-app";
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

interface ImportRequest {
  installationId: number;
  owner: string;
  repo: string;
}

export async function POST(request: Request) {
  let body: ImportRequest;
  try {
    body = (await request.json()) as ImportRequest;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  try {
    const repository = await getRepository(body.installationId, body.owner, body.repo);
    const clonePath = getRepositoryClonePath(body.owner, repository.name, repository.id);
    const existing = await findRepository(repository.id);
    const checkedOutSha = await getCheckedOutSha(clonePath);

    if (existing && checkedOutSha === repository.head_sha) {
      return Response.json({
        repository: existing,
        status: "unchanged",
      });
    }

    const token = await createInstallationAccessToken(body.installationId);
    if (checkedOutSha) {
      await updateRepository(body.owner, repository.name, clonePath, repository.head_sha, token);
    } else {
      await cloneRepository(body.owner, repository.name, clonePath, token);
    }

    const now = new Date().toISOString();
    const record = {
      id: repository.id,
      owner: body.owner,
      name: repository.name,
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
  } catch (error){
    console.error("Repository import failed", error);
    return Response.json({ error: "Unable to import repository" }, { status: 400 });
  }
}
