# Kế Hoạch Tổng Thể & Lộ Trình Triển Khai: Money-Management (BankPulse Personal)
**Ứng dụng Web/PWA đọc biến động số dư ngân hàng cá nhân, lọc trực quan & Trợ lý AI tính toán thu chi**
- **GitHub Repository:** `https://github.com/vuhaninh20102004/Money-Management.git`
- **Thư mục Local:** `D:\Github Clone\Money-Management`

> [!IMPORTANT]
> **Mục tiêu thiết kế của tài liệu này (AI-Executable Spec):** Bản kế hoạch được cấu trúc theo chuẩn **Zero-Interrupt Execution** — tách bạch rõ ràng phần **Người dùng chuẩn bị (Pre-flight)** và phần **AI tự động thực thi từ Phase 0 đến Phase 7** kèm các **Cổng kiểm thử (Verification Gates)** ở cuối mỗi bước. Mọi quy ước về kiểu dữ liệu tiền tệ, múi giờ Việt Nam (`UTC+7`), chống trùng lặp giao dịch và Tool Calling đều được khóa cứng để AI triển khai trơn tru, không ảo giác số liệu và không kẹt giữa chừng.

---

## 1. Ý Tưởng Sản Phẩm & Giải Pháp Kiến Trúc Cốt Lõi

### 1.1. Tại sao ứng dụng này tốt hơn App ngân hàng truyền thống?
App ngân hàng truyền thống được làm để **chuyển tiền**, không phải để **kiểm tra & kiểm soát dòng tiền hàng ngày**:
- Không tự cộng tổng **Tiền vào / Tiền ra / Ròng** cho đúng tập giao dịch bạn đang lọc.
- Nội dung chuyển khoản bị dính đầy mã hệ thống (`MBVCB.6123... FT24...`), rất khó nhìn nhanh **ai là người chuyển**.
- Không nhóm được theo **từng người quen/khách hàng**, không gắn nhãn phân loại, không loại trừ được các giao dịch **tự chuyển giữa 2 tài khoản của chính mình**.
- Không hỏi đáp được bằng ngôn ngữ tự nhiên (VD: *"Hôm nay tổng tiền vào là bao nhiêu?"*, *"Tuần này anh Minh chuyển mấy lần, tổng mấy triệu?"*).

### 1.2. Bốn Trụ Cột Kiến Trúc (Architectural Pillars)

1. **Phương thức nạp chính v1 — Email-to-Webhook Mở Rộng (0đ, Không giới hạn giao dịch, Không rối Gmail chính):**
   - **Kiến trúc Email Parser Registry (Scope rộng, v1 tập trung 1 ngân hàng ACB ONE trước):** Mọi email biến động số dư từ ngân hàng đi qua 1 đường ống duy nhất (`Gmail Filter ẩn khỏi Inbox` → `Google Apps Script` chạy mỗi 1 phút hoặc `Cloudflare Email Worker` → `POST /api/webhooks/email`).
   - **Ngân hàng hỗ trợ ngay ở v1:** **`ACB ONE` (`mailalert@acb.com.vn`)** — miễn phí `0đ`, không giới hạn số lượng giao dịch vào/ra.
   - **Sẵn sàng mở rộng v2:** Kiến trúc tách riêng thư mục `src/lib/ingestion/email-parsers/` — sau này muốn thêm ngân hàng khác (TPBank, VPBank, Techcombank, VIB, Timo...) chỉ cần thêm đúng 1 file parser mới + thêm địa chỉ gửi vào Gmail Filter, không sửa luồng chính.
   - **Kênh phụ trợ sẵn có:** **Import Sao Kê CSV/Excel** (đổ dữ liệu lịch sử tháng cũ) & **Dev Webhook Simulator** (giả lập email `mailalert@acb.com.vn` để AI tự test 100% luồng End-to-End không cần chờ giao dịch thật). *(Vẫn giữ sẵn mẫu adapter dự phòng cho SePay/Casso nếu cần trong tương lai).*
2. **Nguyên tắc vàng Fintech cho AI — "AI hiểu ý, SQL tính tiền":**
   - **TUYỆT ĐỐI KHÔNG** để LLM tự cộng trừ danh sách giao dịch bằng text (dễ gây sai lệch số học).
   - Mọi số tiền lưu dưới dạng số nguyên **`BIGINT` (đơn vị VND)**, cấm dùng `FLOAT/DOUBLE`.
   - Mọi mốc ngày (*Hôm nay, Hôm qua, Tuần này, Tháng này*) khóa cứng múi giờ **`Asia/Ho_Chi_Minh` (`UTC+7`)**.
   - Khi bạn hỏi AI, AI dùng **Tool Calling** gọi các hàm truy vấn SQL/Drizzle chuẩn xác 100% trên Database rồi trình bày báo cáo trực quan.
3. **Pipeline làm sạch nội dung 2 tầng (Fast Regex + Smart AI):**
   - **Tầng 1 (0ms, 0đ):** Regex chuẩn ngân hàng VN tách `Tên người gửi`, `Mã ngân hàng`, `Nội dung sạch` và tự áp dụng **Danh bạ cá nhân (Alias)** + **Luật phân loại (Rules)**.
   - **Tầng 2 (On-demand / Async):** Nếu nội dung lạ hoặc chưa có danh mục, gọi **Gemini 2.5 Flash Structured Output** để gợi ý tên người gửi, danh mục thu/chi và cờ phát hiện *chuyển khoản nội bộ*.
4. **Web App + PWA (1 codebase, dùng được cả PC lẫn Điện thoại):**
   - Responsive mobile-first + Web App Manifest → cài trực tiếp ra màn hình chính iPhone/Android như app native, nhận dữ liệu **Realtime** không cần F5.

### 1.3. Sơ Đồ Kiến Trúc Hệ Thống

```mermaid
flowchart LR
    subgraph Sources["Nguon Du Lieu Ngan Hang (v1: ACB ONE)"]
        S1["ACB ONE Email (mailalert@acb.com.vn)"]
        S2["Gmail Filter An + Apps Script / Cloudflare"]
        S3["CSV / Excel Sao Ke Lich Su"]
        S4["Dev Email Webhook Simulator"]
    end

    subgraph Backend["Next.js App Router API"]
        W["POST /api/webhooks/email"]
        V["Xac thuc Secret + Idempotency"]
        P["Email Parser Registry (ACB Parser + Gemini Fallback)"]
        T["SQL Aggregation Tools"]
        C["POST /api/chat (Vercel AI SDK)"]
    end

    subgraph Storage["Supabase PostgreSQL + Drizzle ORM"]
        DB[("transactions / accounts / counterparties / rules / webhook_logs")]
        RT["Supabase Realtime"]
    end

    subgraph UI["Giao Dien Web / PWA"]
        D["Dashboard KPI + Bieu Do"]
        F["Bo Loc Thong Minh + Bang Giao Dich"]
        A["Khung Chat Tro Ly AI"]
    end

    S1 --> S2 --> W
    S4 --> W
    S3 --> P
    W --> V --> P --> DB
    DB --> RT --> D
    DB --> RT --> F
    A --> C --> T --> DB
    T --> C --> A
```

---

## 2. Tech Stack Đề Xuất (Tối Ưu Tối Đa Cho AI Agent)

| Thành phần | Công nghệ lựa chọn | Lý do chọn (Tối ưu độ ổn định & tốc độ AI code) |
| :--- | :--- | :--- |
| **Framework Fullstack** | **Next.js (App Router) + TypeScript Strict** | 1 repo duy nhất cho cả UI, Webhook API, AI Chat Route và Server Actions; deploy 1 chạm lên Vercel có sẵn HTTPS cho webhook. |
| **Package Manager** | **`pnpm`** | Nhanh, khóa version chặt, ít xung đột dependency. |
| **UI & Biểu đồ** | **Tailwind CSS v4 + shadcn/ui + Lucide + Recharts** | Component chuẩn Fintech sạch đẹp, dark/light mode, bảng lọc & biểu đồ dòng tiền sắc nét. |
| **Database & Realtime** | **Supabase (PostgreSQL)** | Gói miễn phí hào phóng, có sẵn Postgres aggregation mạnh mẽ (`SUM`, `GROUP BY`, `AT TIME ZONE`), Auth, Row Level Security (RLS) và Realtime đẩy giao dịch mới lên màn hình ngay lập tức. |
| **ORM** | **Drizzle ORM (`drizzle-orm` + `drizzle-kit`)** | Type-safe tuyệt đối, nhẹ, hỗ trợ SQL thuần khi cần thống kê phức tạp, không nặng cold-start như Prisma. |
| **AI Framework** | **Vercel AI SDK (`ai`, `@ai-sdk/google`, `@ai-sdk/react`)** | Chuẩn công nghiệp cho Streaming Chat + Multi-step Tool Calling + Structured Output (`generateObject`) trên Next.js. |
| **LLM chính (v1)** | **Google Gemini 2.5 Flash** (`gemini-2.5-flash`) | Tốc độ rất nhanh, hiểu tiếng Việt không dấu/viết tắt cực tốt, Tool Calling chuẩn xác, có Free Tier trên Google AI Studio. |
| **Xử lý ngày giờ** | **`date-fns` + `@date-fns/tz`** | Khóa chuẩn múi giờ `Asia/Ho_Chi_Minh`, không bao giờ lệch ngày giao dịch lúc 00:00–07:00 sáng. |
| **Validation** | **Zod** | Kiểm tra chặt chẽ mọi webhook payload, query filter, env vars và tham số AI Tool. |
| **Kiểm thử tự động** | **Vitest** | Chạy unit test cho bộ tách Regex ngân hàng VN, tính tổng tiền `bigint`, chống trùng giao dịch và lọc múi giờ. |
| **Bảo mật cá nhân** | **Supabase Auth + Email Allowlist + RLS** | Khóa cứng chỉ đúng 1 email chủ tài khoản (`ALLOWED_OWNER_EMAIL`) được truy cập app; webhook xác thực qua Secret Key bằng timing-safe compare. |

---

## 3. Hệ Sinh Thái Skills, Plugins, GitHub & Hugging Face

### 3.1. Antigravity Marketplace Plugins (Người dùng tự cài đặt)
Các plugin dưới đây giúp AI Agent có sẵn MCP Server và bộ kỹ năng chuẩn của nền tảng (AI không tự cài thay người dùng được):

1. **Supabase Plugin** (`antigravity-plugins-partners/plugin/supabase`) — Cung cấp Supabase MCP + kỹ năng chuẩn cho Postgres, migration, Auth và RLS.
2. **Vercel Plugin** (`antigravity-plugins-partners/plugin/vercel-plugin`) — Cung cấp kỹ năng cho Next.js App Router, Vercel AI SDK và triển khai lên Vercel.
3. **Context7 Plugin** *(Khuyên cài thêm)* (`antigravity-plugins-partners/plugin/context7`) — Tra cứu tài liệu version mới nhất theo thời gian thực cho Next.js, Tailwind v4, Drizzle ORM và Vercel AI SDK để AI không code theo API cũ.
4. **Gmail Plugin** *(Tùy chọn cho v2)* (`antigravity-plugins-official/plugin/gmail`) — Chỉ cần nếu bạn muốn bổ sung kênh đọc email biến động số dư từ hộp thư Gmail.

### 3.2. Open-Source Agent Skills từ GitHub (Cài vào repo bằng CLI)
Sử dụng chuẩn mở **Agent Skills** (`npx skills`) để nạp kiến thức chuyên sâu trực tiếp vào thư mục `.agents/skills/` của dự án:

| Nguồn GitHub | Vai trò trong dự án | Lệnh cài đặt |
| :--- | :--- | :--- |
| **`vercel-labs/agent-skills`** | Chuẩn tối ưu React/Next.js App Router, Server Components, composition patterns và triển khai Vercel. | `npx skills add vercel-labs/agent-skills` |
| **`supabase/agent-skills`** | Chuẩn thiết kế Postgres, RLS Policies, indexing và tích hợp Supabase Auth SSR với Next.js. | `npx skills add supabase/agent-skills` |
| **`anthropics/skills`** | Kỹ năng `frontend-design` giúp AI thiết kế giao diện Fintech trực quan, có chiều sâu, tránh kiểu UI mặc định nhàm chán. | `npx skills add anthropics/skills` |

### 3.3. Custom Skills & Rules Nội Bộ (AI tự tạo ở Phase 0)
- **`AGENTS.md`** (ở gốc dự án): Bản nội quy bất biến cho mọi phiên làm việc của AI (quy ước `bigint` VND, múi giờ `UTC+7`, cấm LLM tự tính nhẩm, luật verify bắt buộc).
- **`.agents/skills/vn-bank-parser/SKILL.md`**: Chứa mẫu payload JSON chuẩn của SePay, Casso và các chuỗi thông báo biến động số dư điển hình của VCB, MBBank, Techcombank, ACB, TPBank, VPBank để AI viết/bảo trì bộ parser chính xác.

### 3.4. Mô Hình Hugging Face (Tùy chọn cho Phase nâng cao v2 / Chạy Offline)
> [!NOTE]
> Ở **v1 (MVP Ready-to-Use)**, bạn **KHÔNG** cần cài đặt hay chạy model Hugging Face nặng máy — kết hợp **SQL Tools + Gemini 2.5 Flash API** là nhanh nhất, rẻ nhất (có gói Free), chính xác 100% và deploy miễn phí trên Vercel.

Chỉ tích hợp các model Hugging Face sau khi mở rộng lên **v2**:
- **Tìm kiếm ngữ nghĩa giao dịch tiếng Việt (Semantic Search trên `pgvector`):**
  - `AITeamVN/Vietnamese_Embedding` (fine-tune từ `BAAI/bge-m3`, vector 1024 chiều, hiểu rất tốt tiếng Việt không dấu/viết tắt như *"ck tien nha"*, *"tra no an trua"*).
  - `BAAI/bge-m3` (đa ngôn ngữ, hỗ trợ tìm kiếm hybrid dense + sparse).
- **Xếp hạng lại kết quả tài chính tiếng Việt (Reranker):**
  - `tiam4tt/BGE-Reranker-VietFinance` (dựa trên `BAAI/bge-reranker-v2-m3`).
- **Chạy AI Offline 100% không gửi dữ liệu lên Cloud (qua Ollama / vLLM self-host):**
  - `Qwen/Qwen2.5-7B-Instruct` (hoặc dòng `Qwen3` mới hơn) kết nối qua `@ai-sdk/openai-compatible` trong Vercel AI SDK mà **không phải sửa kiến trúc app**.

---

## 4. Checklist Chuẩn Bị Của Người Dùng (Pre-Flight — Phần AI Không Thể Tự Làm)

Để AI chạy 1 mạch từ Phase 0 đến Phase 7 **không bị ngắt quãng**, bạn chỉ cần chuẩn bị trước các mục sau (tổng cộng ~10 phút):

### Mức 1: Bắt buộc để chạy Production đầy đủ
- [ ] **1. Cài công cụ nền trên máy (nếu chưa có):** Node.js >= 20, `pnpm` (`corepack enable`), Git.
- [ ] **2. Cài Antigravity Plugins:** Cài **Supabase** và **Vercel** (và khuyên cài thêm **Context7**) từ Marketplace.
- [ ] **3. Tạo Project Supabase miễn phí** tại `supabase.com`:
  - Lấy `DATABASE_URL` (Transaction pooler hoặc Direct connection string, định dạng `postgresql://...`).
  - Lấy `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
  - Tạo sẵn 1 tài khoản User (Email + Password) trong mục **Supabase Auth → Users** cho chính bạn.
- [ ] **4. Lấy Gemini API Key miễn phí** tại `aistudio.google.com`:
  - Điền vào `GOOGLE_GENERATIVE_AI_API_KEY`.
- [ ] **5. Cấu hình Email-to-Webhook ẩn cho ACB ONE (làm ở Phase 7 sau khi deploy lên Vercel có URL HTTPS):**
  - Đảm bảo tài khoản **ACB ONE** đã bật nhận email thông báo biến động số dư từ `mailalert@acb.com.vn` (miễn phí `0đ`, không giới hạn giao dịch).
  - Tạo **Gmail Filter**: `From: mailalert@acb.com.vn` → chọn **Skip the Inbox (Archive it)** + gắn nhãn **`BankAlerts`** (hộp thư chính sạch 100%, không chuông).
  - Dán file `scripts/gmail-bank-forwarder.gs` (AI tạo sẵn trong dự án) vào https://script.google.com, điền `WEBHOOK_URL` (`https://<your-domain>.vercel.app/api/webhooks/email`) + `EMAIL_WEBHOOK_SECRET`, đặt Trigger chạy tự động mỗi **1 phút**.

### Mức 2: Chế độ "Chạy Thử Ngay Không Cần Tài Khoản Ngân Hàng" (Zero-Block Dev Mode)
> [!TIP]
> Nếu bạn muốn AI **code và chạy thử ngay lập tức trên máy** trước khi đăng ký SePay hay Supabase, chỉ cần thông báo: *"Chạy chế độ Dev Simulator trước"*. Khi đó bạn chỉ cần cấp `DATABASE_URL` (hoặc cho phép dùng Postgres local / Supabase trống) và `GOOGLE_GENERATIVE_AI_API_KEY` — hệ thống sẽ nạp 60 ngày dữ liệu chuyển khoản mẫu siêu thực và mô phỏng bắn webhook live ngay trên trình duyệt!

### Mẫu file `.env.local` chuẩn (Khóa tên biến cố định)
```env
# --- Database & Auth (Supabase) ---
DATABASE_URL="postgresql://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres"
DIRECT_URL="postgresql://postgres:[PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres"
NEXT_PUBLIC_SUPABASE_URL="https://[PROJECT-REF].supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="eyJ..."
SUPABASE_SERVICE_ROLE_KEY="eyJ..."

# --- Single-User Personal Security ---
ALLOWED_OWNER_EMAIL="email-ca-nhan-cua-ban@gmail.com"

# --- AI Assistant (Google Gemini) ---
GOOGLE_GENERATIVE_AI_API_KEY="AIza..."
AI_MODEL_ID="gemini-2.5-flash"

# --- Bank Ingestion Webhooks (Email-to-Webhook Primary) ---
EMAIL_WEBHOOK_SECRET="tao-chuoi-ngau-nhien-toi-thieu-32-ky-tu"
# Tùy chọn dự phòng (không bắt buộc ở v1):
SEPAY_WEBHOOK_SECRET=""

# --- App Config ---
NEXT_PUBLIC_APP_TIMEZONE="Asia/Ho_Chi_Minh"
NEXT_PUBLIC_ENABLE_DEV_SIMULATOR="true"
```

---

## 5. Thiết Kế Cơ Sở Dữ Liệu (Database Schema — PostgreSQL + Drizzle ORM)

### Sơ đồ quan hệ dữ liệu (ERD)

```mermaid
erDiagram
    bank_accounts ||--o{ transactions : "has"
    categories ||--o{ transactions : "classifies"
    counterparties ||--o{ transactions : "linked_to"
    categories ||--o{ categorization_rules : "assigns"
    counterparties ||--o{ categorization_rules : "maps_to"
    ai_chat_sessions ||--o{ ai_chat_messages : "contains"

    bank_accounts {
        uuid id PK
        text account_type "bank | ewallet | credit_card | cash | savings | investment"
        text bank_code
        text bank_name
        text account_number
        text display_name
        text sync_method "sepay | android_notif | gmail_script | ios_shortcut | csv_import | manual"
        bigint current_balance_vnd
        bigint credit_limit_vnd
        boolean include_in_net_worth
        timestamptz last_synced_at
        boolean is_active
    }

    categories {
        uuid id PK
        text slug UK
        text name
        text direction
        text color_hex
        text icon_name
        boolean is_system
    }

    counterparties {
        uuid id PK
        text display_name
        text normalized_key UK
        text default_category_id FK
        text notes
    }

    transactions {
        uuid id PK
        uuid bank_account_id FK
        text idempotency_key UK
        text external_id
        text reference_code
        text direction
        bigint amount_vnd
        bigint balance_after_vnd
        timestamptz occurred_at
        text raw_content
        text clean_content
        text counterparty_raw
        uuid counterparty_id FK
        uuid category_id FK
        text source
        boolean is_internal_transfer
        uuid transfer_pair_id FK
        boolean is_excluded
        text personal_note
        jsonb raw_payload
    }

    categorization_rules {
        uuid id PK
        text pattern
        text match_type
        text direction_filter
        uuid category_id FK
        uuid counterparty_id FK
        int priority
        boolean is_active
    }

    webhook_logs {
        uuid id PK
        text source
        text status
        text idempotency_key
        text error_message
        jsonb payload
        timestamptz received_at
    }

    ai_chat_sessions {
        uuid id PK
        text title
        timestamptz created_at
    }

    ai_chat_messages {
        uuid id PK
        uuid session_id FK
        text role
        jsonb parts
        timestamptz created_at
    }
```

### Các ràng buộc bắt buộc (Data Integrity Rules)
1. **Chống trùng giao dịch tuyệt đối:** Cột `idempotency_key` có `UNIQUE INDEX`.
   - Với SePay: `sepay:{id}` (ưu tiên) hoặc `sepay:{accountNumber}:{referenceCode}:{transferType}:{transferAmount}`.
   - Với MacroDroid: `notif:{sha256(app + amount + direction + roundedMinute + normalizedMessage)}`.
   - Với CSV Import: `csv:{sha256(accountNumber + occurredAtISO + direction + amount + referenceCode)}`.
2. **Đánh Index tối ưu tốc độ lọc & cộng tổng:**
   - `idx_tx_occurred_at_desc` trên `(occurred_at DESC)`
   - `idx_tx_direction_occurred` trên `(direction, occurred_at DESC)`
   - `idx_tx_counterparty` trên `(counterparty_id, occurred_at DESC)`
   - `idx_tx_category` trên `(category_id, occurred_at DESC)`
   - `idx_tx_account_occurred` trên `(bank_account_id, occurred_at DESC)`
3. **Bảo mật RLS (Row Level Security):**
   - Bật `ENABLE ROW LEVEL SECURITY` trên tất cả các bảng.
   - Policy cho người dùng đã đăng nhập kiểm tra `auth.jwt() ->> 'email' = '<ALLOWED_OWNER_EMAIL>'` (hoặc toàn bộ truy vấn ứng dụng đi qua Server Layer xác thực phiên Supabase + kết nối Drizzle phía server, đồng thời chặn hoàn toàn quyền `anon` truy cập trực tiếp bảng qua PostgREST).

---

## 6. Cấu Trúc Thư Mục Dự Án (File Architecture)

```text
bankpulse-personal/
├── AGENTS.md                           # Nội quy bắt buộc cho AI Agent
├── .agents/
│   └── skills/
│       └── vn-bank-parser/
│           └── SKILL.md                # Spec mẫu payload SePay & thông báo ngân hàng VN
├── .env.example                        # Mẫu biến môi trường chuẩn
├── drizzle.config.ts
├── next.config.ts
├── vitest.config.ts
├── src/
│   ├── app/
│   │   ├── manifest.ts                 # Cấu hình PWA cài lên điện thoại
│   │   ├── layout.tsx                  # Root layout + ThemeProvider + Toaster
│   │   ├── login/page.tsx              # Trang đăng nhập cá nhân (Allowlist email)
│   │   ├── (dashboard)/
│   │   │   ├── layout.tsx              # App Shell (Sidebar + Mobile Bottom Nav + AI Drawer Trigger)
│   │   │   ├── page.tsx                # Tổng quan hôm nay + Lọc giao dịch trực quan
│   │   │   ├── analytics/page.tsx      # Biểu đồ thu chi theo ngày/tuần/tháng & Danh mục
│   │   │   ├── people/page.tsx         # Bảng xếp hạng & chi tiết theo Người gửi / Đối tác
│   │   │   ├── import/page.tsx         # Upload sao kê CSV/Excel & Dev Webhook Simulator
│   │   │   └── settings/page.tsx       # Quản lý Tài khoản NH, Luật phân loại, Webhook URL & Log
│   │   └── api/
│   │       ├── webhooks/
│   │       │   └── email/route.ts      # POST nhận email biến động số dư (ACB ONE & mở rộng đa ngân hàng)
│   │       ├── transactions/
│   │       │   ├── route.ts            # GET danh sách lọc + tổng cộng tức thời; POST tạo thủ công
│   │       │   ├── [id]/route.ts       # PATCH sửa tag/alias/note/bỏ qua; DELETE
│   │       │   └── import/route.ts     # POST import CSV/Excel hàng loạt có preview & dedup
│   │       ├── dev/
│   │       │   └── simulate/route.ts   # POST giả lập email mailalert@acb.com.vn (khi ENABLE_DEV_SIMULATOR=true)
│   │       └── chat/route.ts           # POST Streaming AI Assistant với SQL Tool Calling
│   ├── db/
│   │   ├── index.ts                    # Drizzle client (singleton cho Next.js HMR)
│   │   ├── schema.ts                   # Toàn bộ bảng + relations + indexes
│   │   └── seed.ts                     # Seed danh mục mặc định VN + dữ liệu demo ACB 60 ngày
│   ├── lib/
│   │   ├── env.ts                      # Validate biến môi trường bằng Zod
│   │   ├── auth.ts                     # Kiểm tra session & ALLOWED_OWNER_EMAIL
│   │   ├── money.ts                    # Format VND, parse số tiền an toàn sang bigint
│   │   ├── timezone.ts                 # Helper tính khoảng ngày chuẩn Asia/Ho_Chi_Minh
│   │   ├── security.ts                 # Timing-safe token verification cho Webhook
│   │   ├── ingestion/
│   │   │   ├── types.ts                # NormalizedTransaction & EmailBankParser interface chung
│   │   │   ├── email-parsers/
│   │   │   │   ├── registry.ts         # Tự định tuyến theo địa chỉ người gửi (senderEmail) -> Parser tương ứng
│   │   │   │   └── acb-parser.ts       # Parser chuẩn cho email mailalert@acb.com.vn (tiền vào/ra, số dư, ND)
│   │   │   ├── vn-content-parser.ts    # Regex tách tên người gửi & làm sạch nội dung CK Việt Nam
│   │   │   ├── ai-enricher.ts          # Gemini Flash Structured Output dự phòng khi mẫu email mới/khó tách
│   │   │   └── ingest-service.ts       # Ghi DB transaction + chống trùng + áp Rules + cập nhật số dư
│   │   └── analytics/
│   │       └── queries.ts              # Bộ hàm SQL Aggregation chuẩn xác dùng chung cho UI & AI Tools
│   ├── components/
│   │   ├── ui/                         # shadcn/ui components
│   │   ├── dashboard/                  # KpiCards, FilterBar, SelectionSummaryBanner, TransactionFeed
│   │   ├── transactions/               # TransactionDetailDrawer, QuickCategoryBadge, AliasDialog
│   │   ├── charts/                     # DailyCashflowChart, CategoryBreakdownChart
│   │   └── ai/                         # AiAssistantDrawer, QuickPromptChips, ToolResultCard
│   └── __tests__/
│       ├── acb-email-parser.test.ts    # Test các mẫu email thật của mailalert@acb.com.vn (tiền vào/ra)
│       ├── vn-content-parser.test.ts   # Test 15+ mẫu nội dung chuyển khoản ngân hàng Việt Nam
│       ├── timezone.test.ts            # Test ranh giới 00:00 & 23:59 UTC+7
│       └── ingest-idempotency.test.ts  # Test chống trùng lặp khi cùng 1 email gửi lại 2 lần
└── scripts/
    ├── gmail-bank-forwarder.gs         # Google Apps Script miễn phí 24/7 đẩy Gmail BankAlerts -> Webhook
    └── test-webhook.ps1                # Script PowerShell bắn thử email webhook ACB local
```

---

## 7. Đặc Tả Hợp Đồng Kỹ Thuật (Contracts Cho AI Thực Thi Không Sai Lệch)

### 7.1. Webhook Input Chính (v1): `POST /api/webhooks/email`
- **Header bắt buộc:** `x-webhook-secret: <EMAIL_WEBHOOK_SECRET>`
- **Payload chuẩn từ Google Apps Script (`scripts/gmail-bank-forwarder.gs`) hoặc Cloudflare Email Worker:**
```json
{
  "messageId": "190a7b3c4d5e6f78",
  "from": "mailalert@acb.com.vn",
  "subject": "ACB - Thong bao giao dich / Transaction Alert",
  "receivedAt": "2026-07-02T11:08:33+07:00",
  "textBody": "ACB thong bao tai khoan 123456789 vua ghi co +500,000 VND luc 11:08 02/07/2026. So du kha dung: 15,200,000 VND. Noi dung: NGUYEN VAN A chuyen tien mua hang.",
  "htmlBody": null
}
```
- **Quy tắc chống trùng lặp (Idempotency):**
  - Ưu tiên `email:{messageId}` (Gmail Message ID là duy nhất toàn cầu) + fallback `email:{sha256(from + occurredAt + direction + amount + normalizedContent)}`.
- **Response bắt buộc:** Luôn trả về HTTP `200` với `{ "success": true, "duplicate": false, "bank": "ACB", "transactionId": "..." }` (ngay cả khi `duplicate: true` để Apps Script đánh dấu đã xử lý, không gửi lặp). Trả `401` nếu sai secret và `400` nếu payload sai Zod schema.

### 7.2. Kiến Trúc Mở Rộng `EmailBankParser` (Cho Scope Rộng Về Sau)
```typescript
export interface EmailBankParser {
  bankCode: string;                     // VD: "ACB", sau này thêm "TPB", "VPB", "TCB"...
  bankName: string;                     // VD: "ACB ONE"
  canHandle(payload: RawEmailWebhook): boolean; // Khớp sender email (VD: mailalert@acb.com.vn)
  parse(payload: RawEmailWebhook): ParsedBankEmail | null;
}
```
- Nếu `registry` tìm thấy parser khớp (v1: `acbParser`) → parse bằng Regex tốc độ `0ms` (`0đ`).
- Nếu mẫu email bị ngân hàng đổi câu chữ bất ngờ khiến Regex trả `null` → tự động rơi sang tầng **AI Fallback (`ai-enricher.ts` dùng Gemini 2.5 Flash Structured Output)** để bóc tách và ghi nhận kèm cảnh báo vào `webhook_logs` — **không bao giờ bỏ sót giao dịch của cơ sở kinh doanh!**

### 7.3. Bộ Công Cụ AI Assistant (`POST /api/chat` — Vercel AI SDK `streamText`)
AI Assistant (`gemini-2.5-flash`) được cấp đúng **5 Typed Tools** gọi trực tiếp vào `src/lib/analytics/queries.ts`:

| Tên Tool | Tham số (Zod) | Dữ liệu trả về chính xác từ SQL | Ví dụ câu hỏi người dùng |
| :--- | :--- | :--- | :--- |
| `getCashflowSummary` | `dateFrom`, `dateTo`, `bankAccountId?`, `includeInternal?` | `totalInVnd`, `totalOutVnd`, `netVnd`, `inCount`, `outCount`, `currentBalanceVnd` | *"Hôm nay thu chi thế nào?"*, *"Tổng tiền vào tháng này?"* |
| `searchTransactions` | `dateFrom?`, `dateTo?`, `direction?`, `query?`, `counterpartyName?`, `categorySlug?`, `minAmountVnd?`, `maxAmountVnd?`, `limit?` | Danh sách giao dịch khớp + tổng tiền vào/ra của chính kết quả lọc | *"Hôm nay ai chuyển tiền cho tôi?"*, *"Các khoản trên 2 triệu tuần này"* |
| `getCounterpartyStats` | `dateFrom?`, `dateTo?`, `direction?`, `counterpartyQuery?`, `limit?` | Danh sách đối tác gom nhóm: tên, số lần giao dịch, tổng vào, tổng ra, giao dịch gần nhất | *"Ai chuyển tiền nhiều nhất tháng này?"*, *"Anh Minh chuyển tổng bao nhiêu?"* |
| `getCategoryBreakdown` | `dateFrom`, `dateTo`, `direction` | Thống kê từng danh mục: tên, tổng tiền, số giao dịch, tỷ trọng `%` | *"Tuần này tôi tiêu nhiều nhất vào việc gì?"* |
| `comparePeriods` | `periodAFrom`, `periodATo`, `periodBFrom`, `periodBTo` | Số liệu 2 giai đoạn + chênh lệch tuyệt đối (VND) & phần trăm (`%`) | *"So sánh tiền vào hôm nay với hôm qua / tuần trước"* |

---

## 8. Lộ Trình Triển Khai Theo Thứ Tự (Step-by-Step AI Execution Plan)

> [!CAUTION]
> **Quy tắc chạy tự động 100% không dừng (Autonomous Build-First Mode — Deferred `.env.local`):**
> - Người dùng sẽ điền `.env.local` **SAU KHI AI code xong toàn bộ Phase 0 → Phase 7**. Do đó, AI **KHÔNG ĐƯỢC DỪNG LẠI** để hỏi API key hay `DATABASE_URL` giữa chừng!
> - **Lazy Env Validation (`src/lib/env.ts`):** Tuyệt đối không ném lỗi (throw) ở top-level module khi biến môi trường chưa có — bảo đảm `pnpm exec tsc --noEmit`, `pnpm test`, `pnpm lint`, và `pnpm build` chạy thành công **100% offline không cần `.env.local` thật**. Chỉ kiểm tra env tại thời điểm runtime gọi DB / AI / Auth và trả về thông báo hướng dẫn rõ ràng.
> - **Bỏ qua bước đẩy DB live nếu chưa có `DATABASE_URL` thật:** Ở Phase 1, nếu `.env.local` chưa có `DATABASE_URL` thật, AI vẫn tạo đầy đủ `schema.ts`, `drizzle/rls-policies.sql`, `seed.ts`, kiểm tra `drizzle-kit generate` (sinh SQL migration hợp lệ) và `tsc --noEmit`, **không dừng vì thiếu DB live**.
> - **Bàn giao cuối cùng (Phase 7):** Tạo file `SETUP_AND_TEST.md` ở gốc dự án hướng dẫn người dùng đúng 4 bước để điền `.env.local`, chạy `pnpm db:push`, `pnpm db:seed --demo`, `pnpm dev` và test ngay!

### Phase 0: Khởi tạo Workspace, Git Remote, Dependencies, Skills & Guardrails
1. Mở hoặc clone thư mục dự án nối vào GitHub remote chính thức tại `D:\Github Clone\Money-Management`:
   ```powershell
   cd "D:\Github Clone\Money-Management"
   ```
   *(Nếu chưa clone, dùng GitHub Desktop clone `https://github.com/vuhaninh20102004/Money-Management.git` vào `D:\Github Clone\Money-Management`).*
2. Khởi tạo Next.js (App Router, TypeScript, Tailwind CSS v4, `src/` directory, import alias `@/*`):
   ```powershell
   pnpm create next-app@latest . --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-pnpm --yes
   ```
3. Khởi tạo `shadcn/ui` với chế độ mặc định không cần tương tác (`-d`):
   ```powershell
   pnpm dlx shadcn@latest init -d
   ```
   Cài sẵn bộ component cốt lõi: `button`, `card`, `input`, `badge`, `dialog`, `sheet`, `select`, `tabs`, `table`, `calendar`, `popover`, `separator`, `skeleton`, `scroll-area`, `switch`, `dropdown-menu`, `sonner`.
4. Cài đặt toàn bộ dependencies cần thiết trong 1 lệnh duy nhất:
   ```powershell
   pnpm add drizzle-orm postgres @supabase/supabase-js @supabase/ssr ai @ai-sdk/google @ai-sdk/react zod date-fns @date-fns/tz lucide-react recharts papaparse clsx tailwind-merge
   pnpm add -D drizzle-kit tsx vitest @vitejs/plugin-react @types/papaparse
   ```
5. Cài đặt Agent Skills từ GitHub (tùy chọn chạy ngay nếu máy có mạng):
   ```powershell
   npx skills add vercel-labs/agent-skills
   npx skills add supabase/agent-skills
   npx skills add anthropics/skills
   ```
6. Tạo các file nền tảng:
   - `AGENTS.md` & `.agents/skills/vn-bank-parser/SKILL.md`
   - `.env.example` và `src/lib/env.ts` (validate biến môi trường, cho phép lỗi rõ ràng nếu thiếu key).
   - `src/lib/money.ts` & `src/lib/timezone.ts` (khóa `Asia/Ho_Chi_Minh`).
   - `vitest.config.ts` và script `"test": "vitest run"`, `"db:push": "drizzle-kit push"`, `"db:seed": "tsx src/db/seed.ts"` trong `package.json`.
- **Verification Gate 0:** Chạy `pnpm exec tsc --noEmit` và `pnpm build` thành công 0 lỗi.

---

### Phase 1: Thiết kế Database Schema, Migration & Seed Data
1. Viết đầy đủ `src/db/schema.ts` theo ERD ở Mục 5 (7 bảng + đầy đủ Foreign Keys + Unique Index cho `idempotency_key` + Composite Indexes).
2. Viết `src/db/index.ts` cấu hình kết nối Drizzle PostgreSQL tối ưu cho Serverless/Next.js (`prepare: false` khi dùng Supabase Transaction Pooler port 6543).
3. Tạo file SQL bổ sung `drizzle/rls-policies.sql` bật RLS trên toàn bộ bảng và kích hoạt Supabase Realtime (`ALTER PUBLICATION supabase_realtime ADD TABLE transactions, bank_accounts;`).
4. Viết `src/db/seed.ts` (idempotent — chạy nhiều lần không tạo rác):
   - Nạp 12 danh mục thu/chi chuẩn Việt Nam (`Lương & Thưởng`, `Khách hàng chuyển`, `Thu nợ / Hoàn tiền`, `Ăn uống & Cafe`, `Nhà cửa & Hóa đơn`, `Di chuyển`, `Mua sắm`, `Chuyển nội bộ`, `Chưa phân loại`...).
   - Tùy chọn cờ `--demo`: nạp 2 tài khoản mẫu (`Vietcombank`, `MBBank`) + 60 ngày giao dịch mẫu (~120 giao dịch thực tế có nội dung chuyển khoản kiểu Việt Nam để test biểu đồ, bộ lọc và AI ngay lập tức).
5. Nếu `.env.local` đã có `DATABASE_URL` thật → chạy `pnpm db:push` và `pnpm db:seed`. Nếu chưa có `.env.local` thật (Chế độ Autonomous Build-First) → chạy `pnpm exec drizzle-kit generate` để xác nhận toàn bộ SQL migration hợp lệ rồi chuyển thẳng sang Phase 2.
- **Verification Gate 1:** `pnpm exec drizzle-kit generate` (hoặc `pnpm db:push`) thành công; `pnpm exec tsc --noEmit` đạt 0 lỗi.

---

### Phase 2: Bảo Mật Cá Nhân (Single-User Auth) & App Shell
1. Cấu hình Supabase SSR Client (`src/lib/supabase/client.ts`, `server.ts`, `middleware.ts`).
2. Viết `src/middleware.ts`:
   - Bảo vệ toàn bộ các trang Dashboard và API nội bộ (`/`, `/analytics`, `/people`, `/import`, `/settings`, `/api/transactions/*`, `/api/chat`).
   - Cho phép đi qua riêng các webhook endpoint (`/api/webhooks/*`) vì chúng dùng xác thực Secret riêng (không dùng cookie trình duyệt).
   - Kiểm tra chặt `user.email === process.env.ALLOWED_OWNER_EMAIL` — nếu bất kỳ email lạ nào đăng nhập, lập tức từ chối (`403`) và đăng xuất.
3. Xây dựng trang `/login` gọn đẹp (Email + Password) và App Shell (`src/app/(dashboard)/layout.tsx`) gồm Sidebar cho Desktop, Bottom Navigation cho Mobile, nút mở nhanh **Trợ lý AI**, và cấu hình **PWA (`src/app/manifest.ts`)**.
- **Verification Gate 2:** Chưa đăng nhập truy cập `/` tự chuyển về `/login`; gọi `/api/transactions` chưa login trả về `401`; đăng nhập đúng email chủ sở hữu vào được Dashboard.

---

### Phase 3: Bộ Động Cơ Nạp Email-to-Webhook (ACB ONE + Parser Registry)
1. Viết `src/lib/security.ts`: so sánh `x-webhook-secret` bằng `crypto.timingSafeEqual` chống timing attack.
2. Viết `src/lib/ingestion/email-parsers/acb-parser.ts` & `registry.ts`:
   - Tự nhận diện email từ `mailalert@acb.com.vn` (bóc tách chính xác cả mẫu tiếng Việt lẫn song ngữ Anh–Việt của ACB: tiền ghi có `+` / ghi nợ `-`, số tài khoản, số dư khả dụng mới, ngày giờ giao dịch chuẩn `UTC+7`, nội dung chuyển khoản).
   - Thiết kế chuẩn interface `EmailBankParser` để sau này thêm ngân hàng khác chỉ cần đăng ký thêm 1 dòng vào `registry.ts`.
3. Viết `src/lib/ingestion/vn-content-parser.ts`:
   - Regex tách tên người gửi (`counterpartyRaw`) và nội dung chuyển khoản sạch (`cleanContent`) từ chuỗi chuyển khoản ngân hàng VN / NAPAS 247.
4. Viết `src/lib/ingestion/ai-enricher.ts`:
   - Dùng `generateObject` (`ai` + `@ai-sdk/google` `gemini-2.5-flash`) với Zod schema làm tầng dự phòng khi mẫu email thay đổi bất ngờ hoặc cần gợi ý danh mục/tên người gửi.
   - Bọc `try/catch` an toàn: nếu AI timeout/lỗi quota, giao dịch vẫn được lưu thành công từ tầng Regex, không bao giờ làm rớt giao dịch.
5. Viết `src/lib/ingestion/ingest-service.ts`:
   - Quy trình Atomic: Ghi `webhook_logs` → Kiểm tra `idempotency_key` → Áp dụng `categorization_rules` & khớp `counterparties` → Chèn `transactions` (`ON CONFLICT DO NOTHING`) → Cập nhật `current_balance_vnd` của `bank_accounts`.
6. Xây dựng 2 Endpoint & 1 Apps Script sẵn dùng:
   - `POST /api/webhooks/email`
   - `POST /api/dev/simulate` (tạo 1 email biến động số dư mẫu chuẩn `mailalert@acb.com.vn` đẩy qua đúng pipeline thật để test).
   - `scripts/gmail-bank-forwarder.gs` (Google Apps Script hoàn chỉnh: đọc nhãn `BankAlerts`, bỏ qua mail đã gắn nhãn `BankAlerts/Synced`, bắn POST kèm `x-webhook-secret`, thành công mới gắn nhãn `Synced`).
7. Viết Unit Tests trong `src/__tests__/`:
   - `acb-email-parser.test.ts` (test đầy đủ các mẫu email ghi có / ghi nợ thật của `mailalert@acb.com.vn`).
   - `vn-content-parser.test.ts` & `timezone.test.ts` & `ingest-idempotency.test.ts`.
- **Verification Gate 3:** `pnpm test` đạt 100% pass; chạy `scripts/test-webhook.ps1` bắn thử email ACB vào server local trả `200 OK`, bắn lại lần 2 trả `duplicate: true`.

---

### Phase 4: Bộ Truy Vấn Thống Kê Chính Xác & Giao Diện Dashboard Trực Quan
1. Viết `src/lib/analytics/queries.ts` (dùng chung cho cả giao diện lẫn AI Tools — bảo đảm 1 nguồn sự thật duy nhất):
   - `getCashflowSummary`, `getTransactionsWithSummary`, `getDailySeries`, `getCounterpartyStats`, `getCategoryBreakdown`, `comparePeriods`.
   - Tất cả câu lệnh lọc ngày dùng mốc `UTC+7` từ `src/lib/timezone.ts`, loại trừ các giao dịch có `is_excluded = true` (và tùy chọn bật/tắt `is_internal_transfer`).
2. Xây dựng API `GET/POST /api/transactions` và `PATCH/DELETE /api/transactions/[id]`.
3. Xây dựng Trang Chủ (`src/app/(dashboard)/page.tsx`) với trải nghiệm vượt trội app ngân hàng:
   - **KPI Strip (4 thẻ):** Tiền vào hôm nay (+% so với hôm qua), Tiền ra hôm nay, Dòng tiền ròng hôm nay, Tổng số dư hiện tại.
   - **Smart Filter Bar:** Nút chọn nhanh (`Hôm nay`, `Hôm qua`, `7 ngày`, `Tháng này`, `Tùy chọn khoảng ngày`), lọc `Vào/Ra`, lọc `Ngân hàng`, lọc `Danh mục`, ô tìm kiếm nhanh theo tên/nội dung/số tiền.
   - **Live Filtered Summary Banner:** Hiển thị ngay tổng tiền Vào / Ra / Ròng & số lượng giao dịch của **chính bộ lọc hiện tại**.
   - **Transaction Feed gom nhóm theo ngày:** Mỗi ngày có thanh header hiển thị tổng thu/chi của riêng ngày đó; từng dòng hiển thị tên người gửi sạch, badge ngân hàng, tag danh mục bấm đổi trực tiếp, giờ giao dịch, số tiền `tabular-nums`.
   - **Slide-over Detail Drawer:** Bấm vào giao dịch xem nguyên văn tin nhắn gốc, sửa **Tên gợi nhớ (Alias)** (có nút *"Áp dụng cho mọi giao dịch cùng người này"*), đổi danh mục, ghi chú, hoặc tick *"Chuyển khoản nội bộ"*.
   - **Realtime Subscription:** Kết nối Supabase Realtime nghe sự kiện `INSERT` trên bảng `transactions` → tự động cập nhật bảng, nhảy KPI và hiện thông báo Toast: *"💰 +500.000đ từ Nguyễn Văn A"*.
- **Verification Gate 4:** Mở trình duyệt test lọc theo ngày/tên/loại giao dịch, kiểm tra tổng trên Summary Banner khớp tuyệt đối với tổng từng dòng; bắn 1 webhook giả lập thấy UI tự nhảy số không cần tải lại trang.

---

### Phase 5: Trợ Lý AI Tính Toán Thu Chi (AI Financial Assistant)
1. Xây dựng `src/app/api/chat/route.ts`:
   - Dùng `streamText` (`ai` + `@ai-sdk/google` `gemini-2.5-flash`) với `maxSteps: 5`.
   - System prompt tiếng Việt ngắn gọn, chuẩn mực tài chính: luôn gọi công cụ SQL để lấy số liệu, luôn định dạng tiền kiểu `1.250.000 đ`, luôn ghi rõ khoảng thời gian đã truy vấn theo giờ Việt Nam (`UTC+7`), tuyệt đối không bịa số.
   - Đăng ký đủ 5 Typed Tools ở Mục 7.3 gọi vào `src/lib/analytics/queries.ts`.
   - Lưu lịch sử hội thoại vào `ai_chat_sessions` & `ai_chat_messages`.
2. Xây dựng Giao diện Trợ Lý AI (`src/components/ai/AiAssistantDrawer.tsx`):
   - Mở dạng Side Drawer trên Desktop / Full Sheet trên Mobile từ mọi màn hình (phím tắt `Ctrl+K` / `Cmd+K`).
   - Thanh **Gợi ý 1 chạm (Quick Prompts):**
     - *"Tổng tiền vào/ra hôm nay?"*
     - *"Hôm nay ai đã chuyển tiền cho tôi?"*
     - *"Top 5 người chuyển tiền nhiều nhất tháng này"*
     - *"So sánh thu chi tuần này và tuần trước"*
   - Hiển thị **Mini Result Card** (bảng tóm tắt / KPI nhỏ gọn) ngay khi Tool trả kết quả, kèm trạng thái đang tra cứu trực quan.
- **Verification Gate 5:** Hỏi AI *"Hôm nay tổng tiền vào là bao nhiêu và gồm những ai?"* → Kiểm tra AI gọi đúng tool `getCashflowSummary` / `searchTransactions` và con số AI trả lời **khớp chính xác 100%** với KPI hiển thị trên Dashboard.

---

### Phase 6: Trang Phân Tích, Danh Bạ Người Gửi, Import Sao Kê & Cài Đặt
1. **Trang Biểu đồ (`/analytics`):** Biểu đồ cột Thu vs Chi theo ngày/tuần/tháng (Recharts), biểu đồ tỷ trọng danh mục chi tiêu, xu hướng số dư.
2. **Trang Người gửi / Đối tác (`/people`):** Gom nhóm theo từng người (tổng tiền họ đã chuyển vào, tổng tiền mình chuyển ra, số lần giao dịch, bấm vào để xem toàn bộ lịch sử với người đó & đặt Alias).
3. **Trang Nhập Sao Kê & Mô Phỏng (`/import`):**
   - Kéo-thả file CSV/Excel xuất từ ngân hàng → tự ánh xạ cột (Ngày, Số tiền, Loại, Nội dung) → xem trước & kiểm tra trùng lặp → bấm Import.
   - Khu vực **Webhook Simulator** (chỉ hiện khi `NEXT_PUBLIC_ENABLE_DEV_SIMULATOR=true`) có nút bấm tạo giao dịch giả lập email `mailalert@acb.com.vn` ngay trên giao diện.
4. **Trang Cài Đặt (`/settings`):**
   - Hiển thị sẵn URL `POST /api/webhooks/email` + hướng dẫn copy-paste đoạn code Google Apps Script & Gmail Filter cho ACB ONE.
   - Quản lý Tài khoản ACB ONE & Luật tự động gắn tag (`categorization_rules` — VD: chứa `"TIEN HANG"` → tự gắn tag `Khách hàng chuyển`).
   - Bảng **Webhook Logs** xem 50 lần nhận email webhook gần nhất (xanh/đỏ, xem JSON lỗi nếu có để tự debug cực dễ).
- **Verification Gate 6:** Import thử 1 file CSV mẫu 20 dòng (trong đó có 3 dòng trùng) → hệ thống chỉ nhập đúng 17 dòng mới; tạo 1 rule mới và kiểm tra giao dịch mới tự động nhận đúng tag.

---

### Phase 7: Kiểm Thử Cuối, Đóng Gói PWA & Triển Khai Production (Vercel)
1. Chạy toàn bộ bộ kiểm thử & chất lượng mã nguồn:
   ```powershell
   pnpm exec tsc --noEmit
   pnpm lint
   pnpm test
   pnpm build
   ```
2. Rà soát bảo mật:
   - Xác nhận không lộ `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `EMAIL_WEBHOOK_SECRET` ra client bundle.
   - Xác nhận `NEXT_PUBLIC_ENABLE_DEV_SIMULATOR="false"` trên môi trường Production.
3. Deploy lên Vercel:
   - Đẩy repo lên GitHub (`Money-Management.git`) → Kết nối Vercel → Điền các biến môi trường Production.
   - Lấy URL HTTPS chính thức (VD: `https://money-management.vercel.app`).
4. Kết nối Email ACB ONE thật (Bước cuối của người dùng):
   - Dán URL `https://<domain>/api/webhooks/email` và `EMAIL_WEBHOOK_SECRET` vào Google Apps Script (bật Trigger 1 phút).
   - Tạo Gmail Filter `from:mailalert@acb.com.vn` → Skip Inbox + Label `BankAlerts`.
   - Tự chuyển thử `10.000đ` vào tài khoản ACB ONE → kiểm tra trong vòng 15–60 giây giao dịch xuất hiện trên Web/PWA và AI đọc đúng ngay lập tức!

---

## 9. Kế Hoạch Tương Lai (Upcoming Roadmap — v2+): Trang Quản Lý Tiền Tổng Đa Tài Khoản & Đa Ví (Unified Money Hub)

> [!NOTE]
> **Thiết kế sẵn cho tương lai (Zero-Rewrite Foundation):** Ngay từ **Phase 1 của v1**, các cột `account_type`, `sync_method`, `credit_limit_vnd`, `include_in_net_worth` (bảng `bank_accounts`) và `transfer_pair_id` (bảng `transactions`) đã được đặt sẵn trong Schema. Nhờ vậy khi nâng cấp lên v2, bạn **không phải đập đi xây lại Database**.

### 9.1. Tầm Nhìn: Một Trang Quản Lý Tiền Tổng Hợp Nhất (`/wealth`)
Mở rộng từ ứng dụng đọc chuyển khoản ngân hàng đơn lẻ thành **Trung tâm quản lý tổng tài sản cá nhân (Personal Net Worth & Multi-Wallet Hub)** gom mọi nguồn tiền về một màn hình duy nhất:
- **6 nhóm nguồn tiền:** Tài khoản Ngân hàng (`bank`), Ví điện tử — MoMo / ZaloPay / ShopeePay (`ewallet`), Thẻ tín dụng (`credit_card`), Tiền mặt (`cash`), Sổ tiết kiệm / Quỹ dự phòng (`savings`), Đầu tư — Chứng khoán / Vàng / Crypto (`investment`).
- **Tổng tài sản ròng thực tế:** `Total Net Worth = Tổng (Ngân hàng + Ví + Tiền mặt + Tiết kiệm + Đầu tư) - Tổng Dư nợ Thẻ tín dụng`.
- **Chuyển đổi góc nhìn 1 chạm:** Xem dòng tiền **Hợp nhất tất cả các ví (Global View)** hoặc bấm vào từng ví/tài khoản riêng để soi chi tiết.

### 9.2. Giải Pháp Thêm Nhiều Tài Khoản / Ví Mà KHÔNG Cần Liên Kết Từng Bên Thứ 3 (Zero-3rd-Party Strategy)
Nếu bạn có 5–10 tài khoản/ví mà cái nào cũng phải đăng ký SePay/Casso/PayOS thì vừa tốn phí, vừa bất tiện, lại không hỗ trợ ví điện tử hay thẻ tín dụng. Giải pháp tối ưu là **mô hình "1 Đầu Mối Gom Tất Cả" (Single Capture Hub)** kết hợp theo tần suất giao dịch của từng nguồn tiền:

| Nhóm nguồn tiền | Cơ chế đồng bộ khuyên dùng | Cách thêm tài khoản/ví mới | Cần nối nhiều bên thứ 3? |
| :--- | :--- | :--- | :--- |
| **Ngân hàng chính (cần real-time 24/7)** | **1. Một tài khoản SePay duy nhất** | Thêm tài khoản ngân hàng ngay trong trang quản trị SePay — trỏ về cùng 1 Webhook `/api/webhooks/sepay`. Miễn phí giao dịch tiền ra. | Chỉ 1 tài khoản SePay duy nhất |
| **Ví điện tử (MoMo, ZaloPay, ShopeePay) & Thẻ tín dụng / Bank phụ** | **2. AI Vision Chụp màn hình + Thả sao kê CSV/PDF** | Cuối ngày/cuối tuần chụp ảnh lịch sử giao dịch hoặc thả file sao kê vào app → Gemini Vision tự bóc tách hàng loạt dòng & tự chống trùng lặp. | **Không** (0đ, 0 app chạy ngầm, 0 spam) |
| **Nhiều Ngân hàng phụ có gửi email biến động** *(tùy chọn)* | **3. Email-to-Webhook ẩn (Gmail phụ tắt chuông / Cloudflare Email Worker)** | Bật gửi email biến động số dư về email phụ chuyên dụng hoặc địa chỉ Cloudflare Worker → đẩy thẳng về `/api/webhooks/email`, không đụng Inbox chính. | **Không** (0đ, chạy 24/7 trên Cloud) |
| **Tiền mặt / Sổ tiết kiệm / Chứng khoán / Vàng / Crypto** | **4. AI Nhập nhanh + Balance Snapshot (Chốt số dư định kỳ)** | Nhắn 1 câu cho AI (*"Rút 2tr VCB sang tiền mặt"*) hoặc cuối tuần nhập 1 con số dư mới → hệ thống tự cập nhật biểu đồ Tổng tài sản. | **Không** |

### 9.3. Kiến Trúc Định Tuyến & Khớp Chuyển Khoản Nội Bộ Tự Động (v2 Engine)

```mermaid
flowchart LR
    subgraph SingleHub["Cac Kenh Nap Sach Se (Khong Spam)"]
        H1["SePay Webhook (1 Tai Khoan / Nhieu Bank)"]
        H2["AI Vision Chup Man Hinh / Sao Ke CSV"]
        H3["Email-to-Webhook An (Cloudflare / Gmail Phu)"]
        H4["Balance Snapshot (Tien Mat / Tiet Kiem / Dau Tu)"]
    end

    subgraph Router["Auto-Routing & Pairing Engine"]
        R1["Nhan dien Ngan Hang / Vi + So TK"]
        R2["Auto-Create hoac Match Account trong DB"]
        R3["Transfer Pair Detector (+-5 phut, cung so tien)"]
    end

    subgraph Wealth["Unified Money Hub (/wealth)"]
        W1["Total Net Worth & Phan Bo Tai San"]
        W2["Dong Tien Hop Nhat (Khong tinh trung noi bo)"]
        W3["AI Hoi Dap Da Vi"]
    end

    H1 --> R1
    H2 --> R1
    H3 --> R1
    H4 --> R2
    R1 --> R2 --> R3 --> W1
    R3 --> W2
    R3 --> W3
```

1. **Auto-Routing & Auto-Discovery (Tự nhận diện ví mới):**
   - Khi có thông báo lần đầu tiên từ 1 ngân hàng/ví chưa khai báo (VD: `MoMo` hoặc `Techcombank ...4321`), hệ thống **không làm rơi giao dịch** — tự động tạo tài khoản nháp (Pending Account) hoặc gắn vào nhóm khớp `provider_code`, sau đó hiện 1 nút thông báo trên UI để bạn xác nhận tên hiển thị & số dư đầu kỳ.
2. **Add Account Wizard 30 giây trên UI:**
   - Bước 1: Chọn loại nguồn tiền (`Ngân hàng`, `Ví điện tử`, `Thẻ tín dụng`, `Tiền mặt`, `Tiết kiệm/Đầu tư`).
   - Bước 2: Chọn cách cập nhật (Copy Gmail Filter / Email-to-Webhook ẩn / AI Vision chụp màn hình / Hoặc chọn Thủ công & Snapshot).
   - Bước 3: Nhập số dư hiện tại → Xong!
3. **Tự động phát hiện chuyển tiền giữa các ví của chính mình (`Transfer Pairing`):**
   - Ví dụ: Nạp `1.000.000đ` từ `VCB` sang `MoMo` → Sinh ra 2 biến động (`VCB: -1tr`, `MoMo: +1tr`) trong vòng ±5 phút.
   - Engine tự nối 2 bản ghi bằng `transfer_pair_id` và đặt `is_internal_transfer = true`.
   - **Kết quả:** Số dư từng ví cập nhật đúng, **Tổng tài sản không đổi**, và báo cáo Thu/Chi không bao giờ bị cộng khống 1 triệu thu + 1 triệu chi!

### 9.4. Lộ Trình Triển Khai Upcoming (Phase 8 & Phase 9 — Chạy Sau Khi Hoàn Thiện v1)
- **Phase 8 — Mở Rộng Email Parsers Đa Ngân Hàng & AI Vision Chụp Màn Hình:**
  1. Bổ sung thêm các parser vào `src/lib/ingestion/email-parsers/` cho các ngân hàng có email biến động (TPBank, VPBank, Techcombank, VIB, Timo...).
  2. Viết bộ `transfer-pair-detector.ts` tự động ghép cặp giao dịch chuyển khoản nội bộ giữa các ví/tài khoản của chính bạn.
  3. Bổ sung tính năng **AI Multimodal Input** trong khung chat: gõ nhanh câu tự nhiên (*"Chi 80k đổ xăng tiền mặt"*) hoặc upload ảnh chụp màn hình lịch sử giao dịch (MoMo/ZaloPay/Thẻ tín dụng) để Gemini Vision trích xuất và chống trùng lặp tự động.
- **Phase 9 — Giao Diện Quản Lý Tiền Tổng (`/wealth`) & Multi-Wallet AI Tools:**
  1. Xây dựng trang `/wealth`: Thẻ **Tổng Tài Sản Ròng (Net Worth)**, danh sách thẻ ví chia theo nhóm (*Thanh khoản / Tiết kiệm & Đầu tư / Dư nợ Thẻ tín dụng*), nút **Chốt số dư nhanh (Snapshot)** và **Wizard Thêm Nguồn Tiền 3 bước**.
  2. Cập nhật bộ lọc Dashboard & Analytics hỗ trợ lọc **Tất cả nguồn tiền** hoặc chọn nhiều ví cùng lúc.
  3. Nâng cấp AI Assistant thêm 2 tool mới: `getNetWorthBreakdown` (*"Tổng tiền tất cả các ví hiện tại là bao nhiêu? Tiền đang nằm ở đâu nhiều nhất?"*) và `recordManualOrTransferTransaction` (*"Ghi giúp tôi vừa chuyển 3 triệu từ MB sang tiền mặt"*).

---

## 10. Prompt Khởi Chạy Nhanh Cho AI (Chạy Tự Động 100% Từ Đầu Đến Cuối)

Mở thư mục `D:\Github Clone\Money-Management` làm Workspace trong Antigravity rồi gửi đúng lệnh sau (khuyên dùng kèm `/goal` để AI chạy xuyên suốt kỹ lưỡng đến khi build & test xanh 100%):

> *"Hãy triển khai dự án **Money-Management** tuân thủ tuyệt đối `IMPLEMENTATION_PLAN.md` — CHỈ triển khai bản **v1 (Phase 0 đến Phase 7)** theo phương thức **Email-to-Webhook** (kiến trúc Email Parser Registry mở rộng, trước mắt làm chuẩn cho 1 ngân hàng **ACB ONE** `mailalert@acb.com.vn` + Google Apps Script + Dev Simulator + AI Assistant; tạm dừng chưa làm phần Upcoming Phase 8–9 nhưng giữ sẵn các cột DB mở rộng ở Phase 1).*
> *Chạy ở chế độ **Autonomous Build-First Mode**: KHÔNG dừng lại để hỏi `.env.local` hay API key giữa chừng; dùng lazy env validation để toàn bộ `tsc --noEmit`, `lint`, `vitest`, `drizzle-kit generate` và `next build` đều pass 100% offline. Cuối cùng tạo file `SETUP_AND_TEST.md` hướng dẫn tôi điền `.env.local` và chạy test ngay."*
