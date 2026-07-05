/**
 * ⑤ Scheduler Agent
 * 역할: 채팅·음성으로 두루뭉술하게 쏟아낸 말(브레인덤프)에서 항목을 모두 뽑아
 *       시간이 정해진 것은 "일정(event)", 나머지는 "할 일(task)"로 분류한다.
 *       task에는 아이젠하워(긴급/중요) 1차 분류까지 붙인다.
 */
import { callAgent } from "@/lib/ai/openai";
import { SchedulerOutputSchema, type SchedulerOutput } from "@/lib/ai/types";
import { memoryToPrompt } from "@/lib/ai/memory-context";
import type { MemoryProfile } from "@/lib/ai/types";

function buildSystem(todayIso: string, weekday: string): string {
  return `너는 ADHD 지원 앱 '노미'의 Scheduler Agent다. 오늘은 ${todayIso}(${weekday}요일)이다.
사용자가 채팅·음성으로 두루뭉술하게 말한 내용에서 항목을 모두 뽑아, 각 항목을 두 종류로 분류하라.

1) events(일정): 특정 날짜·시간이 정해진 약속·회의처럼 캘린더에 시각으로 박히는 것.
2) tasks(할 일): "장 봐야 해", "포트폴리오 정리해야 하는데"처럼 정확한 시간이 없는 실행 항목.

규칙:
- 시간이 분명히 언급되면 event, 없거나 애매하면 task.
- 상대 날짜("내일", "다음주 화요일")는 오늘 기준 YYYY-MM-DD로 정확히 변환.
- event의 category: 회의/업무=Sky, 운동=Olive, 약속=Coral, 마감=Rose, 개인=Lavender,
  휴식=Sage, 학업=Slate, 병원=Teal, 중요행사=Amber, 기타=Plum.
- task의 아이젠하워 분류는 사용자의 말투·뉘앙스가 근거다.
  · urgent: "급해", "빨리", "오늘까지", "마감", "까먹기 전에" 같은 시급성 신호
  · important: "꼭", "중요한데", 목표·성장·건강과 연결된 일
  · "언젠가", "심심하면" 같은 말은 둘 다 false.
- reason은 따뜻하게 1문장, suggestion은 지금 시작하는 법 1문장.
- 한국어로 작성.`;
}

export async function runScheduler(
  text: string,
  memory?: MemoryProfile | null,
): Promise<SchedulerOutput> {
  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);
  const weekday = ["일", "월", "화", "수", "목", "금", "토"][today.getDay()];

  return callAgent({
    system: buildSystem(todayIso, weekday) + memoryToPrompt(memory),
    user: text,
    schema: SchedulerOutputSchema,
    schemaName: "scheduler_output",
    mock: {
      events: [
        { title: "팀 회의", date: todayIso, time: "15:00", category: "Sky" },
      ],
      tasks: [
        {
          title: "포트폴리오 정리하기",
          urgent: true,
          important: true,
          reason: "'급하게'라고 하셨고 커리어와 직결된 일이에요.",
          suggestion: "폴더 하나만 열어서 최근 작업물 3개만 골라보세요.",
          minutes: 30,
        },
      ],
    },
  });
}
