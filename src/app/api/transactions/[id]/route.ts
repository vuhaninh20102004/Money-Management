import { eq, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { counterparties, transactions } from "@/db/schema";
import { requireApiOwnerAuth } from "@/lib/auth";
import { normalizeCounterpartyKey } from "@/lib/ingestion/vn-content-parser";

const patchTransactionSchema = z.object({
  categoryId: z.string().uuid().nullable().optional(),
  personalNote: z.string().max(1000).nullable().optional(),
  cleanContent: z.string().max(500).nullable().optional(),
  isInternalTransfer: z.boolean().optional(),
  isExcluded: z.boolean().optional(),
  aliasName: z.string().trim().min(1).max(120).optional(),
  applyAliasToAllSameSender: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authError = await requireApiOwnerAuth();
  if (authError) return authError;

  try {
    const { id } = await context.params;
    const rawBody = await request.json();
    const parsed = patchTransactionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dữ liệu cập nhật không hợp lệ.", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const db = getDb();
    const [existingTx] = await db
      .select()
      .from(transactions)
      .where(eq(transactions.id, id))
      .limit(1);

    if (!existingTx) {
      return NextResponse.json(
        { error: "Không tìm thấy giao dịch." },
        { status: 404 }
      );
    }

    const patch = parsed.data;
    let resolvedCounterpartyId = existingTx.counterpartyId;

    // Handle Alias creation / update
    if (patch.aliasName) {
      const baseKeySource =
        existingTx.counterpartyRaw || patch.aliasName;
      const normKey = normalizeCounterpartyKey(baseKeySource);

      if (existingTx.counterpartyId) {
        await db
          .update(counterparties)
          .set({
            displayName: patch.aliasName,
            ...(patch.categoryId !== undefined
              ? { defaultCategoryId: patch.categoryId }
              : {}),
          })
          .where(eq(counterparties.id, existingTx.counterpartyId));
      } else if (normKey) {
        const [upsertedCp] = await db
          .insert(counterparties)
          .values({
            displayName: patch.aliasName,
            normalizedKey: normKey,
            defaultCategoryId:
              patch.categoryId !== undefined
                ? patch.categoryId
                : existingTx.categoryId,
          })
          .onConflictDoUpdate({
            target: counterparties.normalizedKey,
            set: {
              displayName: patch.aliasName,
              ...(patch.categoryId !== undefined
                ? { defaultCategoryId: patch.categoryId }
                : {}),
            },
          })
          .returning();

        if (upsertedCp) {
          resolvedCounterpartyId = upsertedCp.id;
        }
      }

      // Optionally apply this counterparty (and optional category) to all transactions from the same raw sender
      if (
        patch.applyAliasToAllSameSender &&
        resolvedCounterpartyId &&
        existingTx.counterpartyRaw
      ) {
        await db
          .update(transactions)
          .set({
            counterpartyId: resolvedCounterpartyId,
            ...(patch.categoryId !== undefined
              ? { categoryId: patch.categoryId }
              : {}),
          })
          .where(
            or(
              eq(transactions.counterpartyRaw, existingTx.counterpartyRaw),
              ...(existingTx.counterpartyId
                ? [eq(transactions.counterpartyId, existingTx.counterpartyId)]
                : [])
            )
          );
      }
    }

    const updateFields: Partial<typeof transactions.$inferInsert> = {};
    if (patch.categoryId !== undefined) updateFields.categoryId = patch.categoryId;
    if (patch.personalNote !== undefined)
      updateFields.personalNote = patch.personalNote;
    if (patch.cleanContent !== undefined)
      updateFields.cleanContent = patch.cleanContent;
    if (patch.isInternalTransfer !== undefined)
      updateFields.isInternalTransfer = patch.isInternalTransfer;
    if (patch.isExcluded !== undefined) updateFields.isExcluded = patch.isExcluded;
    if (resolvedCounterpartyId !== existingTx.counterpartyId) {
      updateFields.counterpartyId = resolvedCounterpartyId;
    }

    if (Object.keys(updateFields).length > 0) {
      await db
        .update(transactions)
        .set(updateFields)
        .where(eq(transactions.id, id));
    }

    return NextResponse.json({
      success: true,
      id,
      counterpartyId: resolvedCounterpartyId,
    });
  } catch (err) {
    console.error("[PATCH /api/transactions/[id]] Error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Lỗi khi cập nhật giao dịch.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authError = await requireApiOwnerAuth();
  if (authError) return authError;

  try {
    const { id } = await context.params;
    const db = getDb();
    await db.delete(transactions).where(eq(transactions.id, id));
    return NextResponse.json({ success: true, id });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Lỗi khi xóa giao dịch.",
      },
      { status: 500 }
    );
  }
}
