import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { normalizedProductSchema } from "@/lib/types";
import { errorToMessage } from "@/lib/errors";

const patchSchema = z
  .object({
    selected: z.boolean().optional(),
    editedProductJson: normalizedProductSchema.optional(),
  })
  .refine(
    (value) =>
      value.selected !== undefined || value.editedProductJson !== undefined,
    "No supported fields were provided.",
  );

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ jobId: string; itemId: string }> },
) {
  try {
    const { jobId, itemId } = await params;
    const body = patchSchema.parse(await request.json());
    const existing = await prisma.importItem.findFirst({
      where: { id: itemId, importJobId: jobId },
    });
    if (!existing)
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Import item not found." } },
        { status: 404 },
      );
    const item = await prisma.importItem.update({
      where: { id: itemId },
      data: {
        selected: body.selected,
        editedProductJson: body.editedProductJson,
      },
    });
    return NextResponse.json({ item });
  } catch (error) {
    return NextResponse.json({ error: errorToMessage(error) }, { status: 400 });
  }
}
