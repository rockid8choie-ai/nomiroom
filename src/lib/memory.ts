/**
 * 개인 실행 메모리 — 클라이언트 영속화 & 프로필 집계 (P0-1)
 *
 * MVP는 localStorage에 저장한다. 본선에서 Supabase로 교체할 때
 * loadAppState/saveAppState만 바꾸면 되도록 이 파일에 격리했다.
 *
 * 핵심: buildMemoryProfile()이 축적된 focusLogs에서
 * "집중 잘 되는 시간대 / 평균 집중 길이 / 완료율 / 자주 미루는 일"을 계산하고,
 * 이 프로필이 매 Agent 호출에 주입된다 → 쓸수록 나를 아는 전두엽.
 */
import type { MemoryProfile } from "@/lib/ai/types";

export interface UITask {
  id: string;
  title: string;
  minutes: number;
  done: boolean;
  detail?: string;
  difficulty?: "easy" | "medium" | "hard";
  /** Eisenhower 분석 결과 (분석 전이면 undefined) */
  urgent?: boolean;
  important?: boolean;
  reason?: string;
  suggestion?: string;
  postponedCount: number;
  createdAt: string; // ISO
  doneAt?: string; // ISO
}

export interface UIEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string | null; // HH:MM
  category: string;
}

/** 집중 세션 1회의 기록 — 프로필 집계의 원료 */
export interface FocusLog {
  date: string; // YYYY-MM-DD
  hour: number; // 시작 시각 (0~23)
  minutes: number; // 실제 집중한 분
  taskTitle: string;
  completed: boolean;
  distractions: number; // 세션 중 이탈 횟수
}

export interface Customization {
  skin: string;
  accessory: string;
  theme: string;
  furniture: Record<string, boolean>;
}

export interface AppState {
  tasks: UITask[];
  events: UIEvent[];
  level: number;
  xp: number;
  doneCount: number;
  focusMinutes: number;
  focusLogs: FocusLog[];
  visitDates: string[]; // 접속한 날짜들 (streak 계산)
  voiceCoach: boolean; // 음성 코치 on/off
  custom: Customization;
}

const KEY = "nomi-app-state-v1";

export function defaultState(): AppState {
  return {
    tasks: [],
    events: [],
    level: 1,
    xp: 0,
    doneCount: 0,
    focusMinutes: 0,
    focusLogs: [],
    visitDates: [],
    voiceCoach: true,
    custom: {
      skin: "teal",
      accessory: "none",
      theme: "sky",
      furniture: { plant: true, rug: true, shelf: true, lights: true },
    },
  };
}

export function loadAppState(): AppState {
  if (typeof window === "undefined") return defaultState();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    return { ...defaultState(), ...JSON.parse(raw) };
  } catch {
    return defaultState();
  }
}

export function saveAppState(state: AppState) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* 저장 실패는 치명적이지 않음 */
  }
}

export function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** 오늘 포함 연속 접속일 수 */
export function streakDays(visitDates: string[]): number {
  const set = new Set(visitDates);
  let streak = 0;
  const d = new Date();
  for (;;) {
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (!set.has(iso)) break;
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

const HOUR_LABEL = (h: number) =>
  h < 12 ? `오전 ${h === 0 ? 12 : h}~${h + 1}시` : `오후 ${h === 12 ? 12 : h - 12}~${h - 11}시`;

/** 축적된 실행 데이터 → Agent 주입용 프로필 (데이터가 없으면 null) */
export function buildMemoryProfile(state: AppState): MemoryProfile | null {
  const logs = state.focusLogs;
  if (state.doneCount === 0 && logs.length === 0) return null;

  // 시간대별 완료 가중 집계 → 가장 성공적인 시간대
  const byHour = new Map<number, number>();
  logs.forEach((l) => {
    byHour.set(l.hour, (byHour.get(l.hour) ?? 0) + l.minutes * (l.completed ? 1.5 : 1));
  });
  const bestHour = [...byHour.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];

  const avgFocus =
    logs.length > 0 ? Math.round(logs.reduce((s, l) => s + l.minutes, 0) / logs.length) : 25;

  const totalTasks = state.tasks.length;
  const completionRate =
    totalTasks > 0 ? state.tasks.filter((t) => t.done).length / totalTasks : 0;

  const mostPostponed =
    [...state.tasks].sort((a, b) => b.postponedCount - a.postponedCount)[0];

  return {
    bestHours: bestHour !== undefined ? HOUR_LABEL(bestHour) : "아직 파악 중",
    avgFocusMinutes: avgFocus,
    completionRate: Math.round(completionRate * 100) / 100,
    mostPostponed:
      mostPostponed && mostPostponed.postponedCount > 0 ? mostPostponed.title : "없음",
    totalCompleted: state.doneCount,
  };
}
