import fs from "node:fs";
if (fs.existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  bankAccounts,
  categories,
  categorizationRules,
  counterparties,
  transactions,
  type CategoryDirection,
  type RuleMatchType,
} from "@/db/schema";
import { sha256Hex } from "@/lib/security";
import { toVnTzDate, VN_TIMEZONE } from "@/lib/timezone";
import { TZDate } from "@date-fns/tz";
import { subDays } from "date-fns";

export const DEFAULT_CATEGORIES: Array<{
  slug: string;
  name: string;
  direction: CategoryDirection;
  colorHex: string;
  iconName: string;
  isSystem: boolean;
}> = [
  {
    slug: "salary-bonus",
    name: "Lương & Thưởng",
    direction: "in",
    colorHex: "#10b981",
    iconName: "briefcase",
    isSystem: true,
  },
  {
    slug: "customer-payment",
    name: "Khách hàng chuyển",
    direction: "in",
    colorHex: "#059669",
    iconName: "store",
    isSystem: true,
  },
  {
    slug: "debt-refund",
    name: "Thu nợ / Hoàn tiền",
    direction: "in",
    colorHex: "#14b8a6",
    iconName: "hand-coins",
    isSystem: true,
  },
  {
    slug: "investment-interest",
    name: "Lãi & Đầu tư",
    direction: "in",
    colorHex: "#0ea5e9",
    iconName: "trending-up",
    isSystem: true,
  },
  {
    slug: "food-cafe",
    name: "Ăn uống & Cafe",
    direction: "out",
    colorHex: "#f97316",
    iconName: "utensils",
    isSystem: true,
  },
  {
    slug: "housing-bills",
    name: "Nhà cửa & Hóa đơn",
    direction: "out",
    colorHex: "#ef4444",
    iconName: "home",
    isSystem: true,
  },
  {
    slug: "transport",
    name: "Di chuyển",
    direction: "out",
    colorHex: "#eab308",
    iconName: "car",
    isSystem: true,
  },
  {
    slug: "shopping",
    name: "Mua sắm",
    direction: "out",
    colorHex: "#ec4899",
    iconName: "shopping-bag",
    isSystem: true,
  },
  {
    slug: "health-personal",
    name: "Sức khỏe & Cá nhân",
    direction: "out",
    colorHex: "#8b5cf6",
    iconName: "heart-pulse",
    isSystem: true,
  },
  {
    slug: "business-supply",
    name: "Nhập hàng & Vận hành",
    direction: "out",
    colorHex: "#6366f1",
    iconName: "package",
    isSystem: true,
  },
  {
    slug: "internal-transfer",
    name: "Chuyển nội bộ",
    direction: "both",
    colorHex: "#64748b",
    iconName: "arrow-left-right",
    isSystem: true,
  },
  {
    slug: "uncategorized",
    name: "Chưa phân loại",
    direction: "both",
    colorHex: "#94a3b8",
    iconName: "help-circle",
    isSystem: true,
  },
];

const DEFAULT_RULES: Array<{
  pattern: string;
  matchType: RuleMatchType;
  directionFilter: CategoryDirection;
  categorySlug: string;
  priority: number;
}> = [
  {
    pattern: "LUONG",
    matchType: "contains",
    directionFilter: "in",
    categorySlug: "salary-bonus",
    priority: 10,
  },
  {
    pattern: "TIEN HANG",
    matchType: "contains",
    directionFilter: "in",
    categorySlug: "customer-payment",
    priority: 20,
  },
  {
    pattern: "THANH TOAN DON",
    matchType: "contains",
    directionFilter: "in",
    categorySlug: "customer-payment",
    priority: 25,
  },
  {
    pattern: "TIEN COC",
    matchType: "contains",
    directionFilter: "in",
    categorySlug: "customer-payment",
    priority: 28,
  },
  {
    pattern: "TRA NO",
    matchType: "contains",
    directionFilter: "in",
    categorySlug: "debt-refund",
    priority: 30,
  },
  {
    pattern: "HOAN TIEN",
    matchType: "contains",
    directionFilter: "in",
    categorySlug: "debt-refund",
    priority: 32,
  },
  {
    pattern: "HIGHLANDS",
    matchType: "contains",
    directionFilter: "out",
    categorySlug: "food-cafe",
    priority: 40,
  },
  {
    pattern: "GRABFOOD",
    matchType: "contains",
    directionFilter: "out",
    categorySlug: "food-cafe",
    priority: 42,
  },
  {
    pattern: "CAFE",
    matchType: "contains",
    directionFilter: "out",
    categorySlug: "food-cafe",
    priority: 45,
  },
  {
    pattern: "AN TRUA",
    matchType: "contains",
    directionFilter: "out",
    categorySlug: "food-cafe",
    priority: 46,
  },
  {
    pattern: "GRAB",
    matchType: "contains",
    directionFilter: "out",
    categorySlug: "transport",
    priority: 50,
  },
  {
    pattern: "XANG",
    matchType: "contains",
    directionFilter: "out",
    categorySlug: "transport",
    priority: 52,
  },
  {
    pattern: "TIEN DIEN",
    matchType: "contains",
    directionFilter: "out",
    categorySlug: "housing-bills",
    priority: 55,
  },
  {
    pattern: "TIEN NHA",
    matchType: "contains",
    directionFilter: "out",
    categorySlug: "housing-bills",
    priority: 56,
  },
  {
    pattern: "SHOPEE",
    matchType: "contains",
    directionFilter: "out",
    categorySlug: "shopping",
    priority: 60,
  },
  {
    pattern: "NHAP HANG",
    matchType: "contains",
    directionFilter: "out",
    categorySlug: "business-supply",
    priority: 62,
  },
];

export async function runSeed(options: { withDemo?: boolean } = {}) {
  const db = getDb();

  console.log("🌱 [Seed] Đang khởi tạo 12 danh mục thu/chi chuẩn Việt Nam...");
  for (const cat of DEFAULT_CATEGORIES) {
    await db
      .insert(categories)
      .values(cat)
      .onConflictDoUpdate({
        target: categories.slug,
        set: {
          name: cat.name,
          direction: cat.direction,
          colorHex: cat.colorHex,
          iconName: cat.iconName,
          isSystem: cat.isSystem,
        },
      });
  }

  const allCategories = await db.select().from(categories);
  const categoryMap = new Map(allCategories.map((c) => [c.slug, c.id]));

  console.log("📏 [Seed] Đang khởi tạo bộ luật phân loại tự động (Rules)...");
  const existingRules = await db.select().from(categorizationRules);
  const existingRuleKeys = new Set(
    existingRules.map((r) => `${r.pattern}::${r.directionFilter}`)
  );

  for (const rule of DEFAULT_RULES) {
    const key = `${rule.pattern}::${rule.directionFilter}`;
    const catId = categoryMap.get(rule.categorySlug);
    if (!existingRuleKeys.has(key) && catId) {
      await db.insert(categorizationRules).values({
        pattern: rule.pattern,
        matchType: rule.matchType,
        directionFilter: rule.directionFilter,
        categoryId: catId,
        priority: rule.priority,
        isActive: true,
      });
    }
  }

  if (!options.withDemo) {
    console.log("✅ [Seed] Hoàn tất nạp danh mục & luật mặc định (chế độ chuẩn).");
    return;
  }

  console.log("🏦 [Seed --demo] Đang nạp tài khoản ACB ONE + tài khoản phụ & 60 ngày giao dịch mẫu...");

  const demoAccounts = [
    {
      accountType: "bank" as const,
      bankCode: "ACB",
      bankName: "ACB ONE",
      accountNumber: "19876543",
      displayName: "ACB ONE Kinh Doanh Chính",
      syncMethod: "gmail_script" as const,
      currentBalanceVnd: 86_450_000n,
      includeInNetWorth: true,
      lastSyncedAt: new Date(),
      isActive: true,
    },
    {
      accountType: "bank" as const,
      bankCode: "VCB",
      bankName: "Vietcombank",
      accountNumber: "0071008899123",
      displayName: "Vietcombank Cá Nhân",
      syncMethod: "csv_import" as const,
      currentBalanceVnd: 34_200_000n,
      includeInNetWorth: true,
      lastSyncedAt: new Date(),
      isActive: true,
    },
    {
      accountType: "bank" as const,
      bankCode: "MB",
      bankName: "MBBank",
      accountNumber: "0909888777",
      displayName: "MBBank Dự Phòng",
      syncMethod: "csv_import" as const,
      currentBalanceVnd: 18_500_000n,
      includeInNetWorth: true,
      lastSyncedAt: new Date(),
      isActive: true,
    },
  ];

  for (const acc of demoAccounts) {
    await db
      .insert(bankAccounts)
      .values(acc)
      .onConflictDoUpdate({
        target: [bankAccounts.bankCode, bankAccounts.accountNumber],
        set: {
          displayName: acc.displayName,
          currentBalanceVnd: acc.currentBalanceVnd,
          lastSyncedAt: acc.lastSyncedAt,
        },
      });
  }

  const dbAccounts = await db.select().from(bankAccounts);
  const acbAccount = dbAccounts.find((a) => a.bankCode === "ACB")!;
  const vcbAccount = dbAccounts.find((a) => a.bankCode === "VCB") ?? acbAccount;

  const demoPeople = [
    {
      displayName: "Anh Minh (Đại lý Quận 1)",
      normalizedKey: "NGUYEN VAN MINH",
      catSlug: "customer-payment",
      notes: "Khách sỉ thanh toán định kỳ thứ 3 & thứ 6",
    },
    {
      displayName: "Chị Lan (Shop Mỹ Phẩm)",
      normalizedKey: "TRAN THI LAN",
      catSlug: "customer-payment",
      notes: "Đối tác đơn hàng online",
    },
    {
      displayName: "Lê Hoàng Nam",
      normalizedKey: "LE HOANG NAM",
      catSlug: "customer-payment",
      notes: "Khách lẻ thân thiết",
    },
    {
      displayName: "Công ty TNHH Minh Phát",
      normalizedKey: "CONG TY TNHH MINH PHAT",
      catSlug: "salary-bonus",
      notes: "Thanh toán hợp đồng dịch vụ hàng tháng",
    },
    {
      displayName: "Phạm Quốc Bảo",
      normalizedKey: "PHAM QUOC BAO",
      catSlug: "debt-refund",
      notes: "Bạn đồng nghiệp chia tiền ăn trưa",
    },
    {
      displayName: "Kho Sỉ Hoàng Gia",
      normalizedKey: "KHO SI HOANG GIA",
      catSlug: "business-supply",
      notes: "Nhà cung cấp nguyên vật liệu",
    },
    {
      displayName: "Chủ Nhà (Cô Hoa)",
      normalizedKey: "VO THI HOA",
      catSlug: "housing-bills",
      notes: "Tiền thuê mặt bằng & điện nước",
    },
    {
      displayName: "Highlands Coffee",
      normalizedKey: "HIGHLANDS COFFEE",
      catSlug: "food-cafe",
      notes: null,
    },
    {
      displayName: "Grab Việt Nam",
      normalizedKey: "GRAB VIET NAM",
      catSlug: "transport",
      notes: null,
    },
  ];

  for (const person of demoPeople) {
    await db
      .insert(counterparties)
      .values({
        displayName: person.displayName,
        normalizedKey: person.normalizedKey,
        defaultCategoryId: categoryMap.get(person.catSlug) ?? null,
        notes: person.notes,
      })
      .onConflictDoUpdate({
        target: counterparties.normalizedKey,
        set: {
          displayName: person.displayName,
          defaultCategoryId: categoryMap.get(person.catSlug) ?? null,
        },
      });
  }

  const dbPeople = await db.select().from(counterparties);
  const personMap = new Map(dbPeople.map((p) => [p.normalizedKey, p.id]));

  // Generate 60 days of deterministic realistic transactions (~126 rows)
  const nowVn = toVnTzDate(new Date());
  let runningBalance = 52_000_000n;
  let insertedCount = 0;

  const templates = [
    {
      direction: "in" as const,
      amountVnd: 3_500_000n,
      personKey: "NGUYEN VAN MINH",
      catSlug: "customer-payment",
      rawFn: (ref: string) =>
        `MBVCB.${ref}.091234.NGUYEN VAN MINH chuyen tien hang dot moi.CT tu 0123456789 NGUYEN VAN MINH toi 19876543`,
      clean: "chuyen tien hang dot moi",
    },
    {
      direction: "in" as const,
      amountVnd: 1_850_000n,
      personKey: "TRAN THI LAN",
      catSlug: "customer-payment",
      rawFn: (ref: string) =>
        `IBFT TRAN THI LAN thanh toan don hang ${ref.slice(-4)} - FT${ref}`,
      clean: "thanh toan don hang",
    },
    {
      direction: "in" as const,
      amountVnd: 920_000n,
      personKey: "LE HOANG NAM",
      catSlug: "customer-payment",
      rawFn: (ref: string) =>
        `GD QR NAPAS 247 ${ref} LE HOANG NAM ck tien coc don hang`,
      clean: "ck tien coc don hang",
    },
    {
      direction: "in" as const,
      amountVnd: 245_000n,
      personKey: "PHAM QUOC BAO",
      catSlug: "debt-refund",
      rawFn: () => `CHUYEN TIEN QUA ACB ONE - PHAM QUOC BAO tra no tien an trua`,
      clean: "tra no tien an trua",
    },
    {
      direction: "out" as const,
      amountVnd: 79_000n,
      personKey: "HIGHLANDS COFFEE",
      catSlug: "food-cafe",
      rawFn: (ref: string) => `GD QR NAPAS 247 FT${ref} HIGHLANDS COFFEE`,
      clean: "Thanh toán QR Highlands Coffee",
    },
    {
      direction: "out" as const,
      amountVnd: 145_000n,
      personKey: "GRAB VIET NAM",
      catSlug: "transport",
      rawFn: (ref: string) => `Thanh toan dich vu GrabCar / GrabFood GD ${ref}`,
      clean: "Thanh toan dich vu GrabCar / GrabFood",
    },
    {
      direction: "out" as const,
      amountVnd: 2_400_000n,
      personKey: "KHO SI HOANG GIA",
      catSlug: "business-supply",
      rawFn: (ref: string) =>
        `ACB ONE CK ${ref} KHO SI HOANG GIA thanh toan nhap hang`,
      clean: "thanh toan nhap hang",
    },
  ];

  for (let dayOffset = 59; dayOffset >= 0; dayOffset--) {
    const targetDay = subDays(nowVn, dayOffset);
    const y = targetDay.getFullYear();
    const m = targetDay.getMonth();
    const d = targetDay.getDate();

    // Monthly salary / contract & rent on specific days
    if (d === 5 || dayOffset === 2) {
      const amount = 18_500_000n;
      runningBalance += amount;
      const occurredAt = new Date(
        new TZDate(y, m, d, 9, 15, 0, 0, VN_TIMEZONE).getTime()
      );
      const ref = `ACB${y}${String(m + 1).padStart(2, "0")}${String(d).padStart(2, "0")}01`;
      const idempotencyKey = `demo:${sha256Hex(`${ref}:contract`)}`;
      const res = await db
        .insert(transactions)
        .values({
          bankAccountId: acbAccount.id,
          idempotencyKey,
          referenceCode: ref,
          direction: "in",
          amountVnd: amount,
          balanceAfterVnd: runningBalance,
          occurredAt,
          rawContent: `CONG TY TNHH MINH PHAT thanh toan phi dich vu thang ${m + 1}`,
          cleanContent: `thanh toan phi dich vu thang ${m + 1}`,
          counterpartyRaw: "CONG TY TNHH MINH PHAT",
          counterpartyId: personMap.get("CONG TY TNHH MINH PHAT") ?? null,
          categoryId: categoryMap.get("salary-bonus") ?? null,
          source: "email_webhook",
          isInternalTransfer: false,
          isExcluded: false,
        })
        .onConflictDoNothing()
        .returning({ id: transactions.id });
      if (res.length > 0) insertedCount++;
    }

    if (d === 10) {
      const amount = 8_500_000n;
      runningBalance -= amount;
      const occurredAt = new Date(
        new TZDate(y, m, d, 10, 30, 0, 0, VN_TIMEZONE).getTime()
      );
      const ref = `ACB${y}${String(m + 1).padStart(2, "0")}${String(d).padStart(2, "0")}02`;
      const idempotencyKey = `demo:${sha256Hex(`${ref}:rent`)}`;
      const res = await db
        .insert(transactions)
        .values({
          bankAccountId: acbAccount.id,
          idempotencyKey,
          referenceCode: ref,
          direction: "out",
          amountVnd: amount,
          balanceAfterVnd: runningBalance,
          occurredAt,
          rawContent: `CK VO THI HOA thanh toan tien nha va dien nuoc thang ${m + 1}`,
          cleanContent: `thanh toan tien nha va dien nuoc thang ${m + 1}`,
          counterpartyRaw: "VO THI HOA",
          counterpartyId: personMap.get("VO THI HOA") ?? null,
          categoryId: categoryMap.get("housing-bills") ?? null,
          source: "email_webhook",
          isInternalTransfer: false,
          isExcluded: false,
        })
        .onConflictDoNothing()
        .returning({ id: transactions.id });
      if (res.length > 0) insertedCount++;
    }

    // 2 daily transactions (ensuring today & yesterday always have rich inflow & outflow)
    const dailyCount = dayOffset <= 1 ? 3 : 2;
    for (let slot = 0; slot < dailyCount; slot++) {
      const tplIndex = (dayOffset * 3 + slot) % templates.length;
      const tpl = templates[tplIndex];
      const variance = BigInt(((dayOffset + slot * 7) % 5) * 50_000);
      const amount = tpl.amountVnd + variance;

      if (tpl.direction === "in") {
        runningBalance += amount;
      } else {
        runningBalance -= amount;
      }

      const hour = Math.min(8 + slot * 3, 20);
      const minute = (dayOffset * 7 + slot * 13) % 60;
      const occurredAt = new Date(
        new TZDate(y, m, d, hour, minute, 12, 0, VN_TIMEZONE).getTime()
      );
      const ref = `${y}${String(m + 1).padStart(2, "0")}${String(d).padStart(2, "0")}${slot}981`;
      const idempotencyKey = `demo:${sha256Hex(`${ref}:${tpl.personKey}:${slot}`)}`;
      const account = slot === 2 ? vcbAccount : acbAccount;

      const res = await db
        .insert(transactions)
        .values({
          bankAccountId: account.id,
          idempotencyKey,
          referenceCode: `ACB${ref}`,
          direction: tpl.direction,
          amountVnd: amount,
          balanceAfterVnd: runningBalance,
          occurredAt,
          rawContent: tpl.rawFn(ref),
          cleanContent: tpl.clean,
          counterpartyRaw: tpl.personKey,
          counterpartyId: personMap.get(tpl.personKey) ?? null,
          categoryId: categoryMap.get(tpl.catSlug) ?? null,
          source: "email_webhook",
          isInternalTransfer: false,
          isExcluded: false,
        })
        .onConflictDoNothing()
        .returning({ id: transactions.id });
      if (res.length > 0) insertedCount++;
    }
  }

  // Sync ACB balance to final runningBalance
  await db
    .update(bankAccounts)
    .set({
      currentBalanceVnd: runningBalance,
      lastSyncedAt: new Date(),
    })
    .where(eq(bankAccounts.id, acbAccount.id));

  console.log(
    `✅ [Seed --demo] Đã nạp thêm ${insertedCount} giao dịch mẫu trong 60 ngày qua (idempotent).`
  );
}

// CLI Entrypoint: `pnpm db:seed` or `pnpm db:seed --demo`
const isDirectExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1]?.replace(/\\/g, "/").endsWith("src/db/seed.ts");

if (isDirectExecution) {
  const withDemo = process.argv.includes("--demo");
  runSeed({ withDemo })
    .then(() => {
      process.exit(0);
    })
    .catch((err) => {
      console.error("❌ [Seed] Lỗi khi chạy seed:", err);
      process.exit(1);
    });
}
