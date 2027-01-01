import { NextResponse } from "next/server";
import {
  EnvConfigurationError,
  getEmailWebhookSecret,
} from "@/lib/env";
import { ingestEmailWebhook } from "@/lib/ingestion/ingest-service";
import { rawEmailWebhookSchema } from "@/lib/ingestion/types";
import { verifySecretTimingSafe } from "@/lib/security";

export async function POST(request: Request) {
  try {
    // 1. Verify timing-safe x-webhook-secret header
    const providedSecret = request.headers.get("x-webhook-secret");
    const expectedSecret = getEmailWebhookSecret();

    if (!verifySecretTimingSafe(providedSecret, expectedSecret)) {
      return NextResponse.json(
        {
          success: false,
          error: "Unauthorized: Sai hoặc thiếu header x-webhook-secret.",
        },
        { status: 401 }
      );
    }

    // 2. Parse & validate JSON payload with Zod
    let rawJson: unknown;
    try {
      rawJson = await request.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: "Bad Request: Body không phải JSON hợp lệ.",
        },
        { status: 400 }
      );
    }

    const parsedBody = rawEmailWebhookSchema.safeParse(rawJson);
    if (!parsedBody.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Payload không đúng định dạng RawEmailWebhook.",
          issues: parsedBody.error.issues,
        },
        { status: 400 }
      );
    }

    // 3. Run atomic Email-to-Webhook ingestion pipeline
    const result = await ingestEmailWebhook(parsedBody.data);

    // Always return HTTP 200 on success OR duplicate so Google Apps Script marks message Synced
    return NextResponse.json(
      {
        success: true,
        duplicate: result.duplicate,
        bank: result.bank,
        transactionId: result.transactionId,
        ...(result.usedAiFallback ? { usedAiFallback: true } : {}),
        ...(result.ignoredReason ? { ignoredReason: result.ignoredReason } : {}),
      },
      { status: 200 }
    );
  } catch (err) {
    if (err instanceof EnvConfigurationError) {
      return NextResponse.json(
        {
          success: false,
          error: err.message,
          missingVars: err.missingVars,
        },
        { status: 503 }
      );
    }

    console.error("[Webhook /api/webhooks/email] Unexpected error:", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "Lỗi máy chủ khi xử lý email biến động số dư.",
      },
      { status: 500 }
    );
  }
}
