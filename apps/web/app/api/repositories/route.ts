import { readRepositories } from "../../../lib/repository-store";

export async function GET() {
  const database = await readRepositories();
  return Response.json(database);
}
