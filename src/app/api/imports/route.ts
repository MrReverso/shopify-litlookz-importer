import { NextResponse } from "next/server";
import { errorToMessage } from "@/lib/errors";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const jobs = await prisma.importJob.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        sourceUrl: true,
        sourceType: true,
        sourceCollectionTitle: true,
        status: true,
        totalItems: true,
        completedItems: true,
        failedItems: true,
        skippedItems: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({ jobs });
  } catch (error) {
    return NextResponse.json(
      { error: errorToMessage(error) },
      { status: 500 },
    );
  }
}
