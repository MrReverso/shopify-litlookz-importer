"use client";

import { useEffect, useMemo, useState } from "react";
import { addMoney, multiplyMoney, roundTo99 } from "@/lib/money";
import type { NormalizedProduct } from "@/lib/types";

type ImportItem = {
  id: string;
  sourceUrl: string;
  selected: boolean;
  status: string;
  sizeChartStatus: string;
  normalizedProductJson: NormalizedProduct | null;
  editedProductJson: NormalizedProduct | null;
  shopifyProductHandle: string | null;
  errorCode: string | null;
  errorMessage: string | null;
};

type Job = {
  id: string;
  sourceUrl: string;
  sourceType: string;
  sourceCollectionTitle: string | null;
  destinationCollectionTitle: string | null;
  status: string;
  totalItems: number;
  completedItems: number;
  failedItems: number;
  skippedItems: number;
  items: ImportItem[];
};

export default function ImportJobPage({ params }: { params: Promise<{ jobId: string }> }) {
  const [jobId, setJobId] = useState("");
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [priceMultiplier, setPriceMultiplier] = useState("1");
  const [priceAdd, setPriceAdd] = useState("0.00");
  const [compareMultiplier, setCompareMultiplier] = useState("1.4");

  useEffect(() => {
    params.then((value) => setJobId(value.jobId));
  }, [params]);

  useEffect(() => {
    if (!jobId) return;
    const tick = () => loadJob(jobId, setJob, setError);
    tick();
    const interval = setInterval(tick, 3000);
    return () => clearInterval(interval);
  }, [jobId]);

  useEffect(() => {
    if (!job) return;
    const raw = localStorage.getItem("recent-import-jobs");
    const existing = raw ? (JSON.parse(raw) as Job[]) : [];
    const next = [job, ...existing.filter((entry) => entry.id !== job.id)].slice(0, 8);
    localStorage.setItem("recent-import-jobs", JSON.stringify(next));
  }, [job]);

  const counts = useMemo(() => {
    const items = job?.items ?? [];
    return {
      processing: items.filter((item) => ["EXTRACTING", "EXTRACTING_SIZE_CHART", "IMPORTING", "MEDIA_UPLOADING"].includes(item.status)).length,
      review: items.filter((item) => item.status === "READY_FOR_REVIEW").length,
      completed: items.filter((item) => item.status === "COMPLETED").length,
      failed: items.filter((item) => item.status === "FAILED").length,
      skipped: items.filter((item) => item.status === "SKIPPED").length
    };
  }, [job]);

  async function patchItem(item: ImportItem, patch: Partial<ImportItem> & { editedProductJson?: NormalizedProduct }) {
    const response = await fetch(`/api/imports/${jobId}/items/${item.id}`, { method: "PATCH", body: JSON.stringify(patch) });
    if (!response.ok) setError((await response.json()).error?.message ?? "Update failed.");
    await loadJob(jobId, setJob, setError);
  }

  async function bulkSelected(selected: boolean) {
    await Promise.all((job?.items ?? []).map((item) => patchItem(item, { selected })));
  }

  async function applyPrices(kind: "multiply" | "add" | "round99" | "compare" | "clearCompare") {
    if (!job) return;
    await Promise.all(
      job.items.filter((item) => item.selected).map((item) => {
        const product = structuredClone(item.editedProductJson ?? item.normalizedProductJson);
        if (!product) return Promise.resolve();
        product.variants = product.variants.map((variant) => {
          const price = kind === "multiply" ? multiplyMoney(variant.price, priceMultiplier) : kind === "add" ? addMoney(variant.price, priceAdd) : kind === "round99" ? roundTo99(variant.price) : variant.price;
          return {
            ...variant,
            price,
            compareAtPrice: kind === "compare" ? multiplyMoney(price, compareMultiplier) : kind === "clearCompare" ? undefined : variant.compareAtPrice
          };
        });
        return patchItem(item, { editedProductJson: product });
      })
    );
  }

  async function startImport() {
    setError("");
    const response = await fetch(`/api/imports/${jobId}/start`, { method: "POST", body: JSON.stringify({ permissionConfirmed: confirmed }) });
    const data = await response.json();
    if (!response.ok) setError(data.error?.message ?? "Could not start import.");
    await loadJob(jobId, setJob, setError);
  }

  async function retryFailed() {
    await fetch(`/api/imports/${jobId}/retry`, { method: "POST" });
    await loadJob(jobId, setJob, setError);
  }

  if (!job) return <main className="p-8">Loading import job...</main>;

  return (
    <main className="mx-auto max-w-7xl px-4 py-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <a className="text-sm text-blue-700" href="/">Back</a>
          <h1 className="text-2xl font-semibold">Import preview</h1>
          <p className="max-w-3xl break-all text-sm text-gray-600">{job.sourceUrl}</p>
        </div>
        <div className="rounded-md bg-white p-3 text-sm shadow-sm">
          Completed {counts.completed} · Failed {counts.failed} · Skipped {counts.skipped} · Review {counts.review} · Processing {counts.processing}
        </div>
      </div>

      {error && <div className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}

      <div className="sticky top-0 z-10 mb-4 rounded-lg border bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => bulkSelected(true)} className="rounded border px-3 py-2 text-sm">Select all</button>
          <button onClick={() => bulkSelected(false)} className="rounded border px-3 py-2 text-sm">Deselect all</button>
          <input value={priceMultiplier} onChange={(event) => setPriceMultiplier(event.target.value)} className="w-20 rounded border px-2 py-2 text-sm" aria-label="Price multiplier" />
          <button onClick={() => applyPrices("multiply")} className="rounded border px-3 py-2 text-sm">Multiply prices</button>
          <input value={priceAdd} onChange={(event) => setPriceAdd(event.target.value)} className="w-24 rounded border px-2 py-2 text-sm" aria-label="Price add amount" />
          <button onClick={() => applyPrices("add")} className="rounded border px-3 py-2 text-sm">Add fixed amount</button>
          <button onClick={() => applyPrices("round99")} className="rounded border px-3 py-2 text-sm">Round to .99</button>
          <input value={compareMultiplier} onChange={(event) => setCompareMultiplier(event.target.value)} className="w-20 rounded border px-2 py-2 text-sm" aria-label="Compare-at multiplier" />
          <button onClick={() => applyPrices("compare")} className="rounded border px-3 py-2 text-sm">Set compare-at</button>
          <button onClick={() => applyPrices("clearCompare")} className="rounded border px-3 py-2 text-sm">Clear compare-at</button>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-1" />
            I confirm that I have permission to import and use this product content.
          </label>
          <div className="flex gap-2">
            <button onClick={retryFailed} className="rounded-md border px-4 py-2 text-sm">Retry failed</button>
            <button onClick={startImport} disabled={!confirmed} className="rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">Import selected products</button>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {job.items.map((item) => (
          <ProductCard key={item.id} item={item} onPatch={(patch) => patchItem(item, patch)} />
        ))}
      </div>
    </main>
  );
}

function ProductCard({ item, onPatch }: { item: ImportItem; onPatch: (patch: Partial<ImportItem> & { editedProductJson?: NormalizedProduct }) => void }) {
  const product = item.editedProductJson ?? item.normalizedProductJson;
  const [draft, setDraft] = useState(product);
  useEffect(() => setDraft(product), [product]);

  function updateProduct(patch: Partial<NormalizedProduct>) {
    if (!draft) return;
    const next = { ...draft, ...patch };
    setDraft(next);
    onPatch({ editedProductJson: next });
  }

  return (
    <section className="rounded-lg bg-white p-4 shadow-sm">
      <div className="flex flex-col gap-4 lg:flex-row">
        <div className="flex gap-3 lg:w-72">
          <input type="checkbox" checked={item.selected} onChange={(event) => onPatch({ selected: event.target.checked })} className="mt-2" />
          <div>
            {product?.featuredImageUrl ? <img src={product.featuredImageUrl} alt="" className="h-28 w-28 rounded object-cover" /> : <div className="h-28 w-28 rounded bg-gray-100" />}
            <StatusBadge status={item.status} />
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="grid gap-3 md:grid-cols-2">
            <label className="text-sm font-medium">Title<input value={draft?.title ?? ""} onChange={(event) => updateProduct({ title: event.target.value })} className="mt-1 w-full rounded border px-2 py-2" /></label>
            <label className="text-sm font-medium">Vendor<input value={draft?.vendor ?? ""} onChange={(event) => updateProduct({ vendor: event.target.value })} className="mt-1 w-full rounded border px-2 py-2" /></label>
            <label className="text-sm font-medium">Product type<input value={draft?.productType ?? ""} onChange={(event) => updateProduct({ productType: event.target.value })} className="mt-1 w-full rounded border px-2 py-2" /></label>
            <label className="text-sm font-medium">Tags<input value={draft?.tags.join(", ") ?? ""} onChange={(event) => updateProduct({ tags: event.target.value.split(",").map((tag) => tag.trim()).filter(Boolean) })} className="mt-1 w-full rounded border px-2 py-2" /></label>
          </div>
          <label className="mt-3 block text-sm font-medium">Description<textarea value={draft?.descriptionHtml ?? ""} onChange={(event) => updateProduct({ descriptionHtml: event.target.value })} className="mt-1 h-24 w-full rounded border px-2 py-2" /></label>
          <p className="mt-2 break-all text-xs text-gray-500">{item.sourceUrl}</p>
          <div className="mt-3 grid gap-3 lg:grid-cols-3">
            <Info label="Options" value={draft?.options.map((option) => `${option.name}: ${option.values.join(", ")}`).join(" | ") ?? "Pending"} />
            <Info label="Size chart" value={item.sizeChartStatus} />
            <Info label="Shopify" value={item.shopifyProductHandle ? `/${item.shopifyProductHandle}` : "Not imported"} />
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b text-gray-500"><tr><th className="py-2">Variant</th><th>Options</th><th>Price</th><th>Compare-at</th><th>Available</th></tr></thead>
              <tbody>{draft?.variants.map((variant, index) => <tr key={`${variant.title}-${index}`} className="border-b"><td className="py-2">{variant.title}</td><td>{Object.values(variant.optionValues).join(" / ")}</td><td>{variant.price}</td><td>{variant.compareAtPrice ?? ""}</td><td>{variant.available ? "Yes" : "No"}</td></tr>)}</tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">{draft?.images.map((image) => <button key={image.sourceUrl} onClick={() => updateProduct({ images: draft.images.map((entry) => entry.sourceUrl === image.sourceUrl ? { ...entry, selected: !entry.selected } : entry) })} className={`rounded border p-1 ${image.selected ? "border-blue-600" : "opacity-40"}`}><img src={image.sourceUrl} alt={image.altText ?? ""} className="h-14 w-14 object-cover" /></button>)}</div>
          {item.errorMessage && <details className="mt-3 rounded bg-red-50 p-3 text-sm text-red-800"><summary>{item.errorCode}</summary>{item.errorMessage}</details>}
        </div>
      </div>
    </section>
  );
}

function StatusBadge({ status }: { status: string }) {
  return <span className="mt-2 inline-block rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700">{status}</span>;
}

function Info({ label, value }: { label: string; value: string }) {
  return <div className="rounded-md border p-2 text-sm"><div className="text-xs text-gray-500">{label}</div><div>{value}</div></div>;
}

async function loadJob(jobId: string, setJob: (job: Job) => void, setError: (error: string) => void) {
  const response = await fetch(`/api/imports/${jobId}`);
  const data = await response.json();
  if (!response.ok) {
    setError(data.error?.message ?? "Could not load job.");
    return;
  }
  setJob(data.job as Job);
}
