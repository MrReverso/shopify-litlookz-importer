import { describe, expect, it } from "vitest";

const allowedTransitions: Record<string, string[]> = {
  QUEUED: ["EXTRACTING", "SKIPPED"],
  EXTRACTING: ["EXTRACTING_SIZE_CHART", "FAILED", "QUEUED"],
  EXTRACTING_SIZE_CHART: ["READY_FOR_REVIEW", "FAILED", "QUEUED"],
  READY_FOR_REVIEW: ["READY_FOR_IMPORT", "SKIPPED"],
  READY_FOR_IMPORT: ["IMPORTING"],
  IMPORTING: ["COMPLETED", "FAILED", "SKIPPED", "QUEUED"],
};

describe("import status transitions", () => {
  it("keeps review before import", () => {
    expect(allowedTransitions.READY_FOR_REVIEW).toContain("READY_FOR_IMPORT");
    expect(allowedTransitions.EXTRACTING).not.toContain("IMPORTING");
  });
});
