"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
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
  updatedAt: string;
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

export default function ImportJobPage({
  params,
}: {
  params: Promise<{ jobId: string }>;
}) {
  const [jobId, setJobId] = useState("");
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [priceMultiplier, setPriceMultiplier] = useState("1");
  const [priceAdd, setPriceAdd] = useState("0.00");
  const [compareMultiplier, setCompareMultiplier] = useState("1.4");
  const [destinationTitle, setDestinationTitle] = useState("");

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
    setDestinationTitle(
      job?.destinationCollectionTitle ?? job?.sourceCollectionTitle ?? "",
    );
  }, [job?.destinationCollectionTitle, job?.sourceCollectionTitle]);

  const counts = useMemo(() => {
    const items = job?.items ?? [];
    return {
      processing: items.filter((item) =>
        [
          "EXTRACTING",
          "EXTRACTING_SIZE_CHART",
          "IMPORTING",
          "MEDIA_UPLOADING",
        ].includes(item.status),
      ).length,
      review: items.filter((item) => item.status === "READY_FOR_REVIEW").length,
      completed: items.filter((item) => item.status === "COMPLETED").length,
      failed: items.filter((item) => item.status === "FAILED").length,
      skipped: items.filter((item) => item.status === "SKIPPED").length,
      selectedReady: items.filter(
        (item) => item.selected && item.status === "READY_FOR_REVIEW",
      ).length,
    };
  }, [job]);

  async function patchItem(
    item: ImportItem,
    patch: Partial<ImportItem> & { editedProductJson?: NormalizedProduct },
  ) {
    const response = await fetch(`/api/imports/${jobId}/items/${item.id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
    if (!response.ok)
      setError((await response.json()).error?.message ?? "Update failed.");
    await loadJob(jobId, setJob, setError);
  }

  async function bulkSelected(selected: boolean) {
    await bulkAction({ action: "select", selected });
  }

  async function applyPrices(
    kind: "multiply" | "add" | "round99" | "compare" | "clearCompare",
  ) {
    const value =
      kind === "multiply"
        ? priceMultiplier
        : kind === "add"
          ? priceAdd
          : kind === "compare"
            ? compareMultiplier
            : undefined;
    await bulkAction({ action: "price", operation: kind, value });
  }

  async function bulkAction(action: Record<string, unknown>) {
    setError("");
    const response = await fetch(`/api/imports/${jobId}/bulk`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(action),
    });
    const data = await response.json();
    if (!response.ok) setError(data.error?.message ?? "Bulk update failed.");
    await loadJob(jobId, setJob, setError);
  }

  async function startImport() {
    setError("");
    const response = await fetch(`/api/imports/${jobId}/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ permissionConfirmed: confirmed }),
    });
    const data = await response.json();
    if (!response.ok)
      setError(data.error?.message ?? "Could not start import.");
    await loadJob(jobId, setJob, setError);
  }

  async function retryFailed() {
    await fetch(`/api/imports/${jobId}/retry`, { method: "POST" });
    await loadJob(jobId, setJob, setError);
  }

  async function saveDestinationTitle() {
    const response = await fetch(`/api/imports/${jobId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ destinationCollectionTitle: destinationTitle }),
    });
    const data = await response.json();
    if (!response.ok)
      setError(data.error?.message ?? "Could not update collection title.");
    await loadJob(jobId, setJob, setError);
  }

  if (!job)
    return (
      <main className="grid min-h-screen place-items-center text-sm text-gray-500">
        Loading import job...
      </main>
    );

  return (
    <main className="mx-auto max-w-7xl px-4 py-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link className="text-sm text-blue-700" href="/">
            Back
          </Link>
          <h1 className="text-2xl font-semibold">Import preview</h1>
          <p className="max-w-3xl break-all text-sm text-gray-600">
            {job.sourceUrl}
          </p>
        </div>
        <div className="rounded-md bg-white p-3 text-sm shadow-sm">
          Completed {counts.completed} · Failed {counts.failed} · Skipped{" "}
          {counts.skipped} · Review {counts.review} · Processing{" "}
          {counts.processing}
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="sticky top-0 z-10 mb-4 rounded-lg border bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => bulkSelected(true)}
            className="rounded border px-3 py-2 text-sm"
          >
            Select all
          </button>
          <button
            onClick={() => bulkSelected(false)}
            className="rounded border px-3 py-2 text-sm"
          >
            Deselect all
          </button>
          <input
            value={priceMultiplier}
            onChange={(event) => setPriceMultiplier(event.target.value)}
            className="w-20 rounded border px-2 py-2 text-sm"
            aria-label="Price multiplier"
          />
          <button
            onClick={() => applyPrices("multiply")}
            className="rounded border px-3 py-2 text-sm"
          >
            Multiply prices
          </button>
          <input
            value={priceAdd}
            onChange={(event) => setPriceAdd(event.target.value)}
            className="w-24 rounded border px-2 py-2 text-sm"
            aria-label="Price add amount"
          />
          <button
            onClick={() => applyPrices("add")}
            className="rounded border px-3 py-2 text-sm"
          >
            Add fixed amount
          </button>
          <button
            onClick={() => applyPrices("round99")}
            className="rounded border px-3 py-2 text-sm"
          >
            Round to .99
          </button>
          <input
            value={compareMultiplier}
            onChange={(event) => setCompareMultiplier(event.target.value)}
            className="w-20 rounded border px-2 py-2 text-sm"
            aria-label="Compare-at multiplier"
          />
          <button
            onClick={() => applyPrices("compare")}
            className="rounded border px-3 py-2 text-sm"
          >
            Set compare-at
          </button>
          <button
            onClick={() => applyPrices("clearCompare")}
            className="rounded border px-3 py-2 text-sm"
          >
            Clear compare-at
          </button>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <label className="flex min-w-72 flex-1 flex-col text-sm font-medium">
            Destination collection
            <span className="mt-1 flex gap-2">
              <input
                value={destinationTitle}
                onChange={(event) => setDestinationTitle(event.target.value)}
                className="min-w-0 flex-1 rounded border px-2 py-2"
              />
              <button
                onClick={saveDestinationTitle}
                className="rounded-md border px-3 py-2 text-sm"
              >
                Save
              </button>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
              className="mt-1"
            />
            I confirm that I have permission to import and use this product
            content.
          </label>
          <div className="flex gap-2">
            <button
              onClick={retryFailed}
              className="rounded-md border px-4 py-2 text-sm"
            >
              Retry failed
            </button>
            <button
              onClick={startImport}
              disabled={!confirmed || counts.selectedReady === 0}
              className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              Import {counts.selectedReady || "selected"} product
              {counts.selectedReady === 1 ? "" : "s"}
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {job.items.map((item) => (
          <ProductCard
            key={`${item.id}-${item.updatedAt}`}
            item={item}
            onPatch={(patch) => patchItem(item, patch)}
          />
        ))}
      </div>
    </main>
  );
}

function ProductCard({
  item,
  onPatch,
}: {
  item: ImportItem;
  onPatch: (
    patch: Partial<ImportItem> & { editedProductJson?: NormalizedProduct },
  ) => void;
}) {
  const product = item.editedProductJson ?? item.normalizedProductJson;
  const [draft, setDraft] = useState(product);
  const [dirty, setDirty] = useState(false);

  if (!product || !draft) {
    return (
      <section className="flex items-center justify-between gap-4 rounded-md border border-gray-200 bg-white p-4 shadow-sm">
        <div className="min-w-0">
          <p className="truncate font-medium text-gray-900">
            {item.sourceUrl.split("/").filter(Boolean).at(-1)?.replaceAll("-", " ")}
          </p>
          <p className="truncate text-xs text-gray-500">{item.sourceUrl}</p>
        </div>
        <StatusBadge status={item.status} />
      </section>
    );
  }

  function updateProduct(patch: Partial<NormalizedProduct>) {
    if (!draft) return;
    const next = { ...draft, ...patch };
    setDraft(next);
    setDirty(true);
  }

  function saveChanges() {
    if (!draft) return;
    onPatch({ editedProductJson: draft });
    setDirty(false);
  }

  return (
    <section className="rounded-lg bg-white p-4 shadow-sm">
      <div className="flex flex-col gap-4 lg:flex-row">
        <div className="flex gap-3 lg:w-72">
          <input
            type="checkbox"
            checked={item.selected}
            onChange={(event) => onPatch({ selected: event.target.checked })}
            className="mt-2"
          />
          <div>
            {product?.featuredImageUrl ? (
              <img
                src={product.featuredImageUrl}
                alt=""
                className="h-28 w-28 rounded object-cover"
              />
            ) : (
              <div className="h-28 w-28 rounded bg-gray-100" />
            )}
            <StatusBadge status={item.status} />
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="grid gap-3 md:grid-cols-2">
            <label className="text-sm font-medium">
              Title
              <input
                value={draft?.title ?? ""}
                onChange={(event) =>
                  updateProduct({ title: event.target.value })
                }
                className="mt-1 w-full rounded border px-2 py-2"
              />
            </label>
            <label className="text-sm font-medium">
              Vendor
              <input
                value={draft?.vendor ?? ""}
                onChange={(event) =>
                  updateProduct({ vendor: event.target.value })
                }
                className="mt-1 w-full rounded border px-2 py-2"
              />
            </label>
            <label className="text-sm font-medium">
              Product type
              <input
                value={draft?.productType ?? ""}
                onChange={(event) =>
                  updateProduct({ productType: event.target.value })
                }
                className="mt-1 w-full rounded border px-2 py-2"
              />
            </label>
            <label className="text-sm font-medium">
              Tags
              <input
                value={draft?.tags.join(", ") ?? ""}
                onChange={(event) =>
                  updateProduct({
                    tags: event.target.value
                      .split(",")
                      .map((tag) => tag.trim())
                      .filter(Boolean),
                  })
                }
                className="mt-1 w-full rounded border px-2 py-2"
              />
            </label>
          </div>
          <label className="mt-3 block text-sm font-medium">
            Description
            <textarea
              value={draft?.descriptionHtml ?? ""}
              onChange={(event) =>
                updateProduct({ descriptionHtml: event.target.value })
              }
              className="mt-1 h-24 w-full rounded border px-2 py-2"
            />
          </label>
          <p className="mt-2 break-all text-xs text-gray-500">
            {item.sourceUrl}
          </p>
          <div className="mt-3 grid gap-3 lg:grid-cols-3">
            <Info
              label="Options"
              value={
                draft?.options
                  .map(
                    (option) => `${option.name}: ${option.values.join(", ")}`,
                  )
                  .join(" | ") ?? "Pending"
              }
            />
            <Info label="Size chart" value={item.sizeChartStatus} />
            <Info
              label="Shopify"
              value={
                item.shopifyProductHandle
                  ? `/${item.shopifyProductHandle}`
                  : "Not imported"
              }
            />
          </div>
          <SizeChartPreview product={draft} />
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="border-b text-gray-500">
                <tr>
                  <th className="py-2">Include</th>
                  <th>Variant</th>
                  <th>Options</th>
                  <th>Price</th>
                  <th>Compare-at</th>
                  <th>SKU</th>
                  <th>Barcode</th>
                  <th>Available</th>
                </tr>
              </thead>
              <tbody>
                {draft?.variants.map((variant, index) => (
                  <tr key={`${variant.title}-${index}`} className="border-b">
                    <td>
                      <input
                        type="checkbox"
                        checked={variant.selected !== false}
                        onChange={(event) =>
                          updateProduct({
                            variants: draft.variants.map(
                              (entry, variantIndex) =>
                                variantIndex === index
                                  ? { ...entry, selected: event.target.checked }
                                  : entry,
                            ),
                          })
                        }
                      />
                    </td>
                    <td className="py-2">{variant.title}</td>
                    <td>{Object.values(variant.optionValues).join(" / ")}</td>
                    <td>
                      <input
                        className="w-24 rounded border px-2 py-1"
                        value={variant.price}
                        onChange={(event) =>
                          updateProduct({
                            variants: draft.variants.map(
                              (entry, variantIndex) =>
                                variantIndex === index
                                  ? { ...entry, price: event.target.value }
                                  : entry,
                            ),
                          })
                        }
                      />
                    </td>
                    <td>
                      <input
                        className="w-24 rounded border px-2 py-1"
                        value={variant.compareAtPrice ?? ""}
                        onChange={(event) =>
                          updateProduct({
                            variants: draft.variants.map(
                              (entry, variantIndex) =>
                                variantIndex === index
                                  ? {
                                      ...entry,
                                      compareAtPrice:
                                        event.target.value || undefined,
                                    }
                                  : entry,
                            ),
                          })
                        }
                      />
                    </td>
                    <td>
                      <input
                        className="w-28 rounded border px-2 py-1"
                        value={variant.sku ?? ""}
                        onChange={(event) =>
                          updateProduct({
                            variants: draft.variants.map(
                              (entry, variantIndex) =>
                                variantIndex === index
                                  ? {
                                      ...entry,
                                      sku: event.target.value || undefined,
                                    }
                                  : entry,
                            ),
                          })
                        }
                      />
                    </td>
                    <td>
                      <input
                        className="w-28 rounded border px-2 py-1"
                        value={variant.barcode ?? ""}
                        onChange={(event) =>
                          updateProduct({
                            variants: draft.variants.map(
                              (entry, variantIndex) =>
                                variantIndex === index
                                  ? {
                                      ...entry,
                                      barcode: event.target.value || undefined,
                                    }
                                  : entry,
                            ),
                          })
                        }
                      />
                    </td>
                    <td>{variant.available ? "Yes" : "No"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {draft?.images.map((image) => (
              <button
                key={image.sourceUrl}
                onClick={() =>
                  updateProduct({
                    images: draft.images.map((entry) =>
                      entry.sourceUrl === image.sourceUrl
                        ? { ...entry, selected: !entry.selected }
                        : entry,
                    ),
                  })
                }
                className={`rounded border p-1 ${image.selected ? "border-blue-600" : "opacity-40"}`}
              >
                <img
                  src={image.sourceUrl}
                  alt={image.altText ?? ""}
                  className="h-14 w-14 object-cover"
                />
              </button>
            ))}
          </div>
          <div className="mt-3">
            <button
              onClick={saveChanges}
              disabled={!dirty}
              className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              Save changes
            </button>
          </div>
          {item.errorMessage && (
            <details className="mt-3 rounded bg-red-50 p-3 text-sm text-red-800">
              <summary>{item.errorCode}</summary>
              {item.errorMessage}
            </details>
          )}
        </div>
      </div>
    </section>
  );
}

function SizeChartPreview({ product }: { product?: NormalizedProduct | null }) {
  const chart = product?.sizeChart;
  if (!chart)
    return <Info label="Size chart preview" value="No chart found yet" />;
  if (chart.type === "table") {
    return (
      <div className="mt-3 overflow-x-auto rounded-md border p-2 text-sm">
        <div className="mb-2 font-medium">{chart.title ?? "Size chart"}</div>
        <table className="w-full">
          <thead>
            <tr>
              {chart.headers.map((header) => (
                <th key={header} className="border px-2 py-1 text-left">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {chart.rows.map((row, index) => (
              <tr key={index}>
                {row.map((cell, cellIndex) => (
                  <td
                    key={`${index}-${cellIndex}`}
                    className="border px-2 py-1"
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {chart.notes.length > 0 && (
          <p className="mt-2 text-xs text-gray-600">{chart.notes.join(" ")}</p>
        )}
      </div>
    );
  }
  return (
    <div className="mt-3 rounded-md border p-2 text-sm">
      <div className="font-medium">
        {chart.type === "image" ? "Image size chart" : "Screenshot size chart"}
      </div>
      <p className="text-xs text-gray-600">{chart.altText}</p>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span className="mt-2 inline-block rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700">
      {status}
    </span>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border p-2 text-sm">
      <div className="text-xs text-gray-500">{label}</div>
      <div>{value}</div>
    </div>
  );
}

async function loadJob(
  jobId: string,
  setJob: (job: Job) => void,
  setError: (error: string) => void,
) {
  const response = await fetch(`/api/imports/${jobId}`);
  const data = await response.json();
  if (!response.ok) {
    setError(data.error?.message ?? "Could not load job.");
    return;
  }
  setJob(data.job as Job);
}
