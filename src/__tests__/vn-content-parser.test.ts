import { describe, expect, it } from "vitest";
import { parseVnTransferContent } from "@/lib/ingestion/vn-content-parser";
import { formatVnd, parseVndToBigInt } from "@/lib/money";

describe("Vietnamese Bank Transfer Content Parser (15+ real-world templates)", () => {
  const cases: Array<{
    name: string;
    raw: string;
    expectedSender: string | null;
    expectedCleanContains: string;
  }> = [
    {
      name: "1. MBVCB NAPAS incoming with .CT tu ... suffix",
      raw: "MBVCB.6829104211.091234.NGUYEN VAN A chuyen tien mua hang.CT tu 0123456789 NGUYEN VAN A toi 19876543 ACB",
      expectedSender: "NGUYEN VAN A",
      expectedCleanContains: "chuyen tien mua hang",
    },
    {
      name: "2. IBFT with trailing FT reference",
      raw: "IBFT TRAN THI LAN thanh toan don hang 104 - FT26183992011",
      expectedSender: "TRAN THI LAN",
      expectedCleanContains: "thanh toan don hang 104",
    },
    {
      name: "3. Leading FT reference + person ck",
      raw: "FT261830019283 LE HOANG NAM ck tien cafe",
      expectedSender: "LE HOANG NAM",
      expectedCleanContains: "ck tien cafe",
    },
    {
      name: "4. GD QR NAPAS 247 person payment",
      raw: "GD QR NAPAS 247 882716 PHAM MINH TUAN chuyen khoan dat coc",
      expectedSender: "PHAM MINH TUAN",
      expectedCleanContains: "chuyen khoan dat coc",
    },
    {
      name: "5. GD QR NAPAS 247 merchant Highlands Coffee",
      raw: "GD QR NAPAS 247 FT26227123456 HIGHLANDS COFFEE",
      expectedSender: "HIGHLANDS COFFEE",
      expectedCleanContains: "HIGHLANDS COFFEE",
    },
    {
      name: "6. ACB ONE internal transfer prefix",
      raw: "CHUYEN TIEN QUA ACB ONE - DOAN QUOC BAO tra tien an trua",
      expectedSender: "DOAN QUOC BAO",
      expectedCleanContains: "tra tien an trua",
    },
    {
      name: "7. Techcombank TKThe prefix",
      raw: "TKThe :0988123456, tai TCB. HOANG THU TRANG chuyen tien coc",
      expectedSender: "HOANG THU TRANG",
      expectedCleanContains: "chuyen tien coc",
    },
    {
      name: "8. QR prefix with dash",
      raw: "QR - VU DUC THANG thanh toan hoa don",
      expectedSender: "VU DUC THANG",
      expectedCleanContains: "thanh toan hoa don",
    },
    {
      name: "9. Direct Vietnamese uppercase name + chuyen tien",
      raw: "NGUYEN VAN HUNG chuyen tien mua phu kien",
      expectedSender: "NGUYEN VAN HUNG",
      expectedCleanContains: "chuyen tien mua phu kien",
    },
    {
      name: "10. Corporate REM TFR FROM pattern",
      raw: "REM TFR FROM: CONG TY TNHH MINH PHAT ND: Thanh toan HD 08",
      expectedSender: "CONG TY TNHH MINH PHAT",
      expectedCleanContains: "Thanh toan HD 08",
    },
    {
      name: "11. Direct corporate payment without REM prefix",
      raw: "CONG TY CP CONG NGHE SAO VIET thanh toan phi dich vu T7",
      expectedSender: "CONG TY CP CONG NGHE SAO VIET",
      expectedCleanContains: "thanh toan phi dich vu T7",
    },
    {
      name: "12. Outgoing CT nhanh 247 den recipient",
      raw: "CT nhanh 247 den: DOAN DUC THANG - Noi dung: thanh toan tien hang",
      expectedSender: "DOAN DUC THANG",
      expectedCleanContains: "thanh toan tien hang",
    },
    {
      name: "13. ACB ONE CK outgoing supplier",
      raw: "ACB ONE CK 992817 KHO SI HOANG GIA thanh toan nhap hang",
      expectedSender: "KHO SI HOANG GIA",
      expectedCleanContains: "thanh toan nhap hang",
    },
    {
      name: "14. GrabFood service payment",
      raw: "Thanh toan dich vu GrabFood GD 998172",
      expectedSender: "GRABFOOD",
      expectedCleanContains: "Thanh toan dich vu GrabFood",
    },
    {
      name: "15. GD THE / QR card payment",
      raw: "GD THE / QR 992817 BUI THI MAI tra no tien sach",
      expectedSender: "BUI THI MAI",
      expectedCleanContains: "tra no tien sach",
    },
    {
      name: "16. EVN electricity bill",
      raw: "Thanh toan tien dien DIEN LUC EVN thang 07",
      expectedSender: "DIEN LUC EVN",
      expectedCleanContains: "Thanh toan tien dien",
    },
  ];

  for (const tc of cases) {
    it(`extracts sender & clean content for: ${tc.name}`, () => {
      const result = parseVnTransferContent(tc.raw);
      expect(result.counterpartyRaw).toBe(tc.expectedSender);
      expect(result.cleanContent).toContain(tc.expectedCleanContains);
    });
  }

  it("flags internal self-transfers accurately", () => {
    const internal = parseVnTransferContent(
      "NGUYEN VAN A chuyen khoan noi bo sang tai khoan tiet kiem"
    );
    expect(internal.isLikelyInternalTransfer).toBe(true);
  });
});

describe("Money bigint VND parsing & formatting", () => {
  it("parses English and Vietnamese VND formats without float drift or x100 bug", () => {
    expect(parseVndToBigInt("+500,000 VND")).toBe(500_000n);
    expect(parseVndToBigInt("-1,250,000.00 VND")).toBe(-1_250_000n);
    expect(parseVndToBigInt("1.250.000,00 đ")).toBe(1_250_000n);
    expect(parseVndToBigInt("85.000 VND")).toBe(85_000n);
    expect(parseVndToBigInt("50000.00")).toBe(50_000n);
    expect(formatVnd(1_250_000n)).toBe("1.250.000 đ");
    expect(formatVnd(500_000n, { showSign: true })).toBe("+500.000 đ");
  });
});
