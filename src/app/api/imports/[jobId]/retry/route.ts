import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ jobId: string }> },
) {
  const { jobId } = await params;
  await prisma.importItem.updateMany({
    where: { importJobId: jobId, status: "FAILED" },
    data: {
      status: "QUEUED",
      errorCode: null,
      errorMessage: null,
      retryAfter: null,
    },
  });
  return NextResponse.json({ ok: true });
}
