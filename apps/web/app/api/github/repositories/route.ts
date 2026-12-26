import { listInstallationRepositories } from "../../../../lib/github-app";

export async function GET(request: Request) {
  const installationId = Number(new URL(request.url).searchParams.get("installation_id"));

  try {
    const repositories = await listInstallationRepositories(installationId);
    return Response.json({ repositories });
  } catch {
    return Response.json({ error: "Unable to list installation repositories" }, { status: 400 });
  }
}
