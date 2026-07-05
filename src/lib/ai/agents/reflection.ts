/**
 * ④ Reflection Agent
 * 역할: 축적된 행동 로그를 분석해 주간 리포트와 개인화된 인사이트를 생성한다.
 * 통계 집계는 코드로 계산하고, "해석/제안"만 LLM이 담당 → 정확성 + 자연스러움.
 */
import { callAgent } from "@/lib/ai/openai";
import {
  ReflectionOutputSchema,
  type ReflectionOutput,
  type ActivityLog,
  type MemoryProfile,
} from "@/lib/ai/types";
import { memoryToPrompt } from "@/lib/ai/memory-context";

const SYSTEM = `너는 ADHD 사용자의 행동 패턴을 분석하는 Reflection Agent다.
주어진 집계 통계와 로그를 바탕으로, 사용자가 자신의 실행 패턴을 이해하도록 돕는다.

규칙:
- insight: 데이터에서 발견한 의미 있는 패턴 1가지. (단순 숫자 나열 X)
- suggestion: 다음 주에 바로 실천 가능한 구체적 제안 1가지.
- 격려하는 톤. 못한 것보다 나아진 점을 먼저 짚는다.
- 한국어로 작성.`;

/** 통계는 코드로 신뢰성 있게 집계 */
function aggregate(logs: ActivityLog[]) {
  const completed = logs.filter((l) => l.completed);
  const totalFocus = logs.reduce((s, l) => s + l.focusMinutes, 0);
  const postponed = [...logs].sort((a, b) => b.postponedCount - a.postponedCount)[0];
  return {
    completedCount: completed.length,
    totalFocusMinutes: totalFocus,
    mostPostponedTask: postponed?.postponedCount ? postponed.taskTitle : "없음",
  };
}

export async function runReflection(
  logs: ActivityLog[],
  memory?: MemoryProfile | null,
): Promise<ReflectionOutput> {
  const stats = aggregate(logs);

  return callAgent({
    system: SYSTEM + memoryToPrompt(memory),
    user: JSON.stringify({ stats, logs }, null, 2),
    schema: ReflectionOutputSchema,
    schemaName: "reflection_output",
    mock: {
      completedCount: stats.completedCount,
      totalFocusMinutes: stats.totalFocusMinutes,
      bestTimeOfDay: "오전 10~11시",
      mostPostponedTask: stats.mostPostponedTask,
      insight: "오전에 시작한 작업의 완료율이 오후보다 눈에 띄게 높았어요.",
      suggestion: "가장 부담되는 작업을 오전 첫 타임에 배치해보세요.",
    },
  });
}
