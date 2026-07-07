import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { errorToMessage } from "@/lib/errors";

const schema = z.object({ permissionConfirmed: z.literal(true) });

export async function POST(
  request: Request,
  { params }: { params: Promise<{ jobId: string }> },
) {
  try {
    const { jobId } = await params;
    schema.parse(await request.json());
    await prisma.importItem.updateMany({
      where: { importJobId: jobId, selected: true, status: "READY_FOR_REVIEW" },
      data: { status: "READY_FOR_IMPORT", errorCode: null, errorMessage: null },
    });
    await prisma.importItem.updateMany({
      where: { importJobId: jobId, selected: false },
      data: { status: "SKIPPED" },
    });
    await prisma.importJob.update({
      where: { id: jobId },
      data: { status: "IMPORTING" },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: errorToMessage(error) }, { status: 400 });
  }
}
