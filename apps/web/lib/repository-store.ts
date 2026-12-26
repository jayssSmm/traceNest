import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

export interface RepositoryRecord {
  id: number;
  owner: string;
  name: string;
  fullName: string;
  private: boolean;
  defaultBranch: string;
  htmlUrl: string;
  cloneUrl: string;
  headSha: string;
  clonePath: string;
  importedAt: string;
  updatedAt: string;
}

interface RepositoryDatabase {
  repositories: RepositoryRecord[];
}

export function getStorageRoot(): string {
  const configured = process.env.TRACENEST_STORAGE_ROOT?.trim();
  if (configured) {
    return path.resolve(process.cwd(), configured);
  }
  return path.resolve(process.cwd(), "../../.tracenest");
}

export function getMetadataPath(): string {
  return path.join(getStorageRoot(), "metadata.json");
}

export function getRepositoryClonePath(owner: string, name: string, id: number): string {
  const safeOwner = owner.replace(/[^A-Za-z0-9_-]/g, "_");
  const safeName = name.replace(/[^A-Za-z0-9_.-]/g, "_");
  return path.join(getStorageRoot(), "repositories", `${safeOwner}--${safeName}--${id}`);
}

export async function readRepositories(): Promise<RepositoryDatabase> {
  try {
    const content = await readFile(getMetadataPath(), "utf8");
    const parsed = JSON.parse(content) as RepositoryDatabase;
    return Array.isArray(parsed.repositories) ? parsed : { repositories: [] };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return { repositories: [] };
    }
    throw error;
  }
}

export async function findRepository(id: number): Promise<RepositoryRecord | undefined> {
  const database = await readRepositories();
  return database.repositories.find((repository) => repository.id === id);
}

export async function saveRepository(record: RepositoryRecord): Promise<void> {
  const database = await readRepositories();
  const index = database.repositories.findIndex((repository) => repository.id === record.id);
  if (index >= 0) {
    database.repositories[index] = record;
  } else {
    database.repositories.push(record);
  }

  const storageRoot = getStorageRoot();
  await mkdir(storageRoot, { recursive: true });
  const target = getMetadataPath();
  const temporary = `${target}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(database, null, 2)}\n`, "utf8");
  await rename(temporary, target);
}
