/**
 * POST /api/schedule
 * body: { text: string, memory?: MemoryProfile }
 * → Scheduler Agent가 브레인덤프(채팅/음성)를 일정(events) + 할 일(tasks)로 구조화
 */
import { NextResponse } from "next/server";
import { runScheduler } from "@/lib/ai/orchestrator";
import { IS_MOCK } from "@/lib/ai/openai";

export async function POST(req: Request) {
  try {
    const { text, memory = null } = await req.json();
    if (!text || typeof text !== "string") {
      return NextResponse.json({ error: "text가 필요합니다." }, { status: 400 });
    }
    const result = await runScheduler(text, memory);
    return NextResponse.json({ ...result, mock: IS_MOCK });
  } catch (e) {
    console.error("[/api/schedule]", e);
    return NextResponse.json({ error: "schedule 처리 중 오류" }, { status: 500 });
  }
}
