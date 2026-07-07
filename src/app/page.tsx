"use client";

import { useEffect, useState } from "react";

type RecentJob = {
  id: string;
  sourceUrl: string;
  status: string;
  totalItems: number;
  completedItems: number;
  failedItems: number;
  createdAt: string;
};

export default function ImportPage() {
  const [sourceUrl, setSourceUrl] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [shopify, setShopify] = useState("Not checked");
  const [jobs, setJobs] = useState<RecentJob[]>([]);

  useEffect(() => {
    const raw = localStorage.getItem("recent-import-jobs");
    if (raw) setJobs(JSON.parse(raw) as RecentJob[]);
  }, []);

  async function discover() {
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/imports/discover", {
        method: "POST",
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
    setShopify("Checking...");
    const response = await fetch("/api/shopify/test", { method: "POST" });
    const data = await response.json();
    setShopify(
      response.ok
        ? `Connected to ${data.shop.name}`
        : (data.error?.message ?? "Connection failed"),
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Private Shopify Importer</h1>
          <p className="text-sm text-gray-600">
            Paste a Litlookz Studio product or collection URL.
          </p>
        </div>
        <button
          onClick={testShopify}
          className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white"
        >
          Test Shopify
        </button>
      </div>

      <section className="rounded-lg bg-white p-5 shadow-sm">
        <label className="text-sm font-medium" htmlFor="source-url">
          Source URL
        </label>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row">
          <input
            id="source-url"
            value={sourceUrl}
            onChange={(event) => setSourceUrl(event.target.value)}
            placeholder="https://www.litlookzstudio.com/products/example-product"
            className="min-w-0 flex-1 rounded-md border border-gray-300 px-3 py-2"
          />
          <button
            disabled={loading}
            onClick={discover}
            className="rounded-md bg-blue-700 px-5 py-2 font-medium text-white disabled:opacity-60"
          >
            {loading ? "Extracting..." : "Extract"}
          </button>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-md border border-gray-200 p-3 text-sm">
            <span className="font-medium">Shopify:</span> {shopify}
          </div>
          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {error}{" "}
              <button className="underline" onClick={() => setError("")}>
                Clear errors
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="mt-6 rounded-lg bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-lg font-semibold">Recent import jobs</h2>
        {jobs.length === 0 ? (
          <p className="text-sm text-gray-600">
            Jobs you open in this browser will appear here.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b text-gray-500">
                <tr>
                  <th className="py-2">Source</th>
                  <th>Status</th>
                  <th>Progress</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => (
                  <tr key={job.id} className="border-b">
                    <td className="py-2">
                      <a className="text-blue-700" href={`/imports/${job.id}`}>
                        {job.sourceUrl}
                      </a>
                    </td>
                    <td>{job.status}</td>
                    <td>
                      {job.completedItems}/{job.totalItems}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
