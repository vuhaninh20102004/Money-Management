---
name: vn-bank-parser
description: Reference specifications and real-world templates for Vietnamese bank transaction alert emails (ACB ONE mailalert@acb.com.vn), NAPAS 247 transfer descriptions, CSV statements, and SePay/Casso fallback webhooks.
---

# Vietnamese Bank Alert & Transfer Content Parser Spec

## 1. Primary v1 Ingestion: ACB ONE Email Alerts (`mailalert@acb.com.vn`)

### Sender Addresses
- Primary: `mailalert@acb.com.vn`
- Display format variants:
  - `mailalert@acb.com.vn`
  - `"ACB MailAlert" <mailalert@acb.com.vn>`
  - `ACB <mailalert@acb.com.vn>`

### Common Subject Lines
- `ACB - Thong bao giao dich / Transaction Alert`
- `ACB - Thông báo biến động số dư`
- `Thong bao giao dich tai khoan ACB`

### Body Templates (Plain Text & HTML-Stripped Variants)

#### Template A — Inline Single-Paragraph Alert (Vietnamese Unaccented / Accented)
```text
ACB thong bao tai khoan 123456789 vua ghi co +500,000 VND luc 11:08 02/07/2026. So du kha dung: 15,200,000 VND. Noi dung: NGUYEN VAN A chuyen tien mua hang.
```
```text
ACB thông báo tài khoản 16889988 đã ghi nợ -1,250,000.00 VND lúc 14:35:12 15/08/2026. Số dư mới: 42,850,000.00 VND. Nội dung: GD QR NAPAS 247 FT26227123456 HIGHLANDS COFFEE.
```

#### Template B — Structured Table / Multi-Line Bilingual Email (ACB ONE HTML -> Text)
```text
Kính gửi Quý khách / Dear Customer,
Ngân hàng Á Châu (ACB) thông báo giao dịch trên tài khoản của Quý khách như sau:
Tài khoản / Account: 19876543
Loại giao dịch / Transaction type: Ghi có / Credit
Số tiền / Amount: +2,450,000.00 VND
Thời gian / Date time: 02/07/2026 09:15:44
Số dư khả dụng / Available balance: 68,450,000.00 VND
Mã giao dịch / Reference: ACB2026070299182
Nội dung / Description: MBVCB.6829104211.091234.TRAN THI MINH chuyen khoan tien hang T7.CT tu 0123456789 TRAN THI MINH toi 19876543
```

#### Template C — Debit / Card / Fee Notification
```text
Tai khoan 19876543 ghi no -85,000 VND ngay 02/07/2026 12:30. So du: 68,365,000 VND. ND: Thanh toan dich vu GrabFood GD 998172.
```

## 2. Vietnamese Bank Transfer Content Patterns (NAPAS 247 / IBFT)

1. **MBVCB / Vietcombank / NAPAS Prefix:**
   - `MBVCB.6829104211.091234.NGUYEN VAN A chuyen tien mua hang.CT tu 0123456789 NGUYEN VAN A toi 19876543...`
2. **IBFT / FT Reference Prefix:**
   - `IBFT NGUYEN THI LAN thanh toan don hang 104 - FT26183992011`
   - `FT261830019283 LE HOANG NAM ck tien cafe`
3. **ACB Internal / QR Transfer:**
   - `GD THE / QR 992817 PHAM MINH TUAN chuyen khoan`
   - `CHUYEN TIEN QUA ACB ONE - DOAN QUOC BAO tra tien an trua`
4. **Techcombank / MBBank / VPBank Incoming:**
   - `NGUYEN VAN HUNG chuyen tien`
   - `TKThe :0988123456, tai TCB. HOANG THU TRANG chuyen tien coc`
   - `QR - VU DUC THANG thanh toan hoa don`

## 3. Extraction Rules
- **Money (`bigint` VND):** Never use `parseFloat` for storage. Strip currency labels (`VND`, `VNĐ`, `đ`), strip `.00` / `,00` fractional suffix if present, then strip thousand separators (`,` or `.`), and convert directly via `BigInt(...)`.
- **Timezone:** All timestamps without explicit timezone offsets in VN bank alerts are `Asia/Ho_Chi_Minh` (`+07:00`).
- **Idempotency Key:**
  - Email with `messageId`: `email:{messageId}`
  - Email fallback: `email:{sha256(from + occurredAtISO + direction + amountVnd + normalizedContent)}`
  - CSV Import: `csv:{sha256(accountNumber + occurredAtISO + direction + amountVnd + referenceCodeOrContent)}`
