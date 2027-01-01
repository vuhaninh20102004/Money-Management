# BankPulse Personal (Money-Management v1)

Ứng dụng Web/PWA theo dõi biến động số dư ngân hàng cá nhân thời gian thực qua kiến trúc **Email-to-Webhook Mở Rộng** (v1 hỗ trợ chuẩn **ACB ONE** `mailalert@acb.com.vn` miễn phí 0đ), bộ lọc dòng tiền cộng tổng tức thời và **Trợ lý AI Tài chính** tính toán thu chi bằng SQL chính xác 100%.

## Điểm Nổi Bật Kiến Trúc v1

- **Email Parser Registry (`src/lib/ingestion/email-parsers/`):** Nhận email từ Google Apps Script (`scripts/gmail-bank-forwarder.gs`) → xác thực `x-webhook-secret` bằng `crypto.timingSafeEqual` → bóc tách Regex tốc độ `0ms` cho **ACB ONE** (có tầng dự phòng **Gemini 2.5 Flash Structured Output** nếu ngân hàng đổi mẫu câu chữ) → chống trùng tuyệt đối qua `idempotency_key`.
- **"AI Hiểu Ý, SQL Tính Tiền":** Mọi số tiền lưu trữ và tính toán bằng số nguyên `BIGINT` (VND), múi giờ khóa cứng `Asia/Ho_Chi_Minh` (`UTC+7`). Trợ lý AI sử dụng 5 Typed SQL Tools gọi trực tiếp PostgreSQL/Drizzle ORM, không bao giờ cộng nhẩm bằng text.
- **Bảo mật Single-User:** Chỉ duy nhất email chủ tài khoản trong `ALLOWED_OWNER_EMAIL` được phép đăng nhập vào Dashboard và API nội bộ.
- **Sẵn sàng nền tảng v2 (Zero-Rewrite Foundation):** Đã thiết kế sẵn các cột mở rộng đa ví/tài sản (`account_type`, `sync_method`, `credit_limit_vnd`, `include_in_net_worth`, `transfer_pair_id`) trong Schema PostgreSQL.

## Hướng Dẫn Chạy Nhanh

Xem chi tiết từng bước cấu hình `.env.local`, đẩy bảng Supabase, nạp dữ liệu demo 60 ngày và nối Gmail Apps Script tại **[SETUP_AND_TEST.md](./SETUP_AND_TEST.md)**.

```powershell
pnpm install
pnpm test
pnpm build
```
