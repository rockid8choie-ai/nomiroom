/**
 * ② Priority Agent
 * 역할: 분해된 Task들 중 "지금 가장 시작하기 쉬운" 행동 1개를 추천한다.
 * 행동 개시 장벽(activation barrier)을 최소화하는 것이 목표.
 */
import { callAgent } from "@/lib/ai/openai";
import {
  PriorityOutputSchema,
  type PriorityOutput,
  type Task,
  type MemoryProfile,
} from "@/lib/ai/types";
import { memoryToPrompt } from "@/lib/ai/memory-context";

const SYSTEM = `너는 ADHD 사용자의 행동 개시를 돕는 Priority Agent다.
주어진 Task 목록과 지금까지의 진행 기록을 보고, "지금 딱 하나만" 시작할 행동을 고른다.

규칙:
- 완료되지 않은 Task 중에서 고른다.
- 이미 많이 미룬 작업보다, 시작 장벽이 낮은(easy) 작업을 우선해 성공 경험을 만든다.
- reason은 "왜 지금 이게 제일 쉬운지"를 따뜻하게 설명.
- suggestedTimerMinutes는 해당 Task 크기에 맞춘 현실적 집중 시간.
- 한국어로 작성.`;

export async function runPriority(
  tasks: Task[],
  completedTaskIds: string[],
  memory?: MemoryProfile | null,
): Promise<PriorityOutput> {
  const remaining = tasks.filter((t) => !completedTaskIds.includes(t.id));
  const target = remaining.find((t) => t.difficulty === "easy") ?? remaining[0];

  return callAgent({
    system: SYSTEM + memoryToPrompt(memory),
    user: JSON.stringify({ tasks, completedTaskIds }, null, 2),
    schema: PriorityOutputSchema,
    schemaName: "priority_output",
    mock: {
      recommendedTaskId: target?.id ?? tasks[0]?.id ?? "t1",
      reason: "이건 자료만 찾으면 되니까 지금 시작하기 제일 부담 없어요.",
      suggestedTimerMinutes: target?.estimatedMinutes ?? 25,
      encouragement: "딱 이것만! 시작이 제일 어려운 거예요 🙌",
    },
  });
}
