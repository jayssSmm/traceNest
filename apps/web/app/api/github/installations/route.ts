import { listGitHubInstallations } from "../../../../lib/github-app";

export async function GET() {
  try {
    const installations = await listGitHubInstallations();
    return Response.json({ installations });
  } catch (error) {
  console.error("GitHub installation error:", error);

  return Response.json(
    { error: error instanceof Error ? error.message : "Unknown error" },
    { status: 500 }
  );
}
}
