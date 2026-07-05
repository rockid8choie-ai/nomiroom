/**
 * POST /api/prioritize
 * body: { tasks: {id,title,minutes}[], eventContext: string, memory?: MemoryProfile }
 * → Eisenhower Agent가 할 일 전체를 긴급/중요 매트릭스로 분류
 */
import { NextResponse } from "next/server";
import { runEisenhower } from "@/lib/ai/orchestrator";
import { IS_MOCK } from "@/lib/ai/openai";

export async function POST(req: Request) {
  try {
    const { tasks, eventContext = "", memory = null } = await req.json();
    if (!Array.isArray(tasks) || tasks.length === 0) {
      return NextResponse.json({ error: "tasks 배열이 필요합니다." }, { status: 400 });
    }
    const result = await runEisenhower({ tasks, eventContext, memory });
    return NextResponse.json({ ...result, mock: IS_MOCK });
  } catch (e) {
    console.error("[/api/prioritize]", e);
    return NextResponse.json({ error: "prioritize 처리 중 오류" }, { status: 500 });
  }
}
