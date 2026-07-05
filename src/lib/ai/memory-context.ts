/**
 * 개인 실행 메모리 → 프롬프트 컨텍스트 변환 (P0-1 데이터 플라이휠)
 *
 * 클라이언트(localStorage, 본선에서 Supabase)가 축적한 실행 데이터 요약을
 * 각 Agent의 프롬프트에 주입한다. 같은 목표를 넣어도 사용자의 실행 패턴에
 * 따라 다른 계획·추천이 나오게 만드는 핵심 연결부.
 */
import type { MemoryProfile } from "@/lib/ai/types";

/** MemoryProfile → 프롬프트에 붙일 한국어 컨텍스트 블록 */
export function memoryToPrompt(memory?: MemoryProfile | null): string {
  if (!memory || memory.totalCompleted === 0) {
    return "\n[사용자 실행 메모리] 아직 데이터가 없는 신규 사용자입니다. 부담 없는 작은 성공 경험을 우선하세요.";
  }
  return `
[사용자 실행 메모리 — 반드시 반영할 것]
- 집중이 잘 되는 시간대: ${memory.bestHours}
- 평균 집중 지속 시간: ${memory.avgFocusMinutes}분 (Task 크기·타이머는 이 길이를 넘지 않게)
- 최근 완료율: ${Math.round(memory.completionRate * 100)}%
- 자주 미루는 작업 유형: ${memory.mostPostponed}
- 누적 완료 행동: ${memory.totalCompleted}개
이 패턴에 맞춰 분해 크기·추천·제안을 개인화하세요. (예: 집중 25분인 사용자에게 60분짜리 Task를 주지 말 것)`;
}
