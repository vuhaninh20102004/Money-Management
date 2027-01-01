import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  lte,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { getDb } from "@/db";
import {
  bankAccounts,
  categories,
  counterparties,
  transactions,
} from "@/db/schema";
import {
  calculatePercentChange,
  formatVnd,
  parseVndToBigInt,
} from "@/lib/money";
import {
  enumerateVnDateKeys,
  resolveVnDateRange,
  toVnDateKey,
} from "@/lib/timezone";

export interface CashflowSummaryDto {
  dateFrom: string;
  dateTo: string;
  totalInVnd: string;
  totalOutVnd: string;
  netVnd: string;
  totalInFormatted: string;
  totalOutFormatted: string;
  netFormatted: string;
  inCount: number;
  outCount: number;
  totalCount: number;
  currentBalanceVnd: string;
  currentBalanceFormatted: string;
}

export interface TransactionItemDto {
  id: string;
  bankAccountId: string | null;
  bankCode: string;
  bankName: string;
  accountDisplayName: string;
  accountNumber: string;
  idempotencyKey: string;
  referenceCode: string | null;
  direction: "in" | "out";
  amountVnd: string;
  amountFormatted: string;
  balanceAfterVnd: string | null;
  balanceAfterFormatted: string | null;
  occurredAt: string;
  vnDateKey: string;
  rawContent: string;
  cleanContent: string | null;
  counterpartyRaw: string | null;
  counterpartyId: string | null;
  counterpartyDisplayName: string | null;
  categoryId: string | null;
  categorySlug: string | null;
  categoryName: string | null;
  categoryColorHex: string | null;
  categoryIconName: string | null;
  source: string;
  isInternalTransfer: boolean;
  isExcluded: boolean;
  personalNote: string | null;
  rawPayload: Record<string, unknown> | null;
}

export interface TransactionSearchParams {
  dateFrom?: string | null;
  dateTo?: string | null;
  direction?: "in" | "out" | "all";
  query?: string | null;
  counterpartyId?: string | null;
  counterpartyName?: string | null;
  categoryId?: string | null;
  categorySlug?: string | null;
  bankAccountId?: string | null;
  minAmountVnd?: bigint | number | string | null;
  maxAmountVnd?: bigint | number | string | null;
  includeInternal?: boolean;
  includeExcluded?: boolean;
  limit?: number;
  offset?: number;
}

export interface DailySeriesPointDto {
  date: string;
  label: string;
  inVnd: string;
  outVnd: string;
  netVnd: string;
  inNumber: number;
  outNumber: number;
  netNumber: number;
  txCount: number;
}

export interface CounterpartyStatDto {
  counterpartyId: string | null;
  displayName: string;
  normalizedKey: string | null;
  notes: string | null;
  txCount: number;
  inCount: number;
  outCount: number;
  totalInVnd: string;
  totalOutVnd: string;
  netVnd: string;
  totalInFormatted: string;
  totalOutFormatted: string;
  netFormatted: string;
  lastTransactionAt: string;
}

export interface CategoryBreakdownItemDto {
  categoryId: string | null;
  slug: string;
  name: string;
  colorHex: string;
  iconName: string;
  totalVnd: string;
  totalNumber: number;
  totalFormatted: string;
  txCount: number;
  percentage: number;
}

export interface PeriodComparisonDto {
  periodA: CashflowSummaryDto;
  periodB: CashflowSummaryDto;
  diffInVnd: string;
  diffOutVnd: string;
  diffNetVnd: string;
  diffInFormatted: string;
  diffOutFormatted: string;
  diffNetFormatted: string;
  inChangePercent: number | null;
  outChangePercent: number | null;
  netChangePercent: number | null;
}

function toBigIntSafe(val: unknown): bigint {
  if (typeof val === "bigint") return val;
  if (typeof val === "number") return BigInt(Math.trunc(val));
  if (typeof val === "string" && val.trim() !== "") {
    return BigInt(val.split(".")[0]);
  }
  return 0n;
}

/**
 * 1. Cashflow Summary (SQL SUM & COUNT in PostgreSQL, locked to Asia/Ho_Chi_Minh UTC+7)
 */
export async function getCashflowSummary(params: {
  dateFrom?: string | null;
  dateTo?: string | null;
  bankAccountId?: string | null;
  includeInternal?: boolean;
}): Promise<CashflowSummaryDto> {
  const db = getDb();
  const range = resolveVnDateRange(params.dateFrom, params.dateTo);

  const conditions: SQL[] = [
    gte(transactions.occurredAt, range.start),
    lte(transactions.occurredAt, range.end),
    eq(transactions.isExcluded, false),
  ];

  if (!params.includeInternal) {
    conditions.push(eq(transactions.isInternalTransfer, false));
  }

  if (params.bankAccountId && params.bankAccountId !== "all") {
    conditions.push(eq(transactions.bankAccountId, params.bankAccountId));
  }

  const accountConditions: SQL[] = [eq(bankAccounts.isActive, true)];
  if (params.bankAccountId && params.bankAccountId !== "all") {
    accountConditions.push(eq(bankAccounts.id, params.bankAccountId));
  }

  const [aggRows, balanceRows] = await Promise.all([
    db
      .select({
        totalIn: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.direction} = 'in' THEN ${transactions.amountVnd} ELSE 0 END), 0)::text`,
        totalOut: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.direction} = 'out' THEN ${transactions.amountVnd} ELSE 0 END), 0)::text`,
        inCount: sql<number>`COUNT(*) FILTER (WHERE ${transactions.direction} = 'in')::int`,
        outCount: sql<number>`COUNT(*) FILTER (WHERE ${transactions.direction} = 'out')::int`,
      })
      .from(transactions)
      .where(and(...conditions)),
    db
      .select({
        totalBalance: sql<string>`COALESCE(SUM(${bankAccounts.currentBalanceVnd}), 0)::text`,
      })
      .from(bankAccounts)
      .where(and(...accountConditions)),
  ]);

  const totalIn = toBigIntSafe(aggRows[0]?.totalIn);
  const totalOut = toBigIntSafe(aggRows[0]?.totalOut);
  const net = totalIn - totalOut;
  const inCount = Number(aggRows[0]?.inCount ?? 0);
  const outCount = Number(aggRows[0]?.outCount ?? 0);
  const currentBalance = toBigIntSafe(balanceRows[0]?.totalBalance);

  return {
    dateFrom: range.dateFrom,
    dateTo: range.dateTo,
    totalInVnd: totalIn.toString(),
    totalOutVnd: totalOut.toString(),
    netVnd: net.toString(),
    totalInFormatted: formatVnd(totalIn, { showSign: true }),
    totalOutFormatted: formatVnd(-totalOut),
    netFormatted: formatVnd(net, { showSign: true }),
    inCount,
    outCount,
    totalCount: inCount + outCount,
    currentBalanceVnd: currentBalance.toString(),
    currentBalanceFormatted: formatVnd(currentBalance),
  };
}

/**
 * 2. Filtered Transactions Feed + Exact SQL Summary of Filtered Result Set
 * Shared between Dashboard FilterBar and AI Assistant `searchTransactions` tool.
 */
export async function getTransactionsWithSummary(
  params: TransactionSearchParams = {}
): Promise<{
  dateFrom: string | null;
  dateTo: string | null;
  summary: {
    totalInVnd: string;
    totalOutVnd: string;
    netVnd: string;
    totalInFormatted: string;
    totalOutFormatted: string;
    netFormatted: string;
    inCount: number;
    outCount: number;
    totalCount: number;
  };
  items: TransactionItemDto[];
}> {
  const db = getDb();
  const conditions: SQL[] = [];

  let resolvedFrom: string | null = null;
  let resolvedTo: string | null = null;

  if (params.dateFrom || params.dateTo) {
    const range = resolveVnDateRange(params.dateFrom, params.dateTo);
    resolvedFrom = range.dateFrom;
    resolvedTo = range.dateTo;
    conditions.push(gte(transactions.occurredAt, range.start));
    conditions.push(lte(transactions.occurredAt, range.end));
  }

  if (!params.includeExcluded) {
    conditions.push(eq(transactions.isExcluded, false));
  }

  if (!params.includeInternal) {
    conditions.push(eq(transactions.isInternalTransfer, false));
  }

  if (params.direction && params.direction !== "all") {
    conditions.push(eq(transactions.direction, params.direction));
  }

  if (params.bankAccountId && params.bankAccountId !== "all") {
    conditions.push(eq(transactions.bankAccountId, params.bankAccountId));
  }

  if (params.counterpartyId && params.counterpartyId !== "all") {
    conditions.push(eq(transactions.counterpartyId, params.counterpartyId));
  }

  if (params.categoryId && params.categoryId !== "all") {
    conditions.push(eq(transactions.categoryId, params.categoryId));
  }

  if (params.categorySlug && params.categorySlug !== "all") {
    conditions.push(eq(categories.slug, params.categorySlug));
  }

  if (params.counterpartyName?.trim()) {
    const q = `%${params.counterpartyName.trim()}%`;
    conditions.push(
      or(
        ilike(counterparties.displayName, q),
        ilike(counterparties.normalizedKey, q),
        ilike(transactions.counterpartyRaw, q)
      )!
    );
  }

  if (params.minAmountVnd !== undefined && params.minAmountVnd !== null) {
    const minVal = parseVndToBigInt(params.minAmountVnd);
    conditions.push(gte(transactions.amountVnd, minVal));
  }

  if (params.maxAmountVnd !== undefined && params.maxAmountVnd !== null) {
    const maxVal = parseVndToBigInt(params.maxAmountVnd);
    conditions.push(lte(transactions.amountVnd, maxVal));
  }

  if (params.query?.trim()) {
    const rawQ = params.query.trim();
    const pattern = `%${rawQ}%`;
    const digitsOnly = rawQ.replace(/[^0-9]/g, "");

    const textOrConditions: SQL[] = [
      ilike(transactions.rawContent, pattern),
      ilike(transactions.cleanContent, pattern),
      ilike(transactions.counterpartyRaw, pattern),
      ilike(transactions.personalNote, pattern),
      ilike(transactions.referenceCode, pattern),
      ilike(counterparties.displayName, pattern),
    ];

    if (digitsOnly.length >= 4) {
      textOrConditions.push(
        sql`${transactions.amountVnd}::text LIKE ${`%${digitsOnly}%`}`
      );
    }

    conditions.push(or(...textOrConditions)!);
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const limit = Math.min(Math.max(params.limit ?? 150, 1), 500);
  const offset = Math.max(params.offset ?? 0, 0);

  const [aggRows, rows] = await Promise.all([
    db
      .select({
        totalIn: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.direction} = 'in' AND ${transactions.isExcluded} = false THEN ${transactions.amountVnd} ELSE 0 END), 0)::text`,
        totalOut: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.direction} = 'out' AND ${transactions.isExcluded} = false THEN ${transactions.amountVnd} ELSE 0 END), 0)::text`,
        inCount: sql<number>`COUNT(*) FILTER (WHERE ${transactions.direction} = 'in' AND ${transactions.isExcluded} = false)::int`,
        outCount: sql<number>`COUNT(*) FILTER (WHERE ${transactions.direction} = 'out' AND ${transactions.isExcluded} = false)::int`,
      })
      .from(transactions)
      .leftJoin(categories, eq(transactions.categoryId, categories.id))
      .leftJoin(counterparties, eq(transactions.counterpartyId, counterparties.id))
      .where(whereClause),

    db
      .select({
        tx: transactions,
        account: bankAccounts,
        category: categories,
        counterparty: counterparties,
      })
      .from(transactions)
      .leftJoin(bankAccounts, eq(transactions.bankAccountId, bankAccounts.id))
      .leftJoin(categories, eq(transactions.categoryId, categories.id))
      .leftJoin(counterparties, eq(transactions.counterpartyId, counterparties.id))
      .where(whereClause)
      .orderBy(desc(transactions.occurredAt), desc(transactions.createdAt))
      .limit(limit)
      .offset(offset),
  ]);

  const totalIn = toBigIntSafe(aggRows[0]?.totalIn);
  const totalOut = toBigIntSafe(aggRows[0]?.totalOut);
  const net = totalIn - totalOut;
  const inCount = Number(aggRows[0]?.inCount ?? 0);
  const outCount = Number(aggRows[0]?.outCount ?? 0);

  const items: TransactionItemDto[] = rows.map(
    ({ tx, account, category, counterparty }) => ({
      id: tx.id,
      bankAccountId: tx.bankAccountId,
      bankCode: account?.bankCode ?? "ACB",
      bankName: account?.bankName ?? "ACB ONE",
      accountDisplayName: account?.displayName ?? "ACB ONE",
      accountNumber: account?.accountNumber ?? "",
      idempotencyKey: tx.idempotencyKey,
      referenceCode: tx.referenceCode,
      direction: tx.direction,
      amountVnd: tx.amountVnd.toString(),
      amountFormatted: formatVnd(tx.amountVnd, {
        direction: tx.direction,
        showSign: true,
      }),
      balanceAfterVnd:
        tx.balanceAfterVnd !== null ? tx.balanceAfterVnd.toString() : null,
      balanceAfterFormatted:
        tx.balanceAfterVnd !== null ? formatVnd(tx.balanceAfterVnd) : null,
      occurredAt: tx.occurredAt.toISOString(),
      vnDateKey: toVnDateKey(tx.occurredAt),
      rawContent: tx.rawContent,
      cleanContent: tx.cleanContent,
      counterpartyRaw: tx.counterpartyRaw,
      counterpartyId: tx.counterpartyId,
      counterpartyDisplayName:
        counterparty?.displayName ?? tx.counterpartyRaw ?? null,
      categoryId: tx.categoryId,
      categorySlug: category?.slug ?? null,
      categoryName: category?.name ?? "Chưa phân loại",
      categoryColorHex: category?.colorHex ?? "#94a3b8",
      categoryIconName: category?.iconName ?? "help-circle",
      source: tx.source,
      isInternalTransfer: tx.isInternalTransfer,
      isExcluded: tx.isExcluded,
      personalNote: tx.personalNote,
      rawPayload: tx.rawPayload ?? null,
    })
  );

  return {
    dateFrom: resolvedFrom,
    dateTo: resolvedTo,
    summary: {
      totalInVnd: totalIn.toString(),
      totalOutVnd: totalOut.toString(),
      netVnd: net.toString(),
      totalInFormatted: formatVnd(totalIn, { showSign: true }),
      totalOutFormatted: formatVnd(-totalOut),
      netFormatted: formatVnd(net, { showSign: true }),
      inCount,
      outCount,
      totalCount: inCount + outCount,
    },
    items,
  };
}

export const searchTransactions = getTransactionsWithSummary;

/**
 * 3. Daily / Weekly / Monthly Cashflow Time Series (grouped in SQL using AT TIME ZONE 'Asia/Ho_Chi_Minh')
 */
export async function getDailySeries(params: {
  dateFrom?: string | null;
  dateTo?: string | null;
  bankAccountId?: string | null;
  includeInternal?: boolean;
  granularity?: "day" | "week" | "month";
}): Promise<DailySeriesPointDto[]> {
  const db = getDb();
  const range = resolveVnDateRange(params.dateFrom, params.dateTo);
  const granularity = params.granularity ?? "day";

  const conditions: SQL[] = [
    gte(transactions.occurredAt, range.start),
    lte(transactions.occurredAt, range.end),
    eq(transactions.isExcluded, false),
  ];

  if (!params.includeInternal) {
    conditions.push(eq(transactions.isInternalTransfer, false));
  }
  if (params.bankAccountId && params.bankAccountId !== "all") {
    conditions.push(eq(transactions.bankAccountId, params.bankAccountId));
  }

  const bucketExpr =
    granularity === "month"
      ? sql<string>`to_char(${transactions.occurredAt} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM')`
      : granularity === "week"
        ? sql<string>`to_char(date_trunc('week', ${transactions.occurredAt} AT TIME ZONE 'Asia/Ho_Chi_Minh'), 'YYYY-MM-DD')`
        : sql<string>`to_char(${transactions.occurredAt} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD')`;

  const rows = await db
    .select({
      bucket: bucketExpr,
      totalIn: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.direction} = 'in' THEN ${transactions.amountVnd} ELSE 0 END), 0)::text`,
      totalOut: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.direction} = 'out' THEN ${transactions.amountVnd} ELSE 0 END), 0)::text`,
      txCount: sql<number>`COUNT(*)::int`,
    })
    .from(transactions)
    .where(and(...conditions))
    .groupBy(bucketExpr)
    .orderBy(asc(bucketExpr));

  const rowMap = new Map(rows.map((r) => [r.bucket, r]));

  if (granularity === "day") {
    const allDateKeys = enumerateVnDateKeys(range.start, range.end);
    // Cap continuous zero-filling at 120 days
    if (allDateKeys.length <= 120) {
      return allDateKeys.map((dateKey) => {
        const r = rowMap.get(dateKey);
        const inBig = toBigIntSafe(r?.totalIn);
        const outBig = toBigIntSafe(r?.totalOut);
        const netBig = inBig - outBig;
        const [, mm, dd] = dateKey.split("-");
        return {
          date: dateKey,
          label: `${dd}/${mm}`,
          inVnd: inBig.toString(),
          outVnd: outBig.toString(),
          netVnd: netBig.toString(),
          inNumber: Number(inBig),
          outNumber: Number(outBig),
          netNumber: Number(netBig),
          txCount: Number(r?.txCount ?? 0),
        };
      });
    }
  }

  return rows.map((r) => {
    const inBig = toBigIntSafe(r.totalIn);
    const outBig = toBigIntSafe(r.totalOut);
    const netBig = inBig - outBig;
    let label = r.bucket;
    if (/^\d{4}-\d{2}-\d{2}$/.test(r.bucket)) {
      const [, mm, dd] = r.bucket.split("-");
      label = granularity === "week" ? `Tuần ${dd}/${mm}` : `${dd}/${mm}`;
    } else if (/^\d{4}-\d{2}$/.test(r.bucket)) {
      const [yy, mm] = r.bucket.split("-");
      label = `T${mm}/${yy}`;
    }
    return {
      date: r.bucket,
      label,
      inVnd: inBig.toString(),
      outVnd: outBig.toString(),
      netVnd: netBig.toString(),
      inNumber: Number(inBig),
      outNumber: Number(outBig),
      netNumber: Number(netBig),
      txCount: Number(r.txCount ?? 0),
    };
  });
}

/**
 * 4. Counterparty / Sender Ranking & Aggregation
 * Shared between `/people` page and AI Assistant `getCounterpartyStats` tool.
 */
export async function getCounterpartyStats(params: {
  dateFrom?: string | null;
  dateTo?: string | null;
  direction?: "in" | "out" | "all";
  counterpartyQuery?: string | null;
  includeInternal?: boolean;
  limit?: number;
} = {}): Promise<CounterpartyStatDto[]> {
  const db = getDb();
  const conditions: SQL[] = [eq(transactions.isExcluded, false)];

  if (!params.includeInternal) {
    conditions.push(eq(transactions.isInternalTransfer, false));
  }

  if (params.dateFrom || params.dateTo) {
    const range = resolveVnDateRange(params.dateFrom, params.dateTo);
    conditions.push(gte(transactions.occurredAt, range.start));
    conditions.push(lte(transactions.occurredAt, range.end));
  }

  if (params.direction && params.direction !== "all") {
    conditions.push(eq(transactions.direction, params.direction));
  }

  if (params.counterpartyQuery?.trim()) {
    const q = `%${params.counterpartyQuery.trim()}%`;
    conditions.push(
      or(
        ilike(counterparties.displayName, q),
        ilike(counterparties.normalizedKey, q),
        ilike(transactions.counterpartyRaw, q)
      )!
    );
  }

  const groupNameExpr = sql<string>`COALESCE(${counterparties.displayName}, ${transactions.counterpartyRaw}, 'Chưa rõ đối tác')`;
  const limit = Math.min(Math.max(params.limit ?? 50, 1), 200);

  const sortOrderExpr =
    params.direction === "out"
      ? sql`SUM(CASE WHEN ${transactions.direction} = 'out' THEN ${transactions.amountVnd} ELSE 0 END) DESC`
      : params.direction === "in"
        ? sql`SUM(CASE WHEN ${transactions.direction} = 'in' THEN ${transactions.amountVnd} ELSE 0 END) DESC`
        : sql`SUM(${transactions.amountVnd}) DESC`;

  const rows = await db
    .select({
      counterpartyId: counterparties.id,
      displayName: groupNameExpr,
      normalizedKey: counterparties.normalizedKey,
      notes: counterparties.notes,
      txCount: sql<number>`COUNT(*)::int`,
      inCount: sql<number>`COUNT(*) FILTER (WHERE ${transactions.direction} = 'in')::int`,
      outCount: sql<number>`COUNT(*) FILTER (WHERE ${transactions.direction} = 'out')::int`,
      totalIn: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.direction} = 'in' THEN ${transactions.amountVnd} ELSE 0 END), 0)::text`,
      totalOut: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.direction} = 'out' THEN ${transactions.amountVnd} ELSE 0 END), 0)::text`,
      lastTxAt: sql<string>`MAX(${transactions.occurredAt})::text`,
    })
    .from(transactions)
    .leftJoin(counterparties, eq(transactions.counterpartyId, counterparties.id))
    .where(and(...conditions))
    .groupBy(
      counterparties.id,
      groupNameExpr,
      counterparties.normalizedKey,
      counterparties.notes
    )
    .orderBy(sortOrderExpr)
    .limit(limit);

  return rows.map((r) => {
    const totalIn = toBigIntSafe(r.totalIn);
    const totalOut = toBigIntSafe(r.totalOut);
    const net = totalIn - totalOut;
    return {
      counterpartyId: r.counterpartyId ?? null,
      displayName: r.displayName,
      normalizedKey: r.normalizedKey ?? null,
      notes: r.notes ?? null,
      txCount: Number(r.txCount ?? 0),
      inCount: Number(r.inCount ?? 0),
      outCount: Number(r.outCount ?? 0),
      totalInVnd: totalIn.toString(),
      totalOutVnd: totalOut.toString(),
      netVnd: net.toString(),
      totalInFormatted: formatVnd(totalIn, { showSign: true }),
      totalOutFormatted: formatVnd(-totalOut),
      netFormatted: formatVnd(net, { showSign: true }),
      lastTransactionAt: r.lastTxAt
        ? new Date(r.lastTxAt).toISOString()
        : new Date().toISOString(),
    };
  });
}

/**
 * 5. Category Breakdown with Exact Percentage Share
 * Shared between `/analytics` page and AI Assistant `getCategoryBreakdown` tool.
 */
export async function getCategoryBreakdown(params: {
  dateFrom?: string | null;
  dateTo?: string | null;
  direction: "in" | "out";
  bankAccountId?: string | null;
  includeInternal?: boolean;
}): Promise<{
  dateFrom: string;
  dateTo: string;
  direction: "in" | "out";
  grandTotalVnd: string;
  grandTotalFormatted: string;
  items: CategoryBreakdownItemDto[];
}> {
  const db = getDb();
  const range = resolveVnDateRange(params.dateFrom, params.dateTo);

  const conditions: SQL[] = [
    gte(transactions.occurredAt, range.start),
    lte(transactions.occurredAt, range.end),
    eq(transactions.direction, params.direction),
    eq(transactions.isExcluded, false),
  ];

  if (!params.includeInternal) {
    conditions.push(eq(transactions.isInternalTransfer, false));
  }
  if (params.bankAccountId && params.bankAccountId !== "all") {
    conditions.push(eq(transactions.bankAccountId, params.bankAccountId));
  }

  const rows = await db
    .select({
      categoryId: categories.id,
      slug: sql<string>`COALESCE(${categories.slug}, 'uncategorized')`,
      name: sql<string>`COALESCE(${categories.name}, 'Chưa phân loại')`,
      colorHex: sql<string>`COALESCE(${categories.colorHex}, '#94a3b8')`,
      iconName: sql<string>`COALESCE(${categories.iconName}, 'help-circle')`,
      totalVnd: sql<string>`COALESCE(SUM(${transactions.amountVnd}), 0)::text`,
      txCount: sql<number>`COUNT(*)::int`,
    })
    .from(transactions)
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
    .where(and(...conditions))
    .groupBy(
      categories.id,
      categories.slug,
      categories.name,
      categories.colorHex,
      categories.iconName
    )
    .orderBy(sql`SUM(${transactions.amountVnd}) DESC`);

  let grandTotal = 0n;
  for (const r of rows) {
    grandTotal += toBigIntSafe(r.totalVnd);
  }

  const items: CategoryBreakdownItemDto[] = rows.map((r) => {
    const val = toBigIntSafe(r.totalVnd);
    const percentage =
      grandTotal > 0n ? Number((val * 10000n) / grandTotal) / 100 : 0;

    return {
      categoryId: r.categoryId ?? null,
      slug: r.slug,
      name: r.name,
      colorHex: r.colorHex,
      iconName: r.iconName,
      totalVnd: val.toString(),
      totalNumber: Number(val),
      totalFormatted: formatVnd(val),
      txCount: Number(r.txCount ?? 0),
      percentage,
    };
  });

  return {
    dateFrom: range.dateFrom,
    dateTo: range.dateTo,
    direction: params.direction,
    grandTotalVnd: grandTotal.toString(),
    grandTotalFormatted: formatVnd(grandTotal),
    items,
  };
}

/**
 * 6. Period-over-Period Comparison (Period A vs Period B)
 * Shared between Dashboard KPI `% vs yesterday` and AI Assistant `comparePeriods` tool.
 */
export async function comparePeriods(params: {
  periodAFrom: string;
  periodATo: string;
  periodBFrom: string;
  periodBTo: string;
  bankAccountId?: string | null;
  includeInternal?: boolean;
}): Promise<PeriodComparisonDto> {
  const [periodA, periodB] = await Promise.all([
    getCashflowSummary({
      dateFrom: params.periodAFrom,
      dateTo: params.periodATo,
      bankAccountId: params.bankAccountId,
      includeInternal: params.includeInternal,
    }),
    getCashflowSummary({
      dateFrom: params.periodBFrom,
      dateTo: params.periodBTo,
      bankAccountId: params.bankAccountId,
      includeInternal: params.includeInternal,
    }),
  ]);

  const aIn = BigInt(periodA.totalInVnd);
  const bIn = BigInt(periodB.totalInVnd);
  const aOut = BigInt(periodA.totalOutVnd);
  const bOut = BigInt(periodB.totalOutVnd);
  const aNet = BigInt(periodA.netVnd);
  const bNet = BigInt(periodB.netVnd);

  const diffIn = aIn - bIn;
  const diffOut = aOut - bOut;
  const diffNet = aNet - bNet;

  return {
    periodA,
    periodB,
    diffInVnd: diffIn.toString(),
    diffOutVnd: diffOut.toString(),
    diffNetVnd: diffNet.toString(),
    diffInFormatted: formatVnd(diffIn, { showSign: true }),
    diffOutFormatted: formatVnd(diffOut, { showSign: true }),
    diffNetFormatted: formatVnd(diffNet, { showSign: true }),
    inChangePercent: calculatePercentChange(aIn, bIn),
    outChangePercent: calculatePercentChange(aOut, bOut),
    netChangePercent: calculatePercentChange(aNet, bNet),
  };
}

/**
 * 7. Metadata Lookup for Filter Dropdowns & Transaction Editing
 */
export async function getFilterMetadata() {
  const db = getDb();

  const [accountsList, categoriesList, counterpartiesList] = await Promise.all([
    db
      .select()
      .from(bankAccounts)
      .where(eq(bankAccounts.isActive, true))
      .orderBy(asc(bankAccounts.createdAt)),
    db.select().from(categories).orderBy(asc(categories.name)),
    db
      .select()
      .from(counterparties)
      .orderBy(asc(counterparties.displayName))
      .limit(200),
  ]);

  return {
    accounts: accountsList.map((a) => ({
      id: a.id,
      accountType: a.accountType,
      bankCode: a.bankCode,
      bankName: a.bankName,
      accountNumber: a.accountNumber,
      displayName: a.displayName,
      syncMethod: a.syncMethod,
      currentBalanceVnd: a.currentBalanceVnd.toString(),
      currentBalanceFormatted: formatVnd(a.currentBalanceVnd),
      lastSyncedAt: a.lastSyncedAt ? a.lastSyncedAt.toISOString() : null,
    })),
    categories: categoriesList.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      direction: c.direction,
      colorHex: c.colorHex,
      iconName: c.iconName,
    })),
    counterparties: counterpartiesList.map((p) => ({
      id: p.id,
      displayName: p.displayName,
      normalizedKey: p.normalizedKey,
      defaultCategoryId: p.defaultCategoryId,
      notes: p.notes,
    })),
  };
}
