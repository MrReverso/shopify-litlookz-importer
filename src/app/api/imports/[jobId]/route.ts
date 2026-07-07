import { NextResponse } from "next/server";
import { getImportJob } from "@/lib/import-jobs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ jobId: string }> },
) {
  const { jobId } = await params;
  const job = await getImportJob(jobId);
  if (!job)
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Import job not found." } },
      { status: 404 },
    );
  return NextResponse.json({ job });
}
