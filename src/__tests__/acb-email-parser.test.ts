import { describe, expect, it } from "vitest";
import { acbEmailParser } from "@/lib/ingestion/email-parsers/acb-parser";
import {
  buildEmailIdempotencyKey,
  parseBankEmailWithRegistry,
} from "@/lib/ingestion/email-parsers/registry";
import type { RawEmailWebhook } from "@/lib/ingestion/types";

describe("ACB ONE Email Parser & Registry (mailalert@acb.com.vn)", () => {
  it("routes mailalert@acb.com.vn through registry and parses unaccented credit alert", () => {
    const payload: RawEmailWebhook = {
      messageId: "190a7b3c4d5e6f78",
      from: "mailalert@acb.com.vn",
      subject: "ACB - Thong bao giao dich / Transaction Alert",
      receivedAt: "2026-07-02T11:08:33+07:00",
      textBody:
        "ACB thong bao tai khoan 123456789 vua ghi co +500,000 VND luc 11:08 02/07/2026. So du kha dung: 15,200,000 VND. Noi dung: NGUYEN VAN A chuyen tien mua hang.",
      htmlBody: null,
    };

    const { parser, parsed } = parseBankEmailWithRegistry(payload);
    expect(parser?.bankCode).toBe("ACB");
    expect(parsed).not.toBeNull();
    expect(parsed!.bankCode).toBe("ACB");
    expect(parsed!.bankName).toBe("ACB ONE");
    expect(parsed!.accountNumber).toBe("123456789");
    expect(parsed!.direction).toBe("in");
    expect(parsed!.amountVnd).toBe(500_000n);
    expect(parsed!.balanceAfterVnd).toBe(15_200_000n);
    expect(parsed!.rawContent).toBe("NGUYEN VAN A chuyen tien mua hang");
    // 11:08 UTC+7 == 04:08 UTC
    expect(parsed!.occurredAt.toISOString()).toBe("2026-07-02T04:08:00.000Z");

    const idempotencyKey = buildEmailIdempotencyKey(payload, parsed!);
    expect(idempotencyKey).toBe("email:190a7b3c4d5e6f78");
  });

  it("parses accented debit alert with .00 decimals and display sender format", () => {
    const payload: RawEmailWebhook = {
      messageId: "190a7b3c99999999",
      from: '"ACB MailAlert" <MAILALERT@ACB.COM.VN>',
      subject: "ACB - Thông báo biến động số dư",
      receivedAt: "2026-08-15T14:35:20+07:00",
      textBody:
        "ACB thông báo tài khoản 16889988 đã ghi nợ -1,250,000.00 VND lúc 14:35:12 15/08/2026. Số dư khả dụng: 42,850,000.00 VND. Nội dung: GD QR NAPAS 247 FT26227123456 HIGHLANDS COFFEE.",
      htmlBody: null,
    };

    const parsed = acbEmailParser.parse(payload);
    expect(parsed).not.toBeNull();
    expect(parsed!.accountNumber).toBe("16889988");
    expect(parsed!.direction).toBe("out");
    expect(parsed!.amountVnd).toBe(1_250_000n);
    expect(parsed!.balanceAfterVnd).toBe(42_850_000n);
    expect(parsed!.occurredAt.toISOString()).toBe("2026-08-15T07:35:12.000Z");
    expect(parsed!.rawContent).toBe(
      "GD QR NAPAS 247 FT26227123456 HIGHLANDS COFFEE"
    );
  });

  it("parses bilingual HTML table email when textBody is null", () => {
    const payload: RawEmailWebhook = {
      messageId: null,
      from: "ACB <mailalert@acb.com.vn>",
      subject: "ACB - Thong bao giao dich / Transaction Alert",
      receivedAt: "2026-07-02T09:16:00+07:00",
      textBody: null,
      htmlBody: `
        <html>
          <body>
            <p>Kính gửi Quý khách / Dear Customer,</p>
            <table>
              <tr><td>Tài khoản / Account</td><td>19876543</td></tr>
              <tr><td>Loại giao dịch / Transaction type</td><td>Ghi có / Credit</td></tr>
              <tr><td>Số tiền / Amount</td><td>2,450,000.00 VND</td></tr>
              <tr><td>Thời gian / Date time</td><td>02/07/2026 09:15:44</td></tr>
              <tr><td>Số dư khả dụng / Available balance</td><td>68,450,000.00 VND</td></tr>
              <tr><td>Mã giao dịch / Reference</td><td>ACB2026070299182</td></tr>
              <tr><td>Nội dung / Description</td><td>MBVCB.6829104211.091234.TRAN THI MINH chuyen khoan tien hang T7</td></tr>
            </table>
            <p>Lưu ý: Đây là email tự động từ ACB.</p>
          </body>
        </html>
      `,
    };

    const parsed = acbEmailParser.parse(payload);
    expect(parsed).not.toBeNull();
    expect(parsed!.accountNumber).toBe("19876543");
    expect(parsed!.direction).toBe("in");
    expect(parsed!.amountVnd).toBe(2_450_000n);
    expect(parsed!.balanceAfterVnd).toBe(68_450_000n);
    expect(parsed!.referenceCode).toBe("ACB2026070299182");
    expect(parsed!.rawContent).toBe(
      "MBVCB.6829104211.091234.TRAN THI MINH chuyen khoan tien hang T7"
    );

    // Fallback hash idempotency key when messageId is absent
    const fallbackKey = buildEmailIdempotencyKey(payload, parsed!);
    expect(fallbackKey).toMatch(/^email:[a-f0-9]{64}$/);
  });

  it("parses Vietnamese dot-formatted debit email", () => {
    const payload: RawEmailWebhook = {
      messageId: "acb-dot-format-1",
      from: "mailalert@acb.com.vn",
      subject: "Thong bao giao dich",
      receivedAt: "2026-07-02T12:30:00+07:00",
      textBody:
        "Tai khoan 19876543 ghi no -85.000 VND ngay 02/07/2026 12:30. So du: 68.365.000 VND. ND: Thanh toan dich vu GrabFood GD 998172.",
      htmlBody: null,
    };

    const parsed = acbEmailParser.parse(payload);
    expect(parsed).not.toBeNull();
    expect(parsed!.direction).toBe("out");
    expect(parsed!.amountVnd).toBe(85_000n);
    expect(parsed!.balanceAfterVnd).toBe(68_365_000n);
    expect(parsed!.rawContent).toBe("Thanh toan dich vu GrabFood GD 998172");
  });

  it("parses real-world Gmail ACB-Dich vu bao so du tu dong email with bold asterisks", () => {
    const payload: RawEmailWebhook = {
      messageId: "1a2d68ed8b8caaf8",
      from: "<mailalert@acb.com.vn>",
      subject: "ACB-Dich vu bao so du tu dong",
      receivedAt: "2027-01-02T13:20:10.000Z",
      textBody: [
        "Kính gửi Quý khách hàng.",
        "",
        "ACB trân trọng thông báo tài khoản *43218037* của Quý khách đã thay đổi số",
        "dư như sau:",
        "Số dư mới của tài khoản trên là: *21,507,928.00 VND* tính đến *02/01/2027*.",
        "Giao dịch mới nhất:Ghi có *+10,000.00 VND*.",
        "Nội dung giao dịch: *VU XUAN THUY CHUYEN TIEN GD 7002MSCBS2AGXQFK",
        "020127-20:17:14*.",
        "",
        "Cảm ơn Quý khách hàng đã sử dụng Sản phẩm/ Dịch vụ của ACB.",
        "Trân trọng.",
        "------------------------------------------------------------------",
        "Dear Customers,",
        "Updated account balance: *21,507,928.00 VND* up to *02/01/2027*.",
        "Latest transaction: Credit *+10,000.00 VND*.",
        "Content: *VU XUAN THUY CHUYEN TIEN GD 7002MSCBS2AGXQFK 020127-20:17:14*.",
      ].join("\n"),
      htmlBody: null,
    };

    const { parser, parsed } = parseBankEmailWithRegistry(payload);
    expect(parser?.bankCode).toBe("ACB");
    expect(parsed).not.toBeNull();
    expect(parsed!.accountNumber).toBe("43218037");
    expect(parsed!.direction).toBe("in");
    expect(parsed!.amountVnd).toBe(10_000n);
    expect(parsed!.balanceAfterVnd).toBe(21_507_928n);
    expect(parsed!.referenceCode).toBe("7002MSCBS2AGXQFK");
    expect(parsed!.rawContent).toBe(
      "VU XUAN THUY CHUYEN TIEN GD 7002MSCBS2AGXQFK 020127-20:17:14"
    );
    // 20:17:14 UTC+7 == 13:17:14 UTC
    expect(parsed!.occurredAt.toISOString()).toBe("2027-01-02T13:17:14.000Z");
  });

  it("returns null for non-transaction OTP or promotional ACB emails", () => {
    const otpPayload: RawEmailWebhook = {
      messageId: "otp-123",
      from: "mailalert@acb.com.vn",
      subject: "ACB - Ma xac thuc OTP",
      textBody:
        "Ma OTP giao dich ACB ONE cua Quy khach la 482910. Hieu luc trong 2 phut. Tuyet doi khong cung cap cho bat ky ai.",
    };

    expect(acbEmailParser.parse(otpPayload)).toBeNull();
  });

  it("does not match unrelated bank senders in acbEmailParser.canHandle", () => {
    const otherBank: RawEmailWebhook = {
      from: "no-reply@vcb.com.vn",
      textBody: "VCB thong bao +100,000 VND",
    };
    expect(acbEmailParser.canHandle(otherBank)).toBe(false);
    expect(parseBankEmailWithRegistry(otherBank).parser).toBeNull();
  });
});
