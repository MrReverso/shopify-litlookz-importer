"use client";

import {
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  ExternalLink,
  Link2,
  LoaderCircle,
  PackageSearch,
  PlugZap,
  RefreshCw,
} from "lucide-react";
import { FormEvent, useEffect, useState } from "react";

type RecentJob = {
  id: string;
  sourceUrl: string;
  sourceType: string;
  sourceCollectionTitle: string | null;
  status: string;
  totalItems: number;
  completedItems: number;
  failedItems: number;
  skippedItems: number;
  createdAt: string;
};

type Connection =
  | { state: "idle"; message: "Not checked" }
  | { state: "loading"; message: "Checking connection" }
  | { state: "success"; message: string }
  | { state: "error"; message: string };

export default function ImportPage() {
  const [sourceUrl, setSourceUrl] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [connection, setConnection] = useState<Connection>({
    state: "idle",
    message: "Not checked",
  });
  const [jobs, setJobs] = useState<RecentJob[]>([]);

  useEffect(() => {
    void loadJobs();
  }, []);

  async function loadJobs() {
    setJobsLoading(true);
    try {
      const response = await fetch("/api/imports");
      const data = await response.json();
      if (!response.ok)
        throw new Error(
          data.error?.message ??
            "Could not load import history. Run the database migration first.",
        );
      setJobs(data.jobs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load imports.");
    } finally {
      setJobsLoading(false);
    }
  }

  async function discover(event: FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/imports/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceUrl }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error?.message ?? "Could not create import job.");
      window.location.href = `/imports/${data.jobId}`;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create import job.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function testShopify() {
    setConnection({ state: "loading", message: "Checking connection" });
    const response = await fetch("/api/shopify/test", { method: "POST" });
    const data = await response.json();
    setConnection(
      response.ok
        ? { state: "success", message: `Connected to ${data.shop.name}` }
        : {
            state: "error",
            message: data.error?.message ?? "Connection failed",
          },
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-5">
        <div>
          <p className="text-xs font-semibold uppercase text-emerald-700">
            Private catalog workspace
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-gray-950">
            Shopify product importer
          </h1>
        </div>
        <button
          type="button"
          onClick={testShopify}
          disabled={connection.state === "loading"}
          className="inline-flex min-h-10 items-center gap-2 rounded-md border border-gray-300 bg-white px-3 text-sm font-medium shadow-sm hover:bg-gray-50 disabled:opacity-60"
        >
          {connection.state === "loading" ? (
            <LoaderCircle className="h-4 w-4 animate-spin" />
          ) : (
            <PlugZap className="h-4 w-4" />
          )}
          Test Shopify
        </button>
      </header>

      <section className="border-b border-gray-200 pb-8">
        <div className="mb-4 flex items-start gap-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-gray-950 text-white">
            <PackageSearch className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-gray-950">
              Start an import
            </h2>
            <p className="text-sm text-gray-600">
              Paste a supported product or collection URL. Collections are
              discovered in source order and processed one product at a time.
            </p>
          </div>
        </div>

        <form onSubmit={discover} className="flex flex-col gap-3 sm:flex-row">
          <label className="relative min-w-0 flex-1" htmlFor="source-url">
            <Link2 className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-gray-400" />
            <span className="sr-only">Source URL</span>
            <input
              id="source-url"
              type="url"
              required
              value={sourceUrl}
              onChange={(event) => setSourceUrl(event.target.value)}
              placeholder="https://www.litlookzstudio.com/collections/new-arrivals"
              className="h-10 w-full rounded-md border border-gray-300 bg-white pl-10 pr-3 text-sm shadow-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
            />
          </label>
          <button
            disabled={loading}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-emerald-700 px-5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60"
          >
            {loading ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowRight className="h-4 w-4" />
            )}
            {loading ? "Discovering" : "Review products"}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <ConnectionStatus connection={connection} />
          <span className="text-gray-500">
            Supported now: Litlookz product and collection URLs
          </span>
        </div>
        {error && (
          <div className="mt-4 flex items-start justify-between gap-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <span className="flex gap-2">
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {error}
            </span>
            <button type="button" className="font-medium" onClick={() => setError("")}>
              Dismiss
            </button>
          </div>
        )}
      </section>

      <section className="py-8">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-gray-950">Import history</h2>
            <p className="text-sm text-gray-600">Stored locally in this workspace.</p>
          </div>
          <button
            type="button"
            onClick={loadJobs}
            title="Refresh import history"
            className="grid h-9 w-9 place-items-center rounded-md border border-gray-300 bg-white hover:bg-gray-50"
          >
            <RefreshCw className={`h-4 w-4 ${jobsLoading ? "animate-spin" : ""}`} />
          </button>
        </div>
        <div className="overflow-hidden rounded-md border border-gray-200 bg-white shadow-sm">
          {jobsLoading && jobs.length === 0 ? (
            <p className="p-6 text-sm text-gray-500">Loading imports...</p>
          ) : jobs.length === 0 ? (
            <p className="p-6 text-sm text-gray-500">No imports yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="border-b border-gray-200 bg-gray-50 text-xs font-semibold uppercase text-gray-500">
                  <tr>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Progress</th>
                    <th className="px-4 py-3"><span className="sr-only">Open</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {jobs.map((job) => (
                    <tr key={job.id} className="hover:bg-gray-50">
                      <td className="max-w-md px-4 py-3">
                        <p className="truncate font-medium text-gray-900">
                          {job.sourceCollectionTitle ?? sourceLabel(job.sourceUrl)}
                        </p>
                        <p className="truncate text-xs text-gray-500">{job.sourceUrl}</p>
                      </td>
                      <td className="px-4 py-3 text-gray-600">{titleCase(job.sourceType)}</td>
                      <td className="px-4 py-3"><JobStatus status={job.status} /></td>
                      <td className="px-4 py-3 text-gray-600">
                        {job.completedItems + job.failedItems + job.skippedItems}/{job.totalItems}
                        {job.failedItems > 0 && <span className="ml-2 text-red-700">{job.failedItems} failed</span>}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <a
                          href={`/imports/${job.id}`}
                          title="Open import"
                          className="inline-grid h-8 w-8 place-items-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-950"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

function ConnectionStatus({ connection }: { connection: Connection }) {
  const Icon = connection.state === "success" ? CheckCircle2 : connection.state === "error" ? CircleAlert : PlugZap;
  const tone = connection.state === "success" ? "text-emerald-700" : connection.state === "error" ? "text-red-700" : "text-gray-500";
  return <span className={`inline-flex items-center gap-1.5 ${tone}`}><Icon className="h-4 w-4" />{connection.message}</span>;
}

function JobStatus({ status }: { status: string }) {
  const done = status === "COMPLETED";
  const failed = status === "FAILED";
  return <span className={`inline-flex rounded px-2 py-1 text-xs font-semibold ${done ? "bg-emerald-50 text-emerald-800" : failed ? "bg-red-50 text-red-800" : "bg-blue-50 text-blue-800"}`}>{titleCase(status)}</span>;
}

function sourceLabel(value: string) {
  const url = new URL(value);
  return url.pathname.split("/").filter(Boolean).at(-1)?.replaceAll("-", " ") ?? url.hostname;
}

function titleCase(value: string) {
  return value.toLowerCase().replaceAll("_", " ").replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
}
