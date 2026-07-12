import { NextResponse } from "next/server";
import {
  applyCatalogPriceAction,
  bulkCatalogActionSchema,
} from "@/lib/catalog-actions";
import { errorToMessage } from "@/lib/errors";
import { prisma } from "@/lib/prisma";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ jobId: string }> },
) {
  try {
    const { jobId } = await params;
    const action = bulkCatalogActionSchema.parse(await request.json());

    if (action.action === "select") {
      const result = await prisma.importItem.updateMany({
        where: {
          importJobId: jobId,
          status: {
            in: ["QUEUED", "READY_FOR_REVIEW", "FAILED", "SKIPPED"],
          },
        },
        data: { selected: action.selected },
      });
      return NextResponse.json({ updated: result.count });
    }

    const items = await prisma.importItem.findMany({
      where: {
        importJobId: jobId,
        selected: true,
        status: "READY_FOR_REVIEW",
      },
      select: {
        id: true,
        normalizedProductJson: true,
        editedProductJson: true,
      },
    });
    const updates = items.map((item) => ({
      id: item.id,
      product: applyCatalogPriceAction(
        item.editedProductJson ?? item.normalizedProductJson,
        action,
      ),
    }));

    await prisma.$transaction(
      updates.map((update) =>
        prisma.importItem.update({
          where: { id: update.id },
          data: { editedProductJson: update.product },
        }),
      ),
    );
    return NextResponse.json({ updated: updates.length });
  } catch (error) {
    return NextResponse.json({ error: errorToMessage(error) }, { status: 400 });
  }
}
