import { NextResponse } from "next/server";
import { z } from "zod";
import { getImportJob } from "@/lib/import-jobs";
import { prisma } from "@/lib/prisma";
import { errorToMessage } from "@/lib/errors";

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

const patchSchema = z.object({
  destinationCollectionTitle: z.string().trim().min(1).max(120),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ jobId: string }> },
) {
  try {
    const { jobId } = await params;
    const body = patchSchema.parse(await request.json());
    const job = await prisma.importJob.update({
      where: { id: jobId },
      data: { destinationCollectionTitle: body.destinationCollectionTitle },
    });
    return NextResponse.json({ job });
  } catch (error) {
    return NextResponse.json({ error: errorToMessage(error) }, { status: 400 });
  }
}
