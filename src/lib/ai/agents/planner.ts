/**
 * ① Planner Agent
 * 역할: 사용자의 자연어 목표를 "실행 가능한 행동 단위(Task)"로 분해한다.
 * ADHD 사용자를 위해 각 Task는 작고, 시작 난이도가 명시되어야 한다.
 */
import { callAgent } from "@/lib/ai/openai";
import { PlannerOutputSchema, type PlannerOutput, type MemoryProfile } from "@/lib/ai/types";
import { memoryToPrompt } from "@/lib/ai/memory-context";

const SYSTEM = `너는 ADHD 사용자의 실행 기능(Executive Function)을 돕는 Planner Agent다.
사용자가 입력한 목표를 "지금 당장 시작할 수 있는" 작은 행동 단위(Task)로 분해하라.

규칙:
- Task는 3~7개. 너무 많으면 압도되므로 핵심만.
- 각 Task는 동사로 시작하는 구체적 행동. (예: "경쟁사 3곳 기능표 만들기")
- 큰 덩어리를 그대로 두지 말고, 15~50분 안에 끝낼 수 있는 크기로 쪼갠다.
- difficulty(easy/medium/hard)는 "시작하는 데 드는 심리적 장벽" 기준으로 판단.
- 한국어로 작성.`;

export async function runPlanner(
  goal: string,
  memory?: MemoryProfile | null,
): Promise<PlannerOutput> {
  return callAgent({
    system: SYSTEM + memoryToPrompt(memory),
    user: `목표: ${goal}`,
    schema: PlannerOutputSchema,
    schemaName: "planner_output",
    mock: {
      goalSummary: `'${goal}'을(를) 실행 가능한 단계로 나눴어요.`,
      tasks: [
        { id: "t1", title: "자료 조사부터 시작하기", detail: "관련 정보를 5개만 빠르게 모아요.", estimatedMinutes: 25, difficulty: "easy" },
        { id: "t2", title: "핵심 항목 3가지 정리하기", detail: "모은 자료에서 중요한 것만 추려요.", estimatedMinutes: 20, difficulty: "easy" },
        { id: "t3", title: "초안 작성하기", detail: "완벽하지 않아도 일단 뼈대를 잡아요.", estimatedMinutes: 40, difficulty: "medium" },
        { id: "t4", title: "검토하고 다듬기", detail: "초안을 읽으며 어색한 부분을 고쳐요.", estimatedMinutes: 30, difficulty: "medium" },
      ],
    },
  });
}
