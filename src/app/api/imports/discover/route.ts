import { NextResponse } from "next/server";
import { z } from "zod";
import { createImportJob } from "@/lib/import-jobs";
import { errorToMessage } from "@/lib/errors";

const schema = z.object({ sourceUrl: z.string().url() });

export async function POST(request: Request) {
  try {
    const body = schema.parse(await request.json());
    const job = await createImportJob(body.sourceUrl);
    return NextResponse.json({ jobId: job.id });
  } catch (error) {
    return NextResponse.json({ error: errorToMessage(error) }, { status: 400 });
  }
}
