/**
 * NOMI — Multi-Agent 공용 타입 & 스키마
 *
 * 모든 Agent 간 데이터는 여기 정의된 Zod 스키마로 검증됩니다.
 * OpenAI Structured Output(json_schema)에 그대로 사용되므로,
 * 이 파일이 곧 "Agent 간 통신 계약(contract)"입니다.
 */
import { z } from "zod";

/* ────────────────────────────────────────────
 * ① Planner Agent — 목표 → Task 분해
 * ──────────────────────────────────────────── */
export const TaskSchema = z.object({
  id: z.string().describe("task의 고유 id (t1, t2 ...)"),
  title: z.string().describe("실행 가능한 행동 단위. 동사로 시작"),
  detail: z.string().describe("이 행동을 어떻게 하는지 한 줄 설명"),
  estimatedMinutes: z.number().int().describe("예상 소요 시간(분)"),
  difficulty: z.enum(["easy", "medium", "hard"]).describe("시작 난이도"),
});
export type Task = z.infer<typeof TaskSchema>;

export const PlannerOutputSchema = z.object({
  goalSummary: z.string().describe("사용자 목표를 한 문장으로 재정리"),
  tasks: z.array(TaskSchema).describe("실행 가능한 행동 단위 목록 (3~7개)"),
});
export type PlannerOutput = z.infer<typeof PlannerOutputSchema>;

/* ────────────────────────────────────────────
 * ② Priority Agent — 지금 할 행동 1개 추천
 * ──────────────────────────────────────────── */
export const PriorityOutputSchema = z.object({
  recommendedTaskId: z.string().describe("지금 시작할 task의 id"),
  reason: z.string().describe("왜 지금 이걸 추천하는지 ADHD 친화적 설명"),
  suggestedTimerMinutes: z.number().int().describe("추천 집중 타이머(분)"),
  encouragement: z.string().describe("행동 개시를 돕는 짧은 응원 한마디"),
});
export type PriorityOutput = z.infer<typeof PriorityOutputSchema>;

/* ────────────────────────────────────────────
 * ③ Coach Agent — 이탈 감지 → 복귀 유도
 * ──────────────────────────────────────────── */
export const FocusEventSchema = z.object({
  type: z.enum(["tab_blur", "idle", "task_abandoned"]).describe("이탈 이벤트 유형"),
  awayMinutes: z.number().describe("자리를 비운/딴짓한 시간(분)"),
  currentTaskTitle: z.string().describe("현재 진행 중이던 task 제목"),
});
export type FocusEvent = z.infer<typeof FocusEventSchema>;

export const CoachOutputSchema = z.object({
  tone: z.enum(["gentle", "playful", "firm"]).describe("메시지 톤"),
  message: z.string().describe("비난하지 않고 복귀를 돕는 메시지"),
  microStep: z.string().describe("복귀를 쉽게 만드는 아주 작은 첫 행동"),
});
export type CoachOutput = z.infer<typeof CoachOutputSchema>;

/* ────────────────────────────────────────────
 * ④ Reflection Agent — 행동 로그 → 주간 리포트
 * ──────────────────────────────────────────── */
export const ActivityLogSchema = z.object({
  date: z.string().describe("YYYY-MM-DD"),
  taskTitle: z.string(),
  completed: z.boolean(),
  focusMinutes: z.number(),
  postponedCount: z.number().describe("미룬 횟수"),
});
export type ActivityLog = z.infer<typeof ActivityLogSchema>;

export const ReflectionOutputSchema = z.object({
  completedCount: z.number().int(),
  totalFocusMinutes: z.number().int(),
  bestTimeOfDay: z.string().describe("가장 집중이 잘 된 시간대"),
  mostPostponedTask: z.string().describe("가장 자주 미룬 작업"),
  insight: z.string().describe("행동 패턴에서 발견한 인사이트"),
  suggestion: z.string().describe("다음 주를 위한 구체적 제안 1가지"),
});
export type ReflectionOutput = z.infer<typeof ReflectionOutputSchema>;

/* ────────────────────────────────────────────
 * ⑤ Scheduler Agent — 두루뭉술한 말 → 일정(event) + 할 일(task) 분류
 *    "화요일 3시 회의 있고, 포트폴리오도 급한데..." 같은
 *    브레인덤프(채팅/음성)를 구조화한다.
 * ──────────────────────────────────────────── */
export const EVENT_CATEGORIES = [
  "Amber", "Coral", "Lavender", "Olive", "Plum",
  "Rose", "Sage", "Sky", "Slate", "Teal",
] as const;

export const ParsedEventSchema = z.object({
  title: z.string().describe("일정 제목"),
  date: z.string().describe("YYYY-MM-DD (상대 날짜는 오늘 기준으로 변환)"),
  time: z.string().nullable().describe("HH:MM, 시간 미지정이면 null"),
  category: z.enum(EVENT_CATEGORIES).describe("일정 색 카테고리"),
});
export type ParsedEvent = z.infer<typeof ParsedEventSchema>;

export const ParsedTaskSchema = z.object({
  title: z.string().describe("할 일 제목 (동사로 시작)"),
  urgent: z.boolean().describe("긴급함 — 시급성 신호('급해','오늘까지','마감')"),
  important: z.boolean().describe("중요함 — 목표·성장·건강과 연결"),
  reason: z.string().describe("왜 그렇게 분류했는지 1문장 (따뜻하게)"),
  suggestion: z.string().describe("지금 어떻게 시작하면 좋을지 1문장"),
  minutes: z.number().int().describe("예상 소요 시간(분), 모르면 25"),
});
export type ParsedTask = z.infer<typeof ParsedTaskSchema>;

export const SchedulerOutputSchema = z.object({
  events: z.array(ParsedEventSchema).describe("날짜·시간이 정해진 일정"),
  tasks: z.array(ParsedTaskSchema).describe("시간이 정해지지 않은 실행 항목"),
});
export type SchedulerOutput = z.infer<typeof SchedulerOutputSchema>;

/* ────────────────────────────────────────────
 * ⑥ Eisenhower Agent — 할 일 목록 → 긴급/중요 매트릭스 분석
 * ──────────────────────────────────────────── */
export const EisenhowerItemSchema = z.object({
  id: z.string().describe("분석 대상 할 일의 id"),
  urgent: z.boolean(),
  important: z.boolean(),
  reason: z.string().describe("분류 근거 1문장 (ADHD 사용자에게 따뜻하게)"),
  suggestion: z.string().describe("지금 어떻게 시작하면 좋을지 1문장"),
});
export type EisenhowerItem = z.infer<typeof EisenhowerItemSchema>;

export const EisenhowerOutputSchema = z.object({
  items: z.array(EisenhowerItemSchema),
});
export type EisenhowerOutput = z.infer<typeof EisenhowerOutputSchema>;

/* ────────────────────────────────────────────
 * 개인 실행 메모리 (P0-1)
 * 클라이언트가 축적한 실행 데이터 요약. 매 Agent 호출에 주입되어
 * "쓸수록 나를 아는" 개인화를 만든다. (없으면 신규 사용자)
 * ──────────────────────────────────────────── */
export interface MemoryProfile {
  bestHours: string; // 예: "오전 10~11시"
  avgFocusMinutes: number; // 평균 집중 지속 시간
  completionRate: number; // 최근 완료율 (0~1)
  mostPostponed: string; // 자주 미루는 작업 유형
  totalCompleted: number; // 누적 완료 수
}

/* ────────────────────────────────────────────
 * AI Companion 「노미」 상태
 * ──────────────────────────────────────────── */
export type NomiMood = "happy" | "excited" | "neutral" | "sleepy" | "sad";

export interface NomiState {
  level: number;
  exp: number; // 0~100
  mood: NomiMood;
  daysInactive: number;
}
