/**
 * Orchestrator — 실행 루프(Execution Loop) 제어
 *
 *   목표 입력 ─▶ Planner ─▶ Priority ─▶ (Coach) ─▶ Reflection ─▶ 반복
 *
 * 각 Agent를 순서대로 호출하고, 그 사이에서 AI Companion 「노미」의
 * 상태(성장/기분)를 갱신한다. Agent는 상태를 모른 채 순수 함수처럼 동작하고,
 * "루프 제어 + 상태 관리"는 여기 한 곳에 모아 관심사를 분리한다.
 */
import { runPlanner } from "@/lib/ai/agents/planner";
import { runPriority } from "@/lib/ai/agents/priority";
import { runCoach } from "@/lib/ai/agents/coach";
import { runReflection } from "@/lib/ai/agents/reflection";
import { runScheduler } from "@/lib/ai/agents/scheduler";
import { runEisenhower } from "@/lib/ai/agents/eisenhower";
import type { NomiState, NomiMood, ActivityLog, MemoryProfile } from "@/lib/ai/types";

export const agents = {
  planner: runPlanner,
  priority: runPriority,
  coach: runCoach,
  reflection: runReflection,
  scheduler: runScheduler,
  eisenhower: runEisenhower,
};

/* ── 노미 상태 전이 규칙 ───────────────────────────── */

const EXP_PER_TASK = 34; // Task 3개 완료 ≈ 레벨업

/** Task 완료 시 경험치 +, 레벨업 처리 */
export function gainExp(state: NomiState): NomiState {
  let { level, exp } = state;
  exp += EXP_PER_TASK;
  while (exp >= 100) {
    exp -= 100;
    level += 1;
  }
  return { ...state, level, exp, mood: "excited", daysInactive: 0 };
}

/** 미사용 일수에 따른 기분 변화 */
export function decayByInactivity(state: NomiState, daysInactive: number): NomiState {
  let mood: NomiMood = "happy";
  if (daysInactive >= 5) mood = "sad";
  else if (daysInactive >= 3) mood = "sleepy";
  else if (daysInactive >= 1) mood = "neutral";
  return { ...state, mood, daysInactive };
}

export function initialNomi(): NomiState {
  return { level: 1, exp: 0, mood: "happy", daysInactive: 0 };
}

/* ── 한 번의 전체 실행 루프 (데모/테스트용) ──────────── */

export interface LoopResult {
  plan: Awaited<ReturnType<typeof runPlanner>>;
  nextAction: Awaited<ReturnType<typeof runPriority>>;
}

/**
 * 목표 하나를 받아 Planner → Priority까지 한 번에 수행.
 * (Coach/Reflection은 각각 이벤트/스케줄로 트리거되므로 루프 외부에서 호출)
 * memory: 개인 실행 메모리 (P0-1) — 있으면 두 Agent 모두의 판단에 주입된다.
 */
export async function runExecutionLoop(
  goal: string,
  completedTaskIds: string[] = [],
  memory?: MemoryProfile | null,
): Promise<LoopResult> {
  const plan = await runPlanner(goal, memory);
  const nextAction = await runPriority(plan.tasks, completedTaskIds, memory);
  return { plan, nextAction };
}

export { runReflection, runCoach, runScheduler, runEisenhower };
export type { ActivityLog };
