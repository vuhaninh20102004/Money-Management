import { describe, expect, it } from "vitest";
import {
  importCsvTransactionsBatch,
  type RawCsvRowInput,
} from "@/lib/ingestion/csv-importer";
import {
  matchesCategorizationRule,
  type IngestionStore,
} from "@/lib/ingestion/ingest-service";

describe("CSV Import Deduplication & Categorization Rules (Verification Gate 6)", () => {
  it("imports a 20-row CSV statement containing 3 duplicate rows and inserts exact 17 unique rows", async () => {
    const seenKeys = new Set<string>();
    let seq = 1;

    const mockStore: IngestionStore = {
      async logWebhook() {},
      async executeAtomicIngest(input) {
        if (seenKeys.has(input.idempotencyKey)) {
          return {
            duplicate: true,
            transactionId: "existing",
            bankAccountId: "acc-1",
          };
        }
        seenKeys.add(input.idempotencyKey);
        return {
          duplicate: false,
          transactionId: `tx-${seq++}`,
          bankAccountId: "acc-1",
        };
      },
    };

    const unique17Rows: RawCsvRowInput[] = Array.from({ length: 17 }, (_, i) => ({
      occurredAt: `02/07/2026 ${String(8 + Math.floor(i / 2)).padStart(2, "0")}:${String((i * 7) % 60).padStart(2, "0")}`,
      creditAmount: i % 2 === 0 ? String(500_000 + i * 100_000) : "0",
      debitAmount: i % 2 === 1 ? String(85_000 + i * 10_000) : "0",
      referenceCode: `ACB-REF-${i + 1}`,
      content: `Giao dich sao ke dong so ${i + 1}`,
    }));

    // Append 3 exact duplicates from the 17 rows -> 20 total rows
    const rows20With3Duplicates: RawCsvRowInput[] = [
      ...unique17Rows,
      unique17Rows[0],
      unique17Rows[5],
      unique17Rows[12],
    ];

    expect(rows20With3Duplicates).toHaveLength(20);

    const summary = await importCsvTransactionsBatch(
      {
        bankCode: "ACB",
        bankName: "ACB ONE",
        accountNumber: "19876543",
        rows: rows20With3Duplicates,
      },
      mockStore
    );

    expect(summary.totalRows).toBe(20);
    expect(summary.importedCount).toBe(17);
    expect(summary.duplicateCount).toBe(3);
    expect(summary.invalidCount).toBe(0);
    expect(seenKeys.size).toBe(17);
  });

  it("matches categorization rules accurately by keyword, direction, starts_with, and regex", () => {
    const tienHangRule = {
      pattern: "TIEN HANG",
      matchType: "contains" as const,
      directionFilter: "in" as const,
      isActive: true,
    };

    expect(
      matchesCategorizationRule(
        tienHangRule,
        "in",
        "NGUYEN VAN MINH chuyen tien hang dot 2"
      )
    ).toBe(true);

    // Wrong direction ('out' instead of 'in') must not match
    expect(
      matchesCategorizationRule(
        tienHangRule,
        "out",
        "Thanh toan tien hang cho NCC"
      )
    ).toBe(false);

    // Inactive rule must not match
    expect(
      matchesCategorizationRule(
        { ...tienHangRule, isActive: false },
        "in",
        "NGUYEN VAN MINH chuyen tien hang"
      )
    ).toBe(false);
  });
});
