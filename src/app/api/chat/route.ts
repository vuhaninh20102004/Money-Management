import { createGoogle } from "@ai-sdk/google";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  tool,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { aiChatMessages, aiChatSessions } from "@/db/schema";
import {
  comparePeriods,
  getCashflowSummary,
  getCategoryBreakdown,
  getCounterpartyStats,
  searchTransactions,
} from "@/lib/analytics/queries";
import { requireApiOwnerAuth } from "@/lib/auth";
import {
  getAiEnv,
  isAiConfigured,
  isDatabaseConfigured,
} from "@/lib/env";
import { formatVnDateTime, getVnPresetRange } from "@/lib/timezone";

function buildFinancialSystemPrompt(): string {
  const now = new Date();
  const today = getVnPresetRange("today", now);
  const yesterday = getVnPresetRange("yesterday", now);
  const thisWeek = getVnPresetRange("this_week", now);
  const last7d = getVnPresetRange("7d", now);
  const thisMonth = getVnPresetRange("this_month", now);
  const lastMonth = getVnPresetRange("last_month", now);

  return [
    "Bạn là Trợ lý AI Tài chính Cá nhân của ứng dụng BankPulse Personal (chuyên đọc biến động số dư ngân hàng Việt Nam & ACB ONE).",
    "",
    "NGUYÊN TẮC VÀNG BẮT BUỘC ('AI HIỂU Ý, SQL TÍNH TIỀN'):",
    "1. TUYỆT ĐỐI KHÔNG tự cộng trừ nhẩm hoặc ước lượng số tiền từ trí nhớ. Luôn gọi ít nhất 1 trong 5 công cụ SQL được cung cấp để lấy số liệu chính xác 100% từ PostgreSQL.",
    "2. Mọi số tiền khi trả lời người dùng luôn định dạng chuẩn tiền Việt Nam kiểu `1.250.000 đ` (dấu chấm phân cách hàng nghìn, kèm `đ`).",
    "3. Luôn ghi rõ khoảng thời gian đã truy vấn theo múi giờ Việt Nam (UTC+7), ví dụ: `(Hôm nay 02/07/2026, UTC+7)`.",
    "4. Mặc định không gộp các giao dịch chuyển khoản nội bộ (`includeInternal: false`) trừ khi người dùng yêu cầu rõ.",
    "5. Trình bày ngắn gọn, trực quan bằng gạch đầu dòng tiếng Việt rõ ràng.",
    "",
    `THỜI GIAN HIỆN TẠI (Múi giờ Asia/Ho_Chi_Minh UTC+7): ${formatVnDateTime(now, "HH:mm:ss dd/MM/yyyy")}`,
    `- Hôm nay: dateFrom="${today.dateFrom}", dateTo="${today.dateTo}"`,
    `- Hôm qua: dateFrom="${yesterday.dateFrom}", dateTo="${yesterday.dateTo}"`,
    `- Tuần này (Thứ 2 -> CN): dateFrom="${thisWeek.dateFrom}", dateTo="${thisWeek.dateTo}"`,
    `- 7 ngày qua: dateFrom="${last7d.dateFrom}", dateTo="${last7d.dateTo}"`,
    `- Tháng này: dateFrom="${thisMonth.dateFrom}", dateTo="${thisMonth.dateTo}"`,
    `- Tháng trước: dateFrom="${lastMonth.dateFrom}", dateTo="${lastMonth.dateTo}"`,
  ].join("\n");
}

function extractUserMessageText(msg: UIMessage | undefined): string {
  if (!msg) return "Cuộc trò chuyện mới";
  const textParts = msg.parts
    .filter((p): p is { type: "text"; text: string } => p.type === "text")
    .map((p) => p.text);
  return textParts.join(" ").trim() || "Câu hỏi tài chính";
}

export async function POST(request: Request) {
  const authError = await requireApiOwnerAuth();
  if (authError) return authError;

  if (!isAiConfigured()) {
    return NextResponse.json(
      {
        error:
          "Chưa cấu hình GOOGLE_GENERATIVE_AI_API_KEY trong .env.local. Vui lòng xem SETUP_AND_TEST.md.",
      },
      { status: 503 }
    );
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      {
        error:
          "Chưa cấu hình DATABASE_URL trong .env.local nên Trợ lý AI chưa thể truy vấn SQL.",
      },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as {
      messages?: UIMessage[];
      sessionId?: string | null;
    };
    const messages = body.messages ?? [];

    const { GOOGLE_GENERATIVE_AI_API_KEY, AI_MODEL_ID } = getAiEnv();
    const google = createGoogle({ apiKey: GOOGLE_GENERATIVE_AI_API_KEY });

    // Best-effort persistence of chat session & latest user message
    let activeSessionId = body.sessionId ?? null;
    const latestUserMsg = [...messages]
      .reverse()
      .find((m) => m.role === "user");

    try {
      const db = getDb();
      if (!activeSessionId) {
        const title = extractUserMessageText(latestUserMsg).slice(0, 80);
        const [createdSession] = await db
          .insert(aiChatSessions)
          .values({ title })
          .returning({ id: aiChatSessions.id });
        activeSessionId = createdSession?.id ?? null;
      }

      if (activeSessionId && latestUserMsg) {
        await db.insert(aiChatMessages).values({
          sessionId: activeSessionId,
          role: "user",
          parts: latestUserMsg.parts as unknown[],
        });
      }
    } catch (persistErr) {
      console.warn("[POST /api/chat] Chat session log skipped:", persistErr);
    }

    const capturedSessionId = activeSessionId;

    const result = streamText({
      model: google(AI_MODEL_ID),
      system: buildFinancialSystemPrompt(),
      messages: await convertToModelMessages(messages),
      stopWhen: isStepCount(5),
      tools: {
        getCashflowSummary: tool({
          description:
            "Tính tổng Tiền vào, Tiền ra, Dòng tiền ròng, Số lượng giao dịch vào/ra và Tổng số dư hiện tại bằng SQL trong khoảng ngày YYYY-MM-DD (UTC+7).",
          inputSchema: z.object({
            dateFrom: z
              .string()
              .describe("Ngày bắt đầu định dạng YYYY-MM-DD theo giờ Việt Nam"),
            dateTo: z
              .string()
              .describe("Ngày kết thúc định dạng YYYY-MM-DD theo giờ Việt Nam"),
            bankAccountId: z
              .string()
              .optional()
              .describe("UUID tài khoản ngân hàng cụ thể nếu muốn lọc riêng"),
            includeInternal: z
              .boolean()
              .optional()
              .describe("Mặc định false để loại trừ chuyển khoản nội bộ"),
          }),
          execute: async (input) => {
            return await getCashflowSummary(input);
          },
        }),

        searchTransactions: tool({
          description:
            "Tìm kiếm danh sách giao dịch chi tiết theo ngày, loại tiền vào/ra, từ khóa nội dung, tên người gửi/đối tác, danh mục hoặc khoảng số tiền, kèm tổng cộng SQL của chính tập kết quả.",
          inputSchema: z.object({
            dateFrom: z
              .string()
              .optional()
              .describe("Ngày bắt đầu YYYY-MM-DD (UTC+7)"),
            dateTo: z
              .string()
              .optional()
              .describe("Ngày kết thúc YYYY-MM-DD (UTC+7)"),
            direction: z
              .enum(["in", "out", "all"])
              .optional()
              .describe("in = tiền vào, out = tiền ra, all = tất cả"),
            query: z
              .string()
              .optional()
              .describe("Từ khóa nội dung chuyển khoản hoặc mã tham chiếu"),
            counterpartyName: z
              .string()
              .optional()
              .describe("Tên người gửi / người nhận / đối tác cần tìm"),
            categorySlug: z
              .string()
              .optional()
              .describe("Slug danh mục (VD: customer-payment, food-cafe)"),
            minAmountVnd: z
              .number()
              .optional()
              .describe("Số tiền tối thiểu bằng VND (VD: 2000000)"),
            maxAmountVnd: z
              .number()
              .optional()
              .describe("Số tiền tối đa bằng VND"),
            limit: z
              .number()
              .int()
              .min(1)
              .max(50)
              .optional()
              .describe("Số dòng giao dịch tối đa trả về (mặc định 20)"),
          }),
          execute: async (input) => {
            const res = await searchTransactions({
              ...input,
              limit: input.limit ?? 20,
            });
            return {
              dateFrom: res.dateFrom,
              dateTo: res.dateTo,
              summary: res.summary,
              items: res.items.map((item) => ({
                id: item.id,
                occurredAt: item.occurredAt,
                vnDateKey: item.vnDateKey,
                direction: item.direction,
                amountVnd: item.amountVnd,
                amountFormatted: item.amountFormatted,
                bankCode: item.bankCode,
                counterparty: item.counterpartyDisplayName,
                category: item.categoryName,
                cleanContent: item.cleanContent || item.rawContent,
              })),
            };
          },
        }),

        getCounterpartyStats: tool({
          description:
            "Thống kê & xếp hạng theo Người gửi / Đối tác: tổng tiền chuyển vào, tổng tiền chuyển ra, số lần giao dịch và giao dịch gần nhất.",
          inputSchema: z.object({
            dateFrom: z
              .string()
              .optional()
              .describe("Ngày bắt đầu YYYY-MM-DD (UTC+7)"),
            dateTo: z
              .string()
              .optional()
              .describe("Ngày kết thúc YYYY-MM-DD (UTC+7)"),
            direction: z
              .enum(["in", "out", "all"])
              .optional()
              .describe("in = người chuyển tiền vào, out = nơi nhận tiền chi ra"),
            counterpartyQuery: z
              .string()
              .optional()
              .describe("Tên người / đối tác cụ thể (VD: 'Minh', 'Lan')"),
            limit: z
              .number()
              .int()
              .min(1)
              .max(30)
              .optional()
              .describe("Số lượng đối tác trả về (mặc định 10)"),
          }),
          execute: async (input) => {
            const items = await getCounterpartyStats({
              ...input,
              limit: input.limit ?? 10,
            });
            return { count: items.length, items };
          },
        }),

        getCategoryBreakdown: tool({
          description:
            "Phân tích cơ cấu Thu hoặc Chi theo từng Danh mục trong khoảng thời gian: tổng tiền, số giao dịch và tỷ trọng phần trăm (%).",
          inputSchema: z.object({
            dateFrom: z
              .string()
              .describe("Ngày bắt đầu YYYY-MM-DD (UTC+7)"),
            dateTo: z
              .string()
              .describe("Ngày kết thúc YYYY-MM-DD (UTC+7)"),
            direction: z
              .enum(["in", "out"])
              .describe("in = cơ cấu nguồn thu, out = cơ cấu khoản chi tiêu"),
          }),
          execute: async (input) => {
            return await getCategoryBreakdown(input);
          },
        }),

        comparePeriods: tool({
          description:
            "So sánh thu chi giữa Giai đoạn A (kỳ hiện tại) và Giai đoạn B (kỳ trước), trả về chênh lệch tuyệt đối (VND) và tỷ lệ tăng/giảm (%).",
          inputSchema: z.object({
            periodAFrom: z
              .string()
              .describe("Ngày bắt đầu kỳ A (YYYY-MM-DD, VD: hôm nay hoặc tuần này)"),
            periodATo: z
              .string()
              .describe("Ngày kết thúc kỳ A (YYYY-MM-DD)"),
            periodBFrom: z
              .string()
              .describe("Ngày bắt đầu kỳ B để so sánh (YYYY-MM-DD, VD: hôm qua hoặc tuần trước)"),
            periodBTo: z
              .string()
              .describe("Ngày kết thúc kỳ B (YYYY-MM-DD)"),
          }),
          execute: async (input) => {
            return await comparePeriods(input);
          },
        }),
      },

      onEnd: async ({ text, steps }) => {
        if (!capturedSessionId) return;
        try {
          const db = getDb();
          const toolSummaries = steps.flatMap((s) =>
            s.toolResults.map((tr) => ({
              type: `tool-${tr.toolName}`,
              toolCallId: tr.toolCallId,
              output: tr.output,
            }))
          );
          await db.insert(aiChatMessages).values({
            sessionId: capturedSessionId,
            role: "assistant",
            parts: [
              ...toolSummaries,
              ...(text ? [{ type: "text", text }] : []),
            ],
          });
        } catch (err) {
          console.warn("[POST /api/chat] Assistant message log skipped:", err);
        }
      },

      onError: ({ error }) => {
        console.error("[POST /api/chat] Stream error:", error);
      },
    });

    return createUIMessageStreamResponse({
      stream: toUIMessageStream({ stream: result.stream }),
      headers: capturedSessionId
        ? { "x-chat-session-id": capturedSessionId }
        : undefined,
    });
  } catch (err) {
    console.error("[POST /api/chat] Error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Lỗi khi xử lý yêu cầu Trợ lý AI.",
      },
      { status: 500 }
    );
  }
}
