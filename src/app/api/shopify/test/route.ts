import { NextResponse } from "next/server";
import { testShopifyConnection } from "@/lib/shopify/client";
import { errorToMessage } from "@/lib/errors";

export async function POST() {
  try {
    const shop = await testShopifyConnection();
    return NextResponse.json({ ok: true, shop });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: errorToMessage(error) },
      { status: 400 },
    );
  }
}
