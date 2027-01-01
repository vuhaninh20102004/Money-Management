import { describe, expect, it } from "vitest";
import {
  ingestEmailWebhook,
  type IngestionStore,
} from "@/lib/ingestion/ingest-service";
import type {
  NormalizedTransactionInput,
  RawEmailWebhook,
} from "@/lib/ingestion/types";

function createInMemoryIngestionStore() {
  const txByKey = new Map<
    string,
    { id: string; input: NormalizedTransactionInput }
  >();
  const logs: Array<{
    source: string;
    status: string;
    idempotencyKey?: string | null;
  }> = [];
  let accountBalance = 10_000_000n;
  let seq = 1;

  const store: IngestionStore = {
    async logWebhook(entry) {
      logs.push({
        source: entry.source,
        status: entry.status,
        idempotencyKey: entry.idempotencyKey,
      });
    },
    async executeAtomicIngest(input) {
      const existing = txByKey.get(input.idempotencyKey);
      if (existing) {
        return {
          duplicate: true,
          transactionId: existing.id,
          bankAccountId: "acc-acb-1",
        };
      }

      const id = `tx-${seq++}`;
      txByKey.set(input.idempotencyKey, { id, input });

      if (input.balanceAfterVnd !== null && input.balanceAfterVnd !== undefined) {
        accountBalance = input.balanceAfterVnd;
      } else {
        accountBalance =
          input.direction === "in"
            ? accountBalance + input.amountVnd
            : accountBalance - input.amountVnd;
      }

      return {
        duplicate: false,
        transactionId: id,
        bankAccountId: "acc-acb-1",
      };
    },
  };

  return {
    store,
    getTxCount: () => txByKey.size,
    getBalance: () => accountBalance,
    getLogs: () => logs,
  };
}

describe("Email-to-Webhook Idempotency & AI Fallback Pipeline", () => {
  it("ingests an ACB email once and marks the second identical delivery as duplicate=true without double-counting balance", async () => {
    const mem = createInMemoryIngestionStore();

    const acbEmail: RawEmailWebhook = {
      messageId: "gmail-msg-99887766",
      from: "mailalert@acb.com.vn",
      subject: "ACB - Thong bao giao dich / Transaction Alert",
      receivedAt: "2026-07-02T11:08:33+07:00",
      textBody:
        "ACB thong bao tai khoan 123456789 vua ghi co +500,000 VND luc 11:08 02/07/2026. So du kha dung: 15,200,000 VND. Noi dung: NGUYEN VAN A chuyen tien mua hang.",
    };

    const first = await ingestEmailWebhook(acbEmail, { store: mem.store });
    expect(first.success).toBe(true);
    expect(first.duplicate).toBe(false);
    expect(first.bank).toBe("ACB");
    expect(first.transactionId).toBe("tx-1");
    expect(mem.getTxCount()).toBe(1);
    expect(mem.getBalance()).toBe(15_200_000n);

    // Deliver the exact same email a second time (e.g. Apps Script retry)
    const second = await ingestEmailWebhook(acbEmail, { store: mem.store });
    expect(second.success).toBe(true);
    expect(second.duplicate).toBe(true);
    expect(second.transactionId).toBe("tx-1");
    expect(mem.getTxCount()).toBe(1);
    expect(mem.getBalance()).toBe(15_200_000n);

    expect(mem.getLogs().map((l) => l.status)).toEqual([
      "processed",
      "duplicate",
    ]);
  });

  it("deduplicates emails even when messageId is missing via SHA-256 content hash fallback", async () => {
    const mem = createInMemoryIngestionStore();

    const emailNoMsgId: RawEmailWebhook = {
      messageId: null,
      from: "mailalert@acb.com.vn",
      textBody:
        "ACB thong bao tai khoan 19876543 vua ghi no -200,000 VND luc 16:20 02/07/2026. So du kha dung: 9,800,000 VND. Noi dung: Thanh toan Grab.",
    };

    const r1 = await ingestEmailWebhook(emailNoMsgId, { store: mem.store });
    const r2 = await ingestEmailWebhook(emailNoMsgId, { store: mem.store });

    expect(r1.duplicate).toBe(false);
    expect(r2.duplicate).toBe(true);
    expect(mem.getTxCount()).toBe(1);
  });

  it("falls back to AI structured parser when bank email template changes unexpectedly", async () => {
    const mem = createInMemoryIngestionStore();

    const unusualEmail: RawEmailWebhook = {
      messageId: "unusual-format-001",
      from: "alert@newbank.com.vn",
      textBody: "NewBank custom wording: +1,000,000 VND received from TRAN VAN B",
    };

    const res = await ingestEmailWebhook(unusualEmail, {
      store: mem.store,
      fallbackParser: async () => ({
        bankCode: "NEWBANK",
        bankName: "NewBank",
        accountNumber: "99998888",
        direction: "in",
        amountVnd: 1_000_000n,
        balanceAfterVnd: null,
        occurredAt: new Date("2026-07-02T05:00:00.000Z"),
        rawContent: "TRAN VAN B chuyen khoan",
        referenceCode: null,
      }),
    });

    expect(res.success).toBe(true);
    expect(res.duplicate).toBe(false);
    expect(res.usedAiFallback).toBe(true);
    expect(res.bank).toBe("NEWBANK");
    expect(mem.getBalance()).toBe(11_000_000n);
    expect(mem.getLogs()[0]?.status).toBe("ai_fallback");
  });
});
