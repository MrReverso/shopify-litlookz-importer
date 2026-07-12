import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ jobId: string }> },
) {
  const { jobId } = await params;
  const failed = await prisma.importItem.findMany({
    where: { importJobId: jobId, status: "FAILED" },
    select: { id: true, importStatus: true },
  });
  await prisma.$transaction(
    failed.map((item) =>
      prisma.importItem.update({
        where: { id: item.id },
        data: {
          status:
            item.importStatus === "FAILED_DURING_IMPORT"
              ? "READY_FOR_IMPORT"
              : "QUEUED",
          importStatus: null,
          errorCode: null,
          errorMessage: null,
          retryCount: 0,
          retryAfter: null,
        },
      }),
    ),
  );
  return NextResponse.json({ ok: true, retried: failed.length });
}
