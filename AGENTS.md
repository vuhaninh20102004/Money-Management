<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

---

# BankPulse Personal (Money-Management) — Immutable AI Agent Rules

1. **Nguyên tắc vàng Fintech — "AI hiểu ý, SQL tính tiền":**
   - **TUYỆT ĐỐI KHÔNG** để LLM tự cộng trừ danh sách giao dịch bằng text.
   - Mọi phép cộng tổng, so sánh kỳ, xếp hạng đối tác và tỷ trọng danh mục phải truy vấn trực tiếp qua `src/lib/analytics/queries.ts` (SQL Aggregation trên PostgreSQL / Drizzle ORM).

2. **Kiểu dữ liệu tiền tệ (`bigint` VND):**
   - Mọi số tiền lưu trong DB (`BIGINT`) và xử lý trong TypeScript dưới dạng `bigint` (đơn vị đồng chẵn VND).
   - Cấm dùng `FLOAT` / `DOUBLE` để lưu trữ hay cộng dồn tiền tệ. Luôn dùng `src/lib/money.ts` để parse và format kiểu `1.250.000 đ`.

3. **Múi giờ khóa cứng `Asia/Ho_Chi_Minh` (`UTC+7`):**
   - Tất cả các khái niệm *Hôm nay, Hôm qua, Tuần này, Tháng này* và ranh giới ngày `00:00:00` – `23:59:59.999` phải tính theo `Asia/Ho_Chi_Minh` thông qua `src/lib/timezone.ts`.

4. **Chống trùng lặp giao dịch tuyệt đối (Idempotency):**
   - Mọi giao dịch đi vào qua Email Webhook (`POST /api/webhooks/email`), CSV Import hay Dev Simulator đều phải sinh `idempotency_key` duy nhất và ghi qua `ON CONFLICT DO NOTHING`.

5. **Lazy Environment Validation (Zero-Block Offline Build):**
   - Không bao giờ `throw` lỗi thiếu biến môi trường ở top-level module import. Mọi lệnh `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test`, `pnpm exec drizzle-kit generate`, `pnpm build` phải chạy xanh 100% kể cả khi chưa có `.env.local`.

6. **Bảo mật Single-User & Webhook:**
   - Chỉ duy nhất email trùng khớp `ALLOWED_OWNER_EMAIL` mới được phép truy cập Dashboard và API nội bộ.
   - Webhook xác thực `x-webhook-secret` bằng `crypto.timingSafeEqual` (`src/lib/security.ts`), không lộ bất kỳ secret server nào ra client bundle.
