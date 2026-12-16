import fs from "node:fs/promises";
import { NextResponse } from "next/server";
import { BRAND_CONFIG } from "@/config/brand";
import { prisma } from "@/lib/db";
import { getStorageRoot } from "@/lib/security/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    const storageRoot = getStorageRoot();
    await fs.mkdir(storageRoot, { recursive: true });
    await fs.access(storageRoot);

    return NextResponse.json(
      {
        status: "ok",
        product: BRAND_CONFIG.productName,
        version: BRAND_CONFIG.version,
        database: "connected",
        storage: "ready",
        timestamp: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("[HealthCheck] Failure:", err);
    return NextResponse.json(
      {
        status: "error",
        product: BRAND_CONFIG.productName,
        version: BRAND_CONFIG.version,
        database: "unavailable",
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}
