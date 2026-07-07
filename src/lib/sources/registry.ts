import { AppError } from "../errors";
import { LitlookzAdapter } from "./litlookz-adapter";
import type { SourceAdapter } from "./types";

export const sourceAdapters: SourceAdapter[] = [new LitlookzAdapter()];

export function resolveSourceAdapter(input: string | URL): SourceAdapter {
  const url = typeof input === "string" ? new URL(input) : input;
  const adapter = sourceAdapters.find((candidate) => candidate.canHandle(url));
  if (!adapter)
    throw new AppError(
      "UNSUPPORTED_URL",
      "No source adapter supports this URL.",
      true,
    );
  return adapter;
}

export function parseSourceUrlWithAdapter(input: string) {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new AppError(
      "UNSUPPORTED_URL",
      "Enter a valid product or collection URL.",
      true,
    );
  }
  return resolveSourceAdapter(url).parseUrl(url);
}
