"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { addMoney, multiplyMoney, roundTo99 } from "@/lib/money";
import type { NormalizedProduct } from "@/lib/types";

type ImportItem = {
  id: string;
  sourceUrl: string;
  selected: boolean;
  status: string;
  extractionStatus: string | null;
  normalizedProductJson: NormalizedProduct | null;
  editedProductJson: NormalizedProduct | null;
  errorCode: string | null;
  errorMessage: string | null;
};

type Job = {
  id: string;
  sourceUrl: string;
  sourceType: string;
  status: string;
  totalItems: number;
  createdAt: string;
  updatedAt: string;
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
  const [priceMultiplier, setPriceMultiplier] = useState("1");
  const [priceAdd, setPriceAdd] = useState("0.00");
  const [compareMultiplier, setCompareMultiplier] = useState("1.4");

  useEffect(() => {
    params.then((value) => setJobId(value.jobId));
  }, [params]);

  useEffect(() => {
    if (!jobId) return;
    void loadJob(jobId, setJob, setError);
  }, [jobId]);

  useEffect(() => {
    if (!job) return;
    const raw = localStorage.getItem("recent-import-jobs");
    const existing = raw ? (JSON.parse(raw) as Job[]) : [];
    const next = [
      job,
      ...existing.filter((entry) => entry.id !== job.id),
    ].slice(0, 8);
    localStorage.setItem("recent-import-jobs", JSON.stringify(next));
  }, [job]);

  const item = job?.items[0];
  const product =
    item?.editedProductJson ?? item?.normalizedProductJson ?? null;
  const selectedImages = useMemo(
    () => product?.images.filter((image) => image.selected).length ?? 0,
    [product],
  );

  async function patchItem(
    patch: Partial<ImportItem> & { editedProductJson?: NormalizedProduct },
  ) {
    if (!jobId || !item) return;
    const response = await fetch(`/api/imports/${jobId}/items/${item.id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
    if (!response.ok)
      setError((await response.json()).error?.message ?? "Update failed.");
    await loadJob(jobId, setJob, setError);
  }

  function updateProduct(patch: Partial<NormalizedProduct>) {
    if (!product) return;
    void patchItem({ editedProductJson: { ...product, ...patch } });
  }

  function editVariantPrice(
    kind: "multiply" | "add" | "round99" | "compare" | "clearCompare",
  ) {
    if (!product) return;
    const next: NormalizedProduct = {
      ...product,
      variants: product.variants.map((variant) => {
        const price =
          kind === "multiply"
            ? multiplyMoney(variant.price, priceMultiplier)
            : kind === "add"
              ? addMoney(variant.price, priceAdd)
              : kind === "round99"
                ? roundTo99(variant.price)
                : variant.price;

        return {
          ...variant,
          price,
          compareAtPrice:
            kind === "compare"
              ? multiplyMoney(price, compareMultiplier)
              : kind === "clearCompare"
                ? undefined
                : variant.compareAtPrice,
        };
      }),
    };
    void patchItem({ editedProductJson: next });
  }

  if (!job) return <main className="p-8">Loading import preview...</main>;

  return (
    <main className="mx-auto max-w-7xl px-4 py-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link className="text-sm text-blue-700" href="/">
            Back
          </Link>
          <h1 className="text-2xl font-semibold">Product preview</h1>
          <p className="max-w-3xl break-all text-sm text-gray-600">
            {job.sourceUrl}
          </p>
        </div>
        <span className="rounded-full bg-white px-3 py-2 text-sm font-medium shadow-sm">
          {job.status}
        </span>
      </div>

      {error && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {!product && (
        <section className="rounded-lg bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold">Extraction failed</h2>
          <p className="mt-2 text-sm text-gray-600">
            {item?.errorMessage ?? "No product data is available for this job."}
          </p>
        </section>
      )}

      {product && (
        <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
          <aside className="rounded-lg bg-white p-4 shadow-sm">
            {product.featuredImageUrl ? (
              <img
                src={product.featuredImageUrl}
                alt=""
                className="aspect-square w-full rounded-md object-cover"
              />
            ) : (
              <div className="aspect-square rounded-md bg-gray-100" />
            )}
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <Info
                label="Images selected"
                value={`${selectedImages}/${product.images.length}`}
              />
              <Info label="Variants" value={String(product.variants.length)} />
              <Info label="Options" value={String(product.options.length)} />
              <Info
                label="Source ID"
                value={product.sourceProductId ?? "None"}
              />
            </div>
            <p className="mt-4 break-all text-xs text-gray-500">
              {product.sourceUrl}
            </p>
          </aside>

          <section className="rounded-lg bg-white p-4 shadow-sm">
            <div className="grid gap-3 md:grid-cols-2">
              <label className="text-sm font-medium">
                Title
                <input
                  value={product.title}
                  onChange={(event) =>
                    updateProduct({ title: event.target.value })
                  }
                  className="mt-1 w-full rounded border px-2 py-2"
                />
              </label>
              <label className="text-sm font-medium">
                Vendor
                <input
                  value={product.vendor ?? ""}
                  onChange={(event) =>
                    updateProduct({ vendor: event.target.value })
                  }
                  className="mt-1 w-full rounded border px-2 py-2"
                />
              </label>
              <label className="text-sm font-medium">
                Product type
                <input
                  value={product.productType ?? ""}
                  onChange={(event) =>
                    updateProduct({ productType: event.target.value })
                  }
                  className="mt-1 w-full rounded border px-2 py-2"
                />
              </label>
              <label className="text-sm font-medium">
                Tags
                <input
                  value={product.tags.join(", ")}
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
              Description HTML
              <textarea
                value={product.descriptionHtml}
                onChange={(event) =>
                  updateProduct({ descriptionHtml: event.target.value })
                }
                className="mt-1 h-28 w-full rounded border px-2 py-2 font-mono text-xs"
              />
            </label>

            <div className="mt-4 rounded-md border p-3">
              <h2 className="font-semibold">Price tools</h2>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <input
                  value={priceMultiplier}
                  onChange={(event) => setPriceMultiplier(event.target.value)}
                  className="w-20 rounded border px-2 py-2 text-sm"
                  aria-label="Price multiplier"
                />
                <button
                  onClick={() => editVariantPrice("multiply")}
                  className="rounded border px-3 py-2 text-sm"
                >
                  Multiply
                </button>
                <input
                  value={priceAdd}
                  onChange={(event) => setPriceAdd(event.target.value)}
                  className="w-24 rounded border px-2 py-2 text-sm"
                  aria-label="Price add amount"
                />
                <button
                  onClick={() => editVariantPrice("add")}
                  className="rounded border px-3 py-2 text-sm"
                >
                  Add
                </button>
                <button
                  onClick={() => editVariantPrice("round99")}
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
                  onClick={() => editVariantPrice("compare")}
                  className="rounded border px-3 py-2 text-sm"
                >
                  Set compare-at
                </button>
                <button
                  onClick={() => editVariantPrice("clearCompare")}
                  className="rounded border px-3 py-2 text-sm"
                >
                  Clear compare-at
                </button>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b text-gray-500">
                  <tr>
                    <th className="py-2">Variant</th>
                    <th>Options</th>
                    <th>SKU</th>
                    <th>Price</th>
                    <th>Compare-at</th>
                    <th>Available</th>
                  </tr>
                </thead>
                <tbody>
                  {product.variants.map((variant, index) => (
                    <tr
                      key={`${variant.sourceVariantId ?? variant.title}-${index}`}
                      className="border-b"
                    >
                      <td className="py-2">{variant.title}</td>
                      <td>
                        {Object.values(variant.optionValues).join(" / ") ||
                          "Default"}
                      </td>
                      <td>{variant.sku ?? ""}</td>
                      <td>{variant.price}</td>
                      <td>{variant.compareAtPrice ?? ""}</td>
                      <td>{variant.available ? "Yes" : "No"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4">
              <h2 className="font-semibold">Images</h2>
              <div className="mt-2 flex flex-wrap gap-2">
                {product.images.map((image) => (
                  <button
                    key={image.sourceUrl}
                    onClick={() =>
                      updateProduct({
                        images: product.images.map((entry) =>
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
                      className="h-16 w-16 object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border p-2">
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
