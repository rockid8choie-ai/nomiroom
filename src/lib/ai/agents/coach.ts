/**
 * ③ Coach Agent
 * 역할: 집중 이탈(탭 이동/자리 비움/작업 포기)을 감지했을 때,
 *       비난하지 않고 자연스럽게 작업으로 복귀시키는 메시지를 생성한다.
 */
import { callAgent } from "@/lib/ai/openai";
import {
  CoachOutputSchema,
  type CoachOutput,
  type FocusEvent,
} from "@/lib/ai/types";

const SYSTEM = `너는 ADHD 사용자의 집중 복귀를 돕는 Coach Agent다.
사용자가 딴 길로 샜을 때, 절대 비난하지 않고 부드럽게 다시 작업으로 데려온다.

규칙:
- 죄책감을 주지 않는다. ("또 딴짓했네요" 같은 표현 금지)
- microStep: 복귀를 쉽게 만드는 아주 작은 첫 행동을 제시. (예: "딱 한 문장만 읽어볼까요?")
- awayMinutes가 길수록 tone을 gentle하게, 짧으면 playful하게 조절.
- 이모지를 1개 정도 자연스럽게 사용.
- 한국어로 작성.`;

export async function runCoach(event: FocusEvent): Promise<CoachOutput> {
  return callAgent({
    system: SYSTEM,
    user: JSON.stringify(event, null, 2),
    schema: CoachOutputSchema,
    schemaName: "coach_output",
    mock: {
      tone: event.awayMinutes > 10 ? "gentle" : "playful",
      message: `잠깐 다른 데 다녀왔군요, 괜찮아요 😌 '${event.currentTaskTitle}' 딱 5분만 더 해볼까요?`,
      microStep: "지금 열려 있던 문서로 돌아가서 첫 줄만 다시 읽어봐요.",
    },
  });
}
