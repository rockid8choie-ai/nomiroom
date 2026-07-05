/**
 * POST /api/plan
 * body: { goal: string, completedTaskIds?: string[], memory?: MemoryProfile }
 * → Planner + Priority 실행 루프 결과 반환 (memory가 있으면 개인화 주입)
 */
import { NextResponse } from "next/server";
import { runExecutionLoop } from "@/lib/ai/orchestrator";
import { IS_MOCK } from "@/lib/ai/openai";

export async function POST(req: Request) {
  try {
    const { goal, completedTaskIds = [], memory = null } = await req.json();
    if (!goal || typeof goal !== "string") {
      return NextResponse.json({ error: "goal이 필요합니다." }, { status: 400 });
    }
    const result = await runExecutionLoop(goal, completedTaskIds, memory);
    return NextResponse.json({ ...result, mock: IS_MOCK });
  } catch (e) {
    console.error("[/api/plan]", e);
    return NextResponse.json({ error: "실행 루프 처리 중 오류" }, { status: 500 });
  }
}
