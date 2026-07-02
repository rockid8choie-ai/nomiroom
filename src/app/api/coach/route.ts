/**
 * POST /api/coach
 * body: FocusEvent { type, awayMinutes, currentTaskTitle }
 * → Coach Agent의 복귀 유도 메시지 반환
 */
import { NextResponse } from "next/server";
import { runCoach } from "@/lib/ai/orchestrator";
import { FocusEventSchema } from "@/lib/ai/types";
import { IS_MOCK } from "@/lib/ai/openai";

export async function POST(req: Request) {
  try {
    const parsed = FocusEventSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "잘못된 FocusEvent", issues: parsed.error.issues }, { status: 400 });
    }
    const result = await runCoach(parsed.data);
    return NextResponse.json({ ...result, mock: IS_MOCK });
  } catch (e) {
    console.error("[/api/coach]", e);
    return NextResponse.json({ error: "coach 처리 중 오류" }, { status: 500 });
  }
}
