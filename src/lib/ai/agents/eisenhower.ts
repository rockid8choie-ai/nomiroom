/**
 * ⑥ Eisenhower Agent
 * 역할: 쌓여 있는 할 일 목록 전체를 등록된 일정(마감·약속) 맥락과 함께
 *       긴급/중요 매트릭스로 분류한다. (우선순위 탭의 "분석 부탁하기")
 */
import { callAgent } from "@/lib/ai/openai";
import {
  EisenhowerOutputSchema,
  type EisenhowerOutput,
  type MemoryProfile,
} from "@/lib/ai/types";
import { memoryToPrompt } from "@/lib/ai/memory-context";

export interface EisenhowerInput {
  tasks: { id: string; title: string; minutes: number }[];
  /** 마감·약속 맥락 (예: "- 기획서 초안 마감 (2026-07-04)") */
  eventContext: string;
  memory?: MemoryProfile | null;
}

export async function runEisenhower({
  tasks,
  eventContext,
  memory,
}: EisenhowerInput): Promise<EisenhowerOutput> {
  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);
  const weekday = ["일", "월", "화", "수", "목", "금", "토"][today.getDay()];

  const system = `너는 ADHD 사용자를 돕는 앱 '노미'의 Eisenhower Agent다. 오늘은 ${todayIso}(${weekday}요일).
주어진 할 일을 아이젠하워 매트릭스로 분류하라.
- urgent(긴급): 마감이 임박하거나 지연 시 문제가 커지는 일
- important(중요): 장기 목표·성장에 큰 영향을 주는 일
참고 일정(마감/약속):
${eventContext || "(등록된 일정 없음)"}
각 할 일마다 reason(왜 그렇게 분류했는지 1문장, 따뜻하게)과
suggestion(지금 어떻게 시작하면 좋을지 1문장 행동 제안)을 한국어로 작성하라.
입력된 모든 task의 id에 대해 하나씩 결과를 내라.` + memoryToPrompt(memory);

  return callAgent({
    system,
    user: JSON.stringify(tasks, null, 2),
    schema: EisenhowerOutputSchema,
    schemaName: "eisenhower_output",
    mock: {
      items: tasks.map((t, i) => ({
        id: t.id,
        urgent: i === 0,
        important: i < 2,
        reason:
          i === 0
            ? "다른 일의 첫 단추라서 오늘 하면 흐름이 좋아요."
            : "중요하지만 지금 당장은 아니에요. 계획에 넣어두면 충분해요.",
        suggestion:
          i === 0
            ? `${Math.min(t.minutes, 25)}분 타이머를 맞추고 이것부터 시작해보세요.`
            : "집중이 잘 되는 시간대에 배치해두세요.",
      })),
    },
  });
}
