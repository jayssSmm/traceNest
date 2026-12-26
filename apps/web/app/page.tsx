"use client";

import { useEffect, useState } from "react";

interface Installation {
  id: number;
  account: {
    login: string;
    type: string;
  } | null;
}

interface Repository {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  default_branch: string;
  html_url: string;
}

export default function Home() {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [installations, setInstallations] = useState<Installation[]>([]);
  const [selectedInstallation, setSelectedInstallation] = useState("");
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [urlBusy, setUrlBusy] = useState(false);
  const [urlStatus, setUrlStatus] = useState("");

  useEffect(() => {
    fetch("/api/github/status")
      .then((response) => response.json())
      .then((status: { configured: boolean }) => setConfigured(status.configured))
      .catch(() => setConfigured(false));
  }, []);

  useEffect(() => {
    if (!configured) return;
    fetch("/api/github/installations")
      .then((response) => response.json())
      .then((data: { installations?: Installation[]; error?: string }) => {
        if (data.error) throw new Error(data.error);
        setInstallations(data.installations ?? []);
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : "Unable to load installations"),
      );
  }, [configured]);

  useEffect(() => {
    if (!selectedInstallation) {
      return;
    }
    fetch(`/api/github/repositories?installation_id=${encodeURIComponent(selectedInstallation)}`)
      .then((response) => response.json())
      .then((data: { repositories?: Repository[]; error?: string }) => {
        if (data.error) throw new Error(data.error);
        setRepositories(data.repositories ?? []);
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : "Unable to load repositories"),
      );
  }, [selectedInstallation]);

  async function importRepository(repository: Repository) {
    setBusyId(repository.id);
    setError("");
    setUrlStatus("");
    const [owner, name] = repository.full_name.split("/");
    try {
      const response = await fetch("/api/repositories/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          installationId: Number(selectedInstallation),
          owner,
          repo: name,
        }),
      });
      const data = (await response.json()) as { error?: string; status?: string };
      if (!response.ok) throw new Error(data.error ?? "Unable to import repository");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to import repository");
    } finally {
      setBusyId(null);
    }
  }

  async function importRepositoryUrl() {
    setUrlBusy(true);
    setError("");
    setUrlStatus("");
    try {
      const response = await fetch("/api/repositories/import-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: repositoryUrl }),
      });
      const data = (await response.json()) as {
        error?: string;
        status?: string;
        repository?: { fullName?: string };
      };
      if (!response.ok) throw new Error(data.error ?? "Unable to import public repository");

      const action =
        data.status === "updated"
          ? "Updated"
          : data.status === "unchanged"
            ? "Already up to date:"
            : "Imported";
      setUrlStatus(`${action} ${data.repository?.fullName ?? "repository"}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to import public repository");
    } finally {
      setUrlBusy(false);
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-6 py-12">
      <div>
        <h1 className="text-4xl font-semibold tracking-tight">TraceNest</h1>
        <p className="mt-3 text-zinc-500">Codebase intelligence and dependency visualization</p>
      </div>

      <section className="mt-8">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void importRepositoryUrl();
          }}
        >
          <label className="block text-sm font-medium" htmlFor="repository-url">
            Public GitHub repository URL
          </label>
          <div className="mt-2 flex gap-2">
            <input
              id="repository-url"
              type="url"
              required
              className="min-w-0 flex-1 rounded-md border border-zinc-300 px-3 py-2"
              placeholder="https://github.com/owner/repository"
              value={repositoryUrl}
              onChange={(event) => setRepositoryUrl(event.target.value)}
            />
            <button
              type="submit"
              className="rounded-md bg-zinc-900 px-3 py-2 text-sm text-white disabled:opacity-50"
              disabled={urlBusy || busyId !== null}
            >
              {urlBusy ? "Importing..." : "Import URL"}
            </button>
          </div>
        </form>
        {urlStatus && (
          <p className="mt-2 text-sm text-green-700" aria-live="polite">
            {urlStatus}
          </p>
        )}
      </section>

      {configured === false && (
        <p className="mt-8 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Configure GITHUB_APP_ID and GITHUB_APP_PRIVATE_KEY or GITHUB_APP_PRIVATE_KEY_PATH.
        </p>
      )}

      {configured && (
        <section className="mt-8">
          <label className="block text-sm font-medium" htmlFor="installation">
            GitHub installation
          </label>
          <select
            id="installation"
            className="mt-2 rounded-md border border-zinc-300 bg-white px-3 py-2"
            value={selectedInstallation}
            onChange={(event) => {
              setSelectedInstallation(event.target.value);
              setRepositories([]);
            }}
          >
            <option value="">Select an installation</option>
            {installations.map((installation) => (
              <option key={installation.id} value={installation.id}>
                {installation.account?.login ?? `Installation ${installation.id}`}
              </option>
            ))}
          </select>
        </section>
      )}

      {error && <p className="mt-4 text-sm text-red-600">{error}</p>}

      {repositories.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold">Repositories</h2>
          <div className="mt-3 divide-y rounded-lg border border-zinc-200">
            {repositories.map((repository) => (
              <div key={repository.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <a
                    className="font-medium hover:underline"
                    href={repository.html_url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {repository.full_name}
                  </a>
                  <p className="text-sm text-zinc-500">
                    {repository.private ? "Private" : "Public"} · {repository.default_branch}
                  </p>
                </div>
                <button
                  type="button"
                  className="rounded-md bg-zinc-900 px-3 py-2 text-sm text-white disabled:opacity-50"
                  disabled={busyId !== null || urlBusy}
                  onClick={() => importRepository(repository)}
                >
                  {busyId === repository.id ? "Importing..." : "Import"}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
