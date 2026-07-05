/**
 * POST /api/reflect
 * body: { logs: ActivityLog[] }
 * → Reflection Agent의 주간 리포트 반환
 */
import { NextResponse } from "next/server";
import { runReflection } from "@/lib/ai/orchestrator";
import { ActivityLogSchema } from "@/lib/ai/types";
import { IS_MOCK } from "@/lib/ai/openai";
import { z } from "zod";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = z.array(ActivityLogSchema).safeParse(body?.logs);
    if (!parsed.success) {
      return NextResponse.json({ error: "logs 배열이 필요합니다.", issues: parsed.error.issues }, { status: 400 });
    }
    const result = await runReflection(parsed.data, body?.memory ?? null);
    return NextResponse.json({ ...result, mock: IS_MOCK });
  } catch (e) {
    console.error("[/api/reflect]", e);
    return NextResponse.json({ error: "reflect 처리 중 오류" }, { status: 500 });
  }
}
