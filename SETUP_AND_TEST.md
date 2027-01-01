# Hướng Dẫn Cấu Hình & Chạy Thử Ngay — Money-Management (BankPulse Personal v1)

Toàn bộ mã nguồn **Phase 0 → Phase 7** đã được xây dựng hoàn chỉnh và vượt qua 100% bài kiểm thử (`tsc --noEmit`, `eslint`, `vitest`, `drizzle-kit generate`, `next build`).

Bạn chỉ cần làm đúng **4 bước dưới đây (~5 phút)** để điền `.env.local`, đẩy bảng lên Supabase và trải nghiệm ngay toàn bộ ứng dụng!

---

## Bước 1: Tạo và điền file `.env.local`

Sao chép file mẫu `.env.example` thành `.env.local` tại thư mục gốc dự án:

```powershell
Copy-Item .env.example .env.local
```

Mở `.env.local` và điền các thông số thật của bạn:

```env
# --- 1. Database & Auth (Lấy tại Supabase Dashboard -> Project Settings -> Database & API) ---
DATABASE_URL="postgresql://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres"
DIRECT_URL="postgresql://postgres:[PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres"
NEXT_PUBLIC_SUPABASE_URL="https://[PROJECT-REF].supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="eyJ..."
SUPABASE_SERVICE_ROLE_KEY="eyJ..."

# --- 2. Khóa cứng Email Chủ Sở Hữu (Tạo sẵn 1 User Email + Password này trong Supabase Auth -> Users) ---
ALLOWED_OWNER_EMAIL="email-ca-nhan-cua-ban@gmail.com"

# --- 3. Trợ Lý AI Tài Chính (Lấy miễn phí tại https://aistudio.google.com/apikey) ---
GOOGLE_GENERATIVE_AI_API_KEY="AIza..."
AI_MODEL_ID="gemini-2.5-flash"

# --- 4. Chuỗi Bí Mật Bảo Vệ Webhook Email ACB ONE (Tự đặt ngẫu nhiên >= 32 ký tự) ---
EMAIL_WEBHOOK_SECRET="acb-bankpulse-secret-2026-thay-bang-chuoi-ngau-nhien-32-ky-tu"
SEPAY_WEBHOOK_SECRET=""

# --- 5. Cấu hình Múi Giờ & Dev Simulator ---
NEXT_PUBLIC_APP_TIMEZONE="Asia/Ho_Chi_Minh"
NEXT_PUBLIC_ENABLE_DEV_SIMULATOR="true"
```

> [!TIP]
> **Tạo chuỗi `EMAIL_WEBHOOK_SECRET` ngẫu nhiên bằng PowerShell 1 dòng:**
> ```powershell
> -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 40 | ForEach-Object {[char]$_})
> ```

---

## Bước 2: Đẩy Schema lên Supabase & Bật RLS + Realtime

Chạy lệnh đẩy toàn bộ 8 bảng + Indexes lên PostgreSQL:

```powershell
pnpm db:push
```

Sau đó mở **Supabase Dashboard → SQL Editor**, dán và chạy nội dung file `drizzle/rls-policies.sql`:
- Bật **Row Level Security (RLS)** khóa toàn bộ bảng khỏi truy cập `anon`.
- Bật **Supabase Realtime** cho bảng `transactions` và `bank_accounts` để giao diện tự nhảy số tức thời mà không cần F5. *(Nếu muốn dùng Realtime trực tiếp trên trình duyệt, bỏ comment 2 policy `owner_realtime_tx` & `owner_realtime_accounts` ở cuối file và điền đúng email của bạn).*

---

## Bước 3: Nạp Danh Mục Chuẩn Việt Nam & 60 Ngày Giao Dịch Mẫu ACB ONE

- **Cách A (Khuyên dùng để test ngay biểu đồ, bộ lọc & Trợ lý AI):** Nạp 12 danh mục chuẩn VN + bộ luật tự động + tài khoản mẫu `ACB ONE` kèm ~130 giao dịch chuyển khoản thực tế trong 60 ngày qua:
  ```powershell
  pnpm db:seed:demo
  ```
- **Cách B (Dùng sạch cho dữ liệu thật ngay từ đầu):** Chỉ nạp 12 danh mục thu/chi & bộ luật phân loại mặc định, không tạo giao dịch mẫu:
  ```powershell
  pnpm db:seed
  ```

---

## Bước 4: Khởi Chạy Server & Kiểm Thử End-to-End Ngay Lập Tức

```powershell
pnpm dev
```

Mở trình duyệt tại `http://localhost:3000`:

1. **Kiểm thử Bảo mật Single-User:**
   - Truy cập `/` khi chưa đăng nhập sẽ tự chuyển về `/login`.
   - Đăng nhập bằng đúng tài khoản `ALLOWED_OWNER_EMAIL` đã tạo trên Supabase Auth (mọi email khác sẽ bị từ chối `403 Forbidden` và tự động đăng xuất).
2. **Kiểm thử Bắn Email ACB ONE Giả Lập & Chống Trùng Lặp (Idempotency):**
   - **Trên giao diện:** Bấm nút **`⚡ Giả lập Email ACB`** ngay trên thanh lọc Dashboard (hoặc vào mục **Nhập sao kê & Simulator** → thử các chế độ *Ghi có (+)*, *Ghi nợ (-)*, *Email Song Ngữ HTML*, và *Gửi lặp Email vừa bắn*).
   - **Qua PowerShell CLI:** Mở thêm 1 cửa sổ PowerShell và chạy:
     ```powershell
     powershell -ExecutionPolicy Bypass -File .\scripts\test-webhook.ps1
     ```
     - Lần 1 trả về: `"success": true, "duplicate": false, "bank": "ACB"` (số dư & KPI nhảy ngay).
     - Lần 2 trả về: `"success": true, "duplicate": true, "bank": "ACB"` (không bao giờ cộng trùng tiền!).
3. **Kiểm thử Import Sao Kê CSV 20 Dòng (Có 3 Dòng Trùng):**
   - Vào trang **`/import`**, bấm nút **`Nạp thử file mẫu 20 dòng (3 dòng trùng)`** → bấm **`Kiểm tra trùng lặp & Xem trước`** → hệ thống phát hiện đúng **17 dòng mới** và **3 dòng trùng** → bấm **`Xác nhận Import`**.
4. **Kiểm thử Trợ Lý AI Tài Chính (`Ctrl+K` / `Cmd+K`):**
   - Mở khung chat AI từ mọi màn hình, bấm thử các chip gợi ý:
     - *"Tổng tiền vào/ra hôm nay?"*
     - *"Hôm nay ai đã chuyển tiền cho tôi?"*
     - *"Top 5 người chuyển tiền nhiều nhất tháng này"*
     - *"So sánh thu chi tuần này và tuần trước"*
   - Kiểm tra thẻ **`SQL Verified`** hiển thị số liệu khớp chính xác 100% với KPI trên Dashboard.

---

## Bước 5 (Triển Khai Thực Tế 24/7): Deploy Vercel & Nối Email ACB ONE Thật (0đ)

1. **Deploy lên Vercel:**
   - Đẩy dự án lên GitHub và import vào Vercel.
   - Khai báo các biến môi trường giống `.env.local`, nhưng đổi **`NEXT_PUBLIC_ENABLE_DEV_SIMULATOR="false"`** trên môi trường Production.
   - Lấy URL chính thức: `https://<ten-app-cua-ban>.vercel.app/api/webhooks/email`.
2. **Tạo Gmail Filter ẩn thông báo ngân hàng khỏi Inbox chính:**
   - Trong Gmail → tạo bộ lọc `From: mailalert@acb.com.vn`.
   - Tick **Skip the Inbox (Archive it)** + gắn nhãn **`BankAlerts`**.
3. **Cài Google Apps Script chạy miễn phí mỗi 1 phút:**
   - Mở `https://script.google.com` → tạo Project mới → copy-paste toàn bộ file `scripts/gmail-bank-forwarder.gs`.
   - Vào **Project Settings → Script Properties** thêm:
     - `WEBHOOK_URL` = `https://<ten-app-cua-ban>.vercel.app/api/webhooks/email`
     - `EMAIL_WEBHOOK_SECRET` = `<chuỗi bí mật giống trên Vercel>`
   - Chạy hàm `setupLabelsAndTest` 1 lần để cấp quyền, sau đó vào mục **Triggers** đặt `forwardBankAlertEmails` chạy tự động **Every minute (Mỗi 1 phút)**.
   - Tự chuyển thử `10.000 đ` vào tài khoản **ACB ONE** → trong 15–60 giây giao dịch sẽ tự nổi lên Web/PWA kèm thông báo Toast!
