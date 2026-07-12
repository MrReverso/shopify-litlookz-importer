import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AppError, errorToMessage } from "@/lib/errors";
import { requireShopifyEnv } from "@/lib/env";
import { normalizedProductSchema } from "@/lib/types";

const schema = z.object({ permissionConfirmed: z.literal(true) });

export async function POST(
  request: Request,
  { params }: { params: Promise<{ jobId: string }> },
) {
  try {
    const { jobId } = await params;
    schema.parse(await request.json());
    requireShopifyEnv();
    const selected = await prisma.importItem.findMany({
      where: {
        importJobId: jobId,
        selected: true,
        status: "READY_FOR_REVIEW",
      },
      select: {
        status: true,
        editedProductJson: true,
        normalizedProductJson: true,
      },
    });
    if (selected.length === 0)
      throw new AppError(
        "NO_PRODUCTS_SELECTED",
        "Select at least one product to import.",
        true,
      );
    selected.forEach((item) =>
      normalizedProductSchema.parse(
        item.editedProductJson ?? item.normalizedProductJson,
      ),
    );
    await prisma.importItem.updateMany({
      where: { importJobId: jobId, selected: true, status: "READY_FOR_REVIEW" },
      data: { status: "READY_FOR_IMPORT", errorCode: null, errorMessage: null },
    });
    await prisma.importItem.updateMany({
      where: {
        importJobId: jobId,
        selected: false,
        status: "READY_FOR_REVIEW",
      },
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
