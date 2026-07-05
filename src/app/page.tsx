"use client";
/**
 * NOMI — 메인 앱 (디자인 시안 nomi_app.html 포팅 + 본선 P0 기능)
 *
 * 탭: 홈(오늘 타임라인) · 일정(브레인덤프) · 우선순위(아이젠하워) · 리포트 · 마이페이지(노미의 방)
 *
 * P0-1 실행 메모리: 모든 상태를 localStorage에 영속화하고, 축적된 집중 로그로
 *      MemoryProfile을 만들어 매 Agent 호출에 주입한다. (쓸수록 나를 아는 전두엽)
 * P0-2 음성 코치: Coach 메시지를 TTS로 읽어주고, 브레인덤프는 마이크로 입력받는다.
 * P0-3 이탈 감지: 집중 세션 중 탭 이탈 + 무입력(idle)을 감지하고,
 *      백그라운드에는 브라우저 알림 넛지를 보낸다.
 *
 * URL에 ?demo=1 을 붙이면 일주일치 실행 데이터가 시드되어
 * 개인화(리포트/추천)가 채워진 상태로 시연할 수 있다.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import NomiSVG, { SKINS, ACCESSORIES, type NomiExpression } from "./components/NomiSVG";
import type {
  CoachOutput,
  ReflectionOutput,
  ActivityLog,
  PlannerOutput,
  PriorityOutput,
  SchedulerOutput,
  EisenhowerOutput,
} from "@/lib/ai/types";
import {
  type AppState,
  type UITask,
  type UIEvent,
  defaultState,
  loadAppState,
  saveAppState,
  buildMemoryProfile,
  streakDays,
  todayStr,
} from "@/lib/memory";
import { speak, createRecognizer, ensureNotifyPermission, notify } from "@/lib/speech";

/* ───────────────────────── 상수 ───────────────────────── */

const CAT_COLORS: Record<string, string> = {
  Amber: "var(--cal-amber)", Coral: "var(--cal-coral)", Lavender: "var(--cal-lavender)",
  Olive: "var(--cal-olive)", Plum: "var(--cal-plum)", Rose: "var(--cal-rose)",
  Sage: "var(--cal-sage)", Sky: "var(--cal-sky)", Slate: "var(--cal-slate)", Teal: "var(--cal-teal)",
};

const THEMES: Record<string, { name: string; minLevel: number; accent: string }> = {
  sky: { name: "스카이", minLevel: 1, accent: "var(--cal-sky)" },
  sage: { name: "세이지", minLevel: 3, accent: "var(--cal-sage)" },
  lavender: { name: "라벤더", minLevel: 5, accent: "var(--cal-lavender)" },
  rose: { name: "로즈", minLevel: 7, accent: "var(--cal-rose)" },
};

const FURNITURE: Record<string, { name: string; minLevel: number; sub: string }> = {
  plant: { name: "화분", minLevel: 4, sub: "방에 작은 식물이 자라요" },
  rug: { name: "러그", minLevel: 5, sub: "바닥에 러그를 깔아요" },
  shelf: { name: "책장", minLevel: 6, sub: "작은 책장이 생겨요" },
  lights: { name: "조명", minLevel: 7, sub: "포근한 조명을 켜요" },
};

type RoomState = "bored" | "resting" | "tired" | "active";
const STATE_META: Record<RoomState, { label: string; visual: NomiExpression }> = {
  bored: { label: "😴 심심해요", visual: "sleepy" },
  resting: { label: "🌿 편안히 쉬는 중", visual: "calm" },
  tired: { label: "🔋 기운이 없어요", visual: "worried" },
  active: { label: "⚡ 활발해요", visual: "happy" },
};
const IDLE_LINES: Record<RoomState, string[]> = {
  bored: ["노미가 창밖을 물끄러미 보고 있어요...", "노미가 소파에 앉아 멍하니 있어요.", "노미가 혼자 콧노래를 부르고 있어요."],
  resting: ["노미가 화분에 물을 주고 있어요 🌱", "노미가 책을 읽고 있어요 📖", "노미가 기지개를 켜고 있어요."],
  tired: ["노미가 오늘 할 일을 슬쩍 쳐다봐요.", "노미가 소파에 살짝 기대 있어요.", "노미가 기운을 아끼고 있어요."],
  active: ["노미가 방 안을 콩콩 뛰어다녀요!", "노미가 신나서 스트레칭을 해요 💪", "햇살 아래 식물이 반짝여요 ☀️"],
};

type View = "home" | "schedule" | "priority" | "report" | "mypage" | "customize";

/* Eisenhower 사분면: 0=미분석, 1=긴급중요 ... 4=둘다아님 */
function quadOf(t: UITask): number {
  if (t.urgent === undefined || t.important === undefined) return 0;
  if (t.urgent && t.important) return 1;
  if (!t.urgent && t.important) return 2;
  if (t.urgent && !t.important) return 3;
  return 4;
}
function quadRank(t: UITask): number {
  const q = quadOf(t);
  return q === 0 ? 2.5 : q;
}
function PriBadge({ task }: { task: UITask }) {
  const q = quadOf(task);
  if (!q) return null;
  const labels: Record<number, string> = { 1: "🔥 최우선", 2: "⭐ 계획", 3: "⚡ 빠르게", 4: "🌤 나중에" };
  return <span className={`pbadge q${q}`}>{labels[q]}</span>;
}

function isoOffset(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** ?demo=1 — 심사 시연용: 일주일치 실행 데이터가 쌓인 상태 */
function demoSeed(): AppState {
  const s = defaultState();
  s.tasks = [
    { id: "seed1", title: "시장조사 — ADHD 생산성 앱 5개 조사", minutes: 40, done: false, urgent: true, important: true, reason: "기획서의 첫 단추라 오늘 안 하면 뒤 일정이 다 밀려요.", suggestion: "검색만 하면 되니 제일 쉬워요. 25분 타이머 맞추고 이것부터!", postponedCount: 0, createdAt: new Date().toISOString() },
    { id: "seed2", title: "경쟁사 분석 — 차별점 3가지 정리", minutes: 30, done: false, urgent: true, important: true, reason: "시장조사와 이어지는 흐름이라 오늘 함께 끝내면 좋아요.", suggestion: "조사 자료 옆에 두고 차별점 3개만 뽑아보세요.", postponedCount: 0, createdAt: new Date().toISOString() },
    { id: "seed3", title: "핵심 기능 정의 — MVP 기능 4개 확정", minutes: 25, done: false, urgent: false, important: true, reason: "제출의 핵심이지만 조사·분석 뒤에 하는 게 자연스러워요.", suggestion: "앞 두 개를 끝낸 뒤 계획에 넣어두세요.", postponedCount: 0, createdAt: new Date().toISOString() },
    { id: "seed4", title: "발표자료 10장 작성", minutes: 60, done: false, urgent: true, important: false, reason: "분량이 많아 부담되지만, 앞 내용이 정해져야 채울 수 있어요.", suggestion: "지금은 목차만 잡아두세요.", postponedCount: 3, createdAt: new Date().toISOString() },
    { id: "seed5", title: "점심 먹고 산책하기", minutes: 30, done: true, postponedCount: 0, createdAt: new Date().toISOString(), doneAt: new Date().toISOString() },
  ];
  s.events = [
    { id: "ev1", title: "팀 회의 — 역할 분담", date: isoOffset(0), time: "14:00", category: "Sky" },
    { id: "ev2", title: "기획서 초안 마감", date: isoOffset(2), time: null, category: "Rose" },
    { id: "ev3", title: "헬스장", date: isoOffset(1), time: "19:00", category: "Olive" },
    { id: "ev4", title: "멘토 피드백 미팅", date: isoOffset(3), time: "11:00", category: "Coral" },
    { id: "ev5", title: "해커톤 예선 제출", date: isoOffset(5), time: "18:00", category: "Amber" },
  ];
  // 일주일치 집중 로그 — 오전 10시대 성공률이 높은 사용자
  s.focusLogs = [
    { date: isoOffset(-6), hour: 10, minutes: 40, taskTitle: "시장조사", completed: true, distractions: 0 },
    { date: isoOffset(-5), hour: 10, minutes: 35, taskTitle: "경쟁사 분석", completed: true, distractions: 1 },
    { date: isoOffset(-4), hour: 15, minutes: 15, taskTitle: "발표자료 작성", completed: false, distractions: 3 },
    { date: isoOffset(-3), hour: 10, minutes: 50, taskTitle: "기능 정의", completed: true, distractions: 0 },
    { date: isoOffset(-2), hour: 16, minutes: 12, taskTitle: "발표자료 작성", completed: false, distractions: 2 },
    { date: isoOffset(-1), hour: 11, minutes: 30, taskTitle: "와이어프레임 그리기", completed: true, distractions: 1 },
  ];
  s.visitDates = [isoOffset(-2), isoOffset(-1), isoOffset(0)];
  s.level = 3;
  s.xp = 30;
  s.doneCount = 12;
  s.focusMinutes = 182;
  return s;
}

/* ───────────────────────── 메인 컴포넌트 ───────────────────────── */

interface TimerState {
  running: boolean;
  remaining: number; // 초
  total: number; // 초
  taskId: string | null;
  taskTitle: string;
  startHour: number;
  distractions: number;
}
const IDLE_TIMER: TimerState = { running: false, remaining: 0, total: 0, taskId: null, taskTitle: "", startHour: 0, distractions: 0 };

export default function Home() {
  const [app, setApp] = useState<AppState>(defaultState);
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<View>("home");
  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetTab, setSheetTab] = useState<"goal" | "sched">("goal");
  const [goalInput, setGoalInput] = useState("");
  const [dumpInput, setDumpInput] = useState("");
  const [sheetDumpInput, setSheetDumpInput] = useState("");
  const [voiceHint, setVoiceHint] = useState("");
  const [listening, setListening] = useState<0 | 1 | 2>(0); // 0=off 1=일정탭 2=시트

  const [planLoading, setPlanLoading] = useState(false);
  const [dumpLoading, setDumpLoading] = useState(false);
  const [priLoading, setPriLoading] = useState(false);
  const [priTab, setPriTab] = useState<"list" | "matrix">("list");
  const [nextRec, setNextRec] = useState<PriorityOutput | null>(null);

  const [coach, setCoach] = useState<CoachOutput | null>(null);
  const [report, setReport] = useState<ReflectionOutput | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [levelToast, setLevelToast] = useState("");
  const [speech, setSpeech] = useState("");
  const [mock, setMock] = useState(false);
  const [loreOpen, setLoreOpen] = useState(false);
  const [cxTab, setCxTab] = useState<"char" | "room">("char");
  const [idleTick, setIdleTick] = useState(0);

  const [timer, setTimer] = useState<TimerState>(IDLE_TIMER);
  const hiddenAtRef = useRef<number | null>(null);
  const lastActivityRef = useRef(Date.now());
  const idleFiredRef = useRef(false);
  const notifyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [lastActionAt, setLastActionAt] = useState(0);
  const [interacted, setInteracted] = useState(false);

  /* ── 초기화: localStorage 복원 + 접속일 기록 (+ ?demo=1 시드) ── */
  useEffect(() => {
    let s = loadAppState();
    const isDemo = new URLSearchParams(window.location.search).get("demo") === "1";
    if (isDemo) s = demoSeed();
    const today = todayStr();
    if (!s.visitDates.includes(today)) s.visitDates = [...s.visitDates.slice(-60), today];
    setApp(s);
    setReady(true);
  }, []);

  /* ── 영속화 (P0-1) ── */
  useEffect(() => {
    if (ready) saveAppState(app);
  }, [app, ready]);

  /* ── 노미 상태머신 ── */
  const roomState: RoomState = (() => {
    if (!interacted && app.doneCount === 0) return "bored";
    if (timer.running) return "active";
    if (lastActionAt > 0 && Date.now() - lastActionAt < 3 * 60 * 1000) return "resting";
    const pending = app.tasks.filter((t) => !t.done).length;
    const doneToday = app.tasks.filter((t) => t.done && t.doneAt?.slice(0, 10) === todayStr()).length;
    if (pending === 0 && doneToday === 0) return "resting";
    if (pending === 0 && doneToday > 0) return "active";
    return "tired";
  })();

  useEffect(() => {
    const id = setInterval(() => setIdleTick((n) => n + 1), 20000);
    return () => clearInterval(id);
  }, []);
  const idleLine = IDLE_LINES[roomState][idleTick % IDLE_LINES[roomState].length];

  function touch() {
    setInteracted(true);
    setLastActionAt(Date.now());
  }

  /* ── XP / 레벨 ── */
  const xpMax = app.level * 40;
  const applyXP = useCallback((s: AppState, amount: number): AppState => {
    let { level, xp } = s;
    xp += amount;
    let leveled = false;
    while (xp >= level * 40) {
      xp -= level * 40;
      level++;
      leveled = true;
    }
    if (leveled) {
      const msg = `🎉 레벨 업! 이제 Lv.${level}이에요`;
      setLevelToast(msg);
      setTimeout(() => setLevelToast(""), 2600);
    }
    return { ...s, level, xp };
  }, []);

  /* ── ① 목표 분해 (Planner + Priority, 메모리 주입) ── */
  async function decomposeGoal() {
    const goal = goalInput.trim();
    if (!goal || planLoading) return;
    setPlanLoading(true);
    try {
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal, completedTaskIds: [], memory: buildMemoryProfile(app) }),
      });
      const data: PlannerOutput & { nextAction?: PriorityOutput; mock?: boolean } & { plan?: PlannerOutput } =
        await res.json();
      const plan = (data as { plan?: PlannerOutput }).plan;
      const nextAction = (data as { nextAction?: PriorityOutput }).nextAction ?? null;
      if (!plan) throw new Error("no plan");
      setMock(Boolean((data as { mock?: boolean }).mock));
      const stamp = Date.now();
      const newTasks: UITask[] = plan.tasks.map((t, i) => ({
        id: `t${stamp}_${i}`,
        title: t.title,
        detail: t.detail,
        minutes: t.estimatedMinutes,
        difficulty: t.difficulty,
        done: false,
        postponedCount: 0,
        createdAt: new Date().toISOString(),
      }));
      // Priority Agent 추천을 새 id로 매핑
      if (nextAction) {
        const idx = plan.tasks.findIndex((t) => t.id === nextAction.recommendedTaskId);
        setNextRec({ ...nextAction, recommendedTaskId: newTasks[Math.max(idx, 0)]?.id ?? newTasks[0]?.id ?? "" });
      }
      setApp((s) => ({ ...s, tasks: [...s.tasks, ...newTasks] }));
      setGoalInput("");
      setSheetOpen(false);
      setView("home");
      setSpeech(`${plan.tasks.length}개의 할 일로 나눠봤어요! ${nextAction?.encouragement ?? ""}`);
      touch();
    } catch {
      alert("목표를 분해하다가 문제가 생겼어요. 다시 시도해주세요.");
    } finally {
      setPlanLoading(false);
    }
  }

  /* ── ⑤ 브레인덤프 → 일정/할일 (Scheduler) ── */
  async function parseDump(source: 1 | 2) {
    const text = (source === 2 ? sheetDumpInput : dumpInput).trim();
    if (!text || dumpLoading) return;
    setDumpLoading(true);
    try {
      const res = await fetch("/api/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, memory: buildMemoryProfile(app) }),
      });
      const data: SchedulerOutput & { mock?: boolean } = await res.json();
      if (!data.events && !data.tasks) throw new Error("bad response");
      setMock(Boolean(data.mock));
      const stamp = Date.now();
      const newEvents: UIEvent[] = (data.events ?? []).map((e, i) => ({
        id: `e${stamp}_${i}`, title: e.title, date: e.date, time: e.time, category: e.category,
      }));
      const newTasks: UITask[] = (data.tasks ?? []).map((t, i) => ({
        id: `k${stamp}_${i}`, title: t.title, minutes: t.minutes, done: false,
        urgent: t.urgent, important: t.important, reason: t.reason, suggestion: t.suggestion,
        postponedCount: 0, createdAt: new Date().toISOString(),
      }));
      setApp((s) => ({
        ...s,
        events: [...s.events, ...newEvents].sort((a, b) =>
          (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? ""))),
        tasks: [...s.tasks, ...newTasks],
      }));
      if (source === 2) { setSheetDumpInput(""); setSheetOpen(false); setView("home"); }
      else setDumpInput("");
      const msg: string[] = [];
      if (newEvents.length) msg.push(`일정 ${newEvents.length}개`);
      if (newTasks.length) msg.push(`할 일 ${newTasks.length}개`);
      setVoiceHint(`${msg.join(" · ") || "0개"} 정리했어요 ✅`);
      const top = newTasks.find((t) => t.urgent && t.important) ?? newTasks.find((t) => t.important) ?? newTasks[0];
      setSpeech(top
        ? `"${top.title}"이 지금 제일 ${top.urgent && top.important ? "급하고 중요" : top.important ? "중요" : "가벼워"} 보여요. 우선순위 탭에 정리해뒀어요!`
        : "일정 정리 완료 📅");
      touch();
    } catch {
      setVoiceHint("내용을 이해하지 못했어요. 조금 더 구체적으로 말해주세요.");
    } finally {
      setDumpLoading(false);
    }
  }

  /* ── 음성 입력 (P0-2 STT) ── */
  function toggleVoice(source: 1 | 2) {
    if (listening) { setListening(0); return; }
    const rec = createRecognizer({
      onStart: () => { setListening(source); setVoiceHint("듣고 있어요... 말씀해주세요 🎙"); },
      onResult: (text) => {
        if (source === 2) setSheetDumpInput((v) => (v ? `${v} ${text}` : text));
        else setDumpInput((v) => (v ? `${v} ${text}` : text));
        setVoiceHint(`인식됨: "${text}"`);
      },
      onError: () => { setListening(0); setVoiceHint("음성 인식에 실패했어요. 다시 시도해주세요."); },
      onEnd: () => setListening(0),
    });
    if (!rec) { setVoiceHint("이 브라우저는 음성 인식을 지원하지 않아요. 채팅으로 입력해주세요."); return; }
    rec.start();
  }

  /* ── ⑥ 우선순위 분석 (Eisenhower, 메모리 주입) ── */
  async function analyzePriority() {
    const pending = app.tasks.filter((t) => !t.done);
    if (pending.length === 0 || priLoading) return;
    setPriLoading(true);
    try {
      const eventContext = app.events
        .map((e) => `- ${e.title} (${e.date}${e.time ? " " + e.time : ""})`).join("\n");
      const res = await fetch("/api/prioritize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tasks: pending.map((t) => ({ id: t.id, title: t.title, minutes: t.minutes })),
          eventContext,
          memory: buildMemoryProfile(app),
        }),
      });
      const data: EisenhowerOutput & { mock?: boolean } = await res.json();
      if (!data.items) throw new Error("bad response");
      setMock(Boolean(data.mock));
      setApp((s) => ({
        ...s,
        tasks: s.tasks.map((t) => {
          const p = data.items.find((i) => i.id === t.id);
          return p ? { ...t, urgent: p.urgent, important: p.important, reason: p.reason, suggestion: p.suggestion } : t;
        }),
      }));
      setSpeech("할 일을 긴급함·중요함으로 나눠봤어요. 🔥부터 시작해볼까요?");
      touch();
    } catch {
      setSpeech("분석 중 문제가 생겼어요. 다시 시도해주세요.");
    } finally {
      setPriLoading(false);
    }
  }

  /* ── Task 완료 / 집중 타이머 ── */
  const completeTask = useCallback((id: string) => {
    setApp((s) => {
      const task = s.tasks.find((t) => t.id === id);
      if (!task || task.done) return s;
      const next = {
        ...s,
        tasks: s.tasks.map((t) =>
          t.id === id ? { ...t, done: true, doneAt: new Date().toISOString() } : t),
        doneCount: s.doneCount + 1,
      };
      return applyXP(next, Math.max(10, Math.round(task.minutes / 5) * 5));
    });
    touch();
  }, [applyXP]);

  async function startTimer(task: UITask) {
    await ensureNotifyPermission(); // P0-3 백그라운드 넛지 준비
    setTimer({
      running: true, remaining: task.minutes * 60, total: task.minutes * 60,
      taskId: task.id, taskTitle: task.title, startHour: new Date().getHours(), distractions: 0,
    });
    lastActivityRef.current = Date.now();
    idleFiredRef.current = false;
    setSpeech("좋아요, 시작해봐요! 노미가 응원하고 있을게요 💪");
    if (app.voiceCoach) speak(`${task.title}, 시작해봐요! 노미가 옆에 있을게요.`);
    touch();
  }

  const logFocus = useCallback((t: TimerState, completed: boolean) => {
    const focused = Math.max(1, Math.round((t.total - t.remaining) / 60));
    setApp((s) => {
      let next: AppState = {
        ...s,
        focusMinutes: s.focusMinutes + focused,
        focusLogs: [...s.focusLogs.slice(-200), {
          date: todayStr(), hour: t.startHour, minutes: focused,
          taskTitle: t.taskTitle, completed, distractions: t.distractions,
        }],
      };
      if (!completed && t.taskId) {
        next = {
          ...next,
          tasks: next.tasks.map((x) =>
            x.id === t.taskId ? { ...x, postponedCount: x.postponedCount + 1 } : x),
        };
      }
      return next;
    });
  }, []);

  const finishTimer = useCallback((t: TimerState) => {
    logFocus(t, true);
    if (t.taskId) completeTask(t.taskId);
    setTimer(IDLE_TIMER);
    setSpeech("타이머 완료! 정말 잘했어요 🎉");
    if (app.voiceCoach) speak("타이머 완료! 정말 잘했어요!");
  }, [logFocus, completeTask, app.voiceCoach]);

  function giveUpTimer() {
    logFocus(timer, false);
    setTimer(IDLE_TIMER);
    setSpeech("괜찮아요, 여기까지 한 것도 충분해요. 다음에 이어서 해요 🙂");
  }

  useEffect(() => {
    if (!timer.running) return;
    const id = setInterval(() =>
      setTimer((t) => (t.running ? { ...t, remaining: t.remaining - 1 } : t)), 1000);
    return () => clearInterval(id);
  }, [timer.running]);

  useEffect(() => {
    if (timer.running && timer.remaining <= 0) finishTimer(timer);
  }, [timer, finishTimer]);

  /* ── P0-3 이탈 감지 ①: 탭 이탈 → Coach 호출 + 백그라운드 알림 ── */
  const fireCoach = useCallback(async (type: "tab_blur" | "idle", awayMinutes: number) => {
    setTimer((t) => (t.running ? { ...t, distractions: t.distractions + 1 } : t));
    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, awayMinutes, currentTaskTitle: timer.taskTitle || "지금 하던 일" }),
      });
      const data: CoachOutput & { mock?: boolean } = await res.json();
      if (!data.message) return;
      setMock(Boolean(data.mock));
      setCoach(data);
      if (app.voiceCoach) speak(data.message); // P0-2: 노미가 말을 건다
    } catch { /* 코치 실패는 조용히 무시 */ }
  }, [timer.taskTitle, app.voiceCoach]);

  useEffect(() => {
    function onVis() {
      if (document.hidden) {
        if (timer.running) {
          hiddenAtRef.current = Date.now();
          // 5초 넘게 안 돌아오면 백그라운드 넛지
          notifyTimeoutRef.current = setTimeout(() => {
            if (document.hidden) notify("노미 🔔", `"${timer.taskTitle}" 이어서 해볼까요? 노미가 기다리고 있어요.`);
          }, 5000);
        }
      } else {
        if (notifyTimeoutRef.current) clearTimeout(notifyTimeoutRef.current);
        const at = hiddenAtRef.current;
        hiddenAtRef.current = null;
        if (timer.running && at && Date.now() - at > 4000) {
          fireCoach("tab_blur", Math.max(1, Math.round((Date.now() - at) / 60000)));
        }
      }
    }
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [timer.running, timer.taskTitle, fireCoach]);

  /* ── P0-3 이탈 감지 ②: 무입력(idle) ── */
  useEffect(() => {
    const activity = () => {
      lastActivityRef.current = Date.now();
      idleFiredRef.current = false;
    };
    window.addEventListener("pointermove", activity);
    window.addEventListener("keydown", activity);
    window.addEventListener("scroll", activity);
    const check = setInterval(() => {
      if (timer.running && !document.hidden && !idleFiredRef.current &&
        Date.now() - lastActivityRef.current > 120 * 1000) {
        idleFiredRef.current = true;
        fireCoach("idle", 2);
      }
    }, 10000);
    return () => {
      window.removeEventListener("pointermove", activity);
      window.removeEventListener("keydown", activity);
      window.removeEventListener("scroll", activity);
      clearInterval(check);
    };
  }, [timer.running, fireCoach]);

  /* ── ④ 주간 리포트 (실제 축적 로그 사용, P0-1) ── */
  async function loadReport() {
    if (reportLoading) return;
    setReportLoading(true);
    try {
      const logs: ActivityLog[] = app.focusLogs.length > 0
        ? app.focusLogs.map((l) => ({
            date: l.date, taskTitle: l.taskTitle, completed: l.completed,
            focusMinutes: l.minutes,
            postponedCount: app.tasks.find((t) => t.title === l.taskTitle)?.postponedCount ?? l.distractions,
          }))
        : [{ date: todayStr(), taskTitle: "아직 기록 없음", completed: false, focusMinutes: 0, postponedCount: 0 }];
      const res = await fetch("/api/reflect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ logs, memory: buildMemoryProfile(app) }),
      });
      const data: ReflectionOutput & { mock?: boolean } = await res.json();
      setMock(Boolean(data.mock));
      setReport(data);
    } finally {
      setReportLoading(false);
    }
  }

  /* ── 파생값 ── */
  const streak = streakDays(app.visitDates);
  const pendingTasks = app.tasks.filter((t) => !t.done);
  const custom = app.custom;
  const themeAccent = THEMES[custom.theme]?.accent ?? THEMES.sky.accent;
  const furnitureOn = (key: string) =>
    app.level >= FURNITURE[key].minLevel && custom.furniture[key];

  const dayEvents = app.events.filter((e) => e.date === selectedDate);
  const dayTasks = selectedDate === todayStr() ? app.tasks : [];
  const highlightId = (() => {
    const ranked = [...pendingTasks].sort((a, b) => quadRank(a) - quadRank(b));
    if (nextRec && pendingTasks.some((t) => t.id === nextRec.recommendedTaskId))
      return nextRec.recommendedTaskId;
    if (ranked.length && selectedDate === todayStr()) return ranked[0].id;
    const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
    const upcoming = dayEvents.filter((e) => e.time).find((e) => {
      const [h, m] = (e.time as string).split(":").map(Number);
      return h * 60 + m >= nowMin;
    });
    return upcoming?.id ?? null;
  })();

  const miniSpeech = speech ||
    (interacted || app.doneCount > 0 ? "오늘도 힘내봐요! 노미가 응원할게요 🙂" : "안녕하세요! 오늘은 뭘 해볼까요?");

  const weekDays = (() => {
    const base = new Date();
    base.setDate(base.getDate() - ((base.getDay() + 6) % 7)); // 이번 주 월요일
    const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      return {
        iso, name: names[i], num: d.getDate(),
        hasItems: app.events.some((e) => e.date === iso) || (iso === todayStr() && app.tasks.length > 0),
      };
    });
  })();

  const now = new Date();
  const memProfile = buildMemoryProfile(app);

  if (!ready) return <div className="app" />;

  /* ───────────────────────── 렌더 ───────────────────────── */
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand"><span className="dot" />노미</div>
        <div className="streak">🔥 {streak}일째</div>
      </header>

      <div className="mini-strip" onClick={() => setView("mypage")}>
        <div className="mini-avatar">
          <NomiSVG expression={STATE_META[roomState].visual} skin={custom.skin} accessory={custom.accessory} />
        </div>
        <div className="mini-bubble">{miniSpeech}</div>
        <div className="mini-lv">Lv.{app.level}</div>
      </div>

      {mock && (
        <div className="mock-note">⚙️ Mock 모드 — OPENAI_API_KEY를 넣으면 실제 AI로 전환돼요.</div>
      )}

      <main className="nomi-main">
        {/* ============ 홈: 오늘 타임라인 ============ */}
        {view === "home" && (
          <div className="view active">
            <div className="today-date">{`${now.getFullYear()}년 ${now.getMonth() + 1}월 ${now.getDate()}일`}</div>
            <div className="today-title">
              {selectedDate === todayStr() ? "오늘"
                : `${["일", "월", "화", "수", "목", "금", "토"][new Date(selectedDate + "T00:00:00").getDay()]}요일`}
            </div>
            <div className="daystrip">
              {weekDays.map((d) => (
                <div key={d.iso}
                  className={`day-item ${d.iso === todayStr() ? "today" : ""} ${d.iso === selectedDate ? "selected" : ""} ${d.hasItems ? "hasitems" : ""}`}
                  onClick={() => setSelectedDate(d.iso)}>
                  <div className="dname">{d.name}</div>
                  <div className="dnum">{d.num}</div>
                  <div className="dot-ind" />
                </div>
              ))}
            </div>

            <div className="tl">
              {dayEvents.length === 0 && dayTasks.length === 0 && (
                <div className="empty">이 날은 계획된 일이 없어요.<br />+ 버튼으로 목표나 일정을 추가해보세요!</div>
              )}
              {[...dayEvents].sort((a, b) => (a.time ?? "99:99").localeCompare(b.time ?? "99:99")).map((e) => (
                <div key={e.id} className={`tl-item ${e.id === highlightId ? "active" : ""}`}>
                  <div className="tl-dot" />
                  <div className="tl-card" onClick={() => setExpandedId(expandedId === e.id ? null : e.id)}>
                    <div className="tl-top">
                      <span className="tl-title">
                        <span className="chip" style={{ background: CAT_COLORS[e.category] ?? "var(--cal-slate)" }} />
                        {e.title}
                      </span>
                      <span className="tl-time">{e.time ?? "하루종일"}</span>
                    </div>
                    {expandedId === e.id && (
                      <div className="tl-detail">
                        <button className="ghost" onClick={(ev) => {
                          ev.stopPropagation();
                          setApp((s) => ({ ...s, events: s.events.filter((x) => x.id !== e.id) }));
                        }}>삭제</button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {dayTasks.map((t) => (
                <div key={t.id} className={`tl-item ${t.id === highlightId && !t.done ? "active" : ""} ${t.done ? "done" : ""}`}>
                  <div className="tl-dot" />
                  <div className="tl-card" onClick={() => setExpandedId(expandedId === t.id ? null : t.id)}>
                    <div className="tl-top">
                      <span className="tl-title">🎯 {t.title}<PriBadge task={t} /></span>
                      <span className="tl-time">
                        {timer.running && timer.taskId === t.id
                          ? `${String(Math.floor(timer.remaining / 60)).padStart(2, "0")}:${String(timer.remaining % 60).padStart(2, "0")}`
                          : t.done ? "완료" : `${t.minutes}분`}
                      </span>
                    </div>
                    <div className="tl-sub">
                      {t.done ? "수고했어요!" : timer.taskId === t.id && timer.running ? "집중하는 중… 노미가 지켜보고 있어요" : t.detail ?? "실행 예정"}
                    </div>
                    {expandedId === t.id && !t.done && (
                      <div className="tl-detail">
                        {timer.running && timer.taskId === t.id ? (
                          <button className="ghost" onClick={(ev) => { ev.stopPropagation(); giveUpTimer(); }}>
                            ⏸ 오늘은 여기까지
                          </button>
                        ) : (
                          <>
                            <button className="primary" onClick={(ev) => { ev.stopPropagation(); startTimer(t); }}>
                              ▶ 시작하기
                            </button>
                            <button className="ghost" onClick={(ev) => { ev.stopPropagation(); completeTask(t.id); }}>
                              ✓ 완료 처리
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ============ 일정: 브레인덤프 ============ */}
        {view === "schedule" && (
          <div className="view active">
            <h2 className="section-title"><span className="bar" />일정 말하기</h2>
            <p className="section-desc">
              두루뭉술하게 말해도 괜찮아요. 노미가 시간이 정해진 건 <b>일정</b>으로,
              나머지는 <b>할 일</b>로 나눠서 급한 것·중요한 것까지 정리해줘요.
            </p>
            <div className="row">
              <input type="text" className="nomi-input" value={dumpInput}
                onChange={(e) => setDumpInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && parseDump(1)}
                placeholder="예: 화요일 3시 팀 회의, 포트폴리오 급하게 정리해야 하고..." />
              <button className={`btn-mic ${listening === 1 ? "listening" : ""}`} onClick={() => toggleVoice(1)}>🎙</button>
            </div>
            <div className="row">
              <button className="btn btn-primary btn-block" disabled={dumpLoading} onClick={() => parseDump(1)}>
                {dumpLoading ? <span className="loading-dots"><span /><span /><span /></span> : "📅 정리해서 추가하기"}
              </button>
            </div>
            <div className="voice-hint">{voiceHint}</div>

            <h2 className="section-title"><span className="bar" />전체 일정</h2>
            {app.events.length === 0 ? (
              <div className="empty">아직 등록된 일정이 없어요.<br />노미에게 말해보세요 🎙</div>
            ) : (
              Object.entries(
                app.events.reduce<Record<string, UIEvent[]>>((acc, e) => {
                  (acc[e.date] = acc[e.date] ?? []).push(e);
                  return acc;
                }, {}),
              ).sort(([a], [b]) => a.localeCompare(b)).map(([date, list]) => {
                const d = new Date(date + "T00:00:00");
                return (
                  <div className="day-group" key={date}>
                    <div className="day-label">
                      {`${d.getMonth() + 1}월 ${d.getDate()}일 (${["일", "월", "화", "수", "목", "금", "토"][d.getDay()]})`}
                    </div>
                    {list.map((e) => (
                      <div className="event" key={e.id}>
                        <span className="chip" style={{ background: CAT_COLORS[e.category] ?? "var(--cal-slate)" }} />
                        <span className="etitle">{e.title}</span>
                        <span className="etime">{e.time ?? "하루 종일"}</span>
                        <button className="edel" onClick={() =>
                          setApp((s) => ({ ...s, events: s.events.filter((x) => x.id !== e.id) }))}>✕</button>
                      </div>
                    ))}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* ============ 우선순위: 아이젠하워 ============ */}
        {view === "priority" && (
          <div className="view active">
            <h2 className="section-title"><span className="bar" />우선순위 분석</h2>
            <p className="section-desc">노미가 긴급함·중요함을 기준으로 할 일을 자동 분류해줘요.
              {memProfile && " 당신의 실행 패턴도 함께 반영돼요."}</p>
            <div className="row" style={{ marginTop: 0 }}>
              <button className="btn btn-primary btn-block" disabled={priLoading} onClick={analyzePriority}>
                {priLoading ? <span className="loading-dots"><span /><span /><span /></span> : "🧠 노미에게 분석 부탁하기"}
              </button>
            </div>

            {(() => {
              const analyzed = pendingTasks.filter((t) => quadOf(t) > 0);
              if (!analyzed.length) return null;
              const top = [...analyzed].sort((a, b) => quadRank(a) - quadRank(b))[0];
              return (
                <div className="suggest-card" style={{ marginTop: 12 }}>
                  <div className="tag">🎯 노미의 추천 · 지금 이것부터</div>
                  <div className="stitle">{top.title}</div>
                  <div className="sreason">{top.suggestion || top.reason}</div>
                </div>
              );
            })()}

            <div className="pri-toolbar" style={{ marginTop: 12 }}>
              <div className="seg mini">
                <button className={priTab === "list" ? "active" : ""} onClick={() => setPriTab("list")}>목록순</button>
                <button className={priTab === "matrix" ? "active" : ""} onClick={() => setPriTab("matrix")}>매트릭스</button>
              </div>
            </div>

            {priTab === "list" ? (
              pendingTasks.length === 0 ? <div className="empty">할 일이 없어요.</div> : (
                [...pendingTasks].sort((a, b) => quadRank(a) - quadRank(b)).map((t) => (
                  <div className="pri-list-item" key={t.id}>
                    <div className="plt">{t.title}<PriBadge task={t} /></div>
                    <div className="plr">{t.reason ?? "아직 분석 전이에요. 위 버튼을 눌러주세요."}</div>
                  </div>
                ))
              )
            ) : (
              <div className="matrix">
                {[
                  { q: 1, head: "🔥 긴급 · 중요", sub: "가장 먼저" },
                  { q: 2, head: "⭐ 중요 · 안긴급", sub: "계획해서" },
                  { q: 3, head: "⚡ 긴급 · 안중요", sub: "빠르게 처리" },
                  { q: 4, head: "🌤 안긴급 · 안중요", sub: "나중에/삭제" },
                ].map(({ q, head, sub }) => (
                  <div className={`qbox q${q}`} key={q}>
                    <span className="qhead">{head}<br /><span style={{ fontWeight: 500 }}>{sub}</span></span>
                    {pendingTasks.filter((t) => quadOf(t) === q).map((t) => (
                      <div className="qchip" key={t.id}>{t.title}</div>
                    ))}
                    {pendingTasks.filter((t) => quadOf(t) === q).length === 0 && (
                      <div style={{ fontSize: 11, opacity: 0.5 }}>비어 있음</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ============ 리포트 ============ */}
        {view === "report" && (
          <div className="view active">
            <h2 className="section-title"><span className="bar" />이번 주 리포트</h2>
            <div className="stat-card">
              <div className="stat-row">
                <span className="stat-title">완료한 행동</span>
                <span className="stat-val">{app.doneCount}개</span>
              </div>
              <div className="bar-bg"><div className="bar-fill" style={{ width: `${Math.min(100, app.doneCount * 8)}%` }} /></div>
            </div>
            <div className="stat-card">
              <div className="stat-row">
                <span className="stat-title">총 집중 시간</span>
                <span className="stat-val">
                  {app.focusMinutes >= 60 ? `${Math.floor(app.focusMinutes / 60)}시간 ${app.focusMinutes % 60}분` : `${app.focusMinutes}분`}
                </span>
              </div>
              <div className="bar-bg"><div className="bar-fill" style={{ width: `${Math.min(100, app.focusMinutes / 4)}%` }} /></div>
            </div>
            {memProfile && (
              <>
                <div className="stat-card">
                  <div className="stat-row">
                    <span className="stat-title">가장 집중된 시간대</span>
                    <span className="stat-val" style={{ fontSize: 15 }}>{memProfile.bestHours} ☀️</span>
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-row">
                    <span className="stat-title">자주 미룬 작업</span>
                    <span className="stat-val" style={{ fontSize: 14, color: memProfile.mostPostponed !== "없음" ? "var(--err)" : undefined }}>
                      {memProfile.mostPostponed}
                    </span>
                  </div>
                </div>
              </>
            )}

            <div className="row">
              <button className="btn btn-primary btn-block" disabled={reportLoading} onClick={loadReport}>
                {reportLoading ? <span className="loading-dots"><span /><span /><span /></span> : "🔎 노미의 분석 받아보기"}
              </button>
            </div>
            {report && (
              <>
                <div className="tip-card" style={{ marginTop: 10 }}>🔎 {report.insight}</div>
                <div className="tip-card">💡 노미의 제안: {report.suggestion}</div>
              </>
            )}
            {app.focusLogs.length === 0 && (
              <div className="demo-note">* 집중 세션을 시작하면 실제 데이터가 자동으로 쌓여요.</div>
            )}
          </div>
        )}

        {/* ============ 마이페이지: 노미의 방 ============ */}
        {view === "mypage" && (
          <div className="view active">
            <h2 className="section-title"><span className="bar" />노미의 방</h2>
            <div className={`room state-${roomState}`}>
              <div className="room-window" />
              <div className="room-sun" />
              <div className="room-star" />
              <div className="room-lights" style={{ opacity: furnitureOn("lights") ? 1 : 0 }}>
                <span /><span /><span /><span /><span />
              </div>
              <div className="room-shelf" style={{ height: furnitureOn("shelf") ? 40 : 0 }} />
              <div className="room-rug" style={{ opacity: furnitureOn("rug") ? 1 : 0, background: themeAccent }} />
              <div className="room-plant" style={{ height: furnitureOn("plant") ? 46 : 0 }}>
                <div className="stem" />
              </div>
              <div className="state-label">{STATE_META[roomState].label}</div>
              <div className="room-bubble">{speech || idleLine}</div>
              <div className="room-char">
                <NomiSVG expression={STATE_META[roomState].visual} skin={custom.skin} accessory={custom.accessory} />
              </div>
            </div>

            <div className="row" style={{ marginTop: 12 }}>
              <button className="btn btn-primary btn-block" onClick={() => setView("customize")}>🎨 노미 & 방 꾸미기</button>
            </div>

            <div className="xp-card">
              <div className="xp-top">
                <span className="xp-lv">Lv.{app.level}</span>
                <span className="xp-num">{app.xp} / {xpMax} XP</span>
              </div>
              <div className="bar-bg">
                <div className="bar-fill" style={{ width: `${Math.min(100, Math.round((app.xp / xpMax) * 100))}%` }} />
              </div>
            </div>

            <div className="stat-grid">
              <div className="pill"><span className="num">{app.doneCount}</span><span className="lbl">완료한 행동</span></div>
              <div className="pill"><span className="num">{app.focusMinutes}분</span><span className="lbl">집중 시간</span></div>
              <div className="pill"><span className="num">{streak}일</span><span className="lbl">연속 접속</span></div>
            </div>

            <div className="toggle-row" style={{ marginTop: 14 }}>
              <div>
                <div className="tr-label">🔊 음성 코치</div>
                <div className="tr-sub">이탈했을 때 노미가 목소리로 말을 걸어요</div>
              </div>
              <div className={`switch ${app.voiceCoach ? "on" : ""}`}
                onClick={() => setApp((s) => ({ ...s, voiceCoach: !s.voiceCoach }))}>
                <div className="knob" />
              </div>
            </div>

            <div className={`lore-toggle ${loreOpen ? "open" : ""}`} onClick={() => setLoreOpen(!loreOpen)}>
              <div className="lore-head">노미는 어떤 친구인가요? <span className="arrow">⌄</span></div>
              <div className="lore-body">
                노미는 사용자의 실행 에너지로 살아가는 AI 친구예요. 일정을 추가하거나 행동을 시작하면 기운을 얻고,
                완료하면 경험치를 얻어 성장해요. 레벨은 한 번 오르면 절대 내려가지 않아요 — 그건 당신의 성취니까요.
                반대로 오랫동안 실행이 없어도 노미는 절대 혼내지 않아요. 그저 혼자 책을 읽거나 화분에 물을 주며
                당신이 돌아오기를 기다릴 뿐이에요.
              </div>
            </div>
          </div>
        )}

        {/* ============ 꾸미기 ============ */}
        {view === "customize" && (
          <div className="view active">
            <div className="cx-header">
              <button className="cx-back" onClick={() => setView("mypage")}>←</button>
              <h2 className="section-title" style={{ margin: 0 }}><span className="bar" />노미 & 방 꾸미기</h2>
            </div>
            <div className="cx-preview">
              <div className="room-char">
                <NomiSVG expression="happy" skin={custom.skin} accessory={custom.accessory} />
              </div>
            </div>
            <div className="seg">
              <button className={cxTab === "char" ? "active" : ""} onClick={() => setCxTab("char")}>🐣 캐릭터</button>
              <button className={cxTab === "room" ? "active" : ""} onClick={() => setCxTab("room")}>🛋 방</button>
            </div>

            {cxTab === "char" ? (
              <>
                <h2 className="section-title" style={{ marginTop: 6 }}><span className="bar" />피부색</h2>
                <div className="swatch-grid">
                  {Object.entries(SKINS).map(([key, s]) => {
                    const locked = app.level < s.minLevel;
                    return (
                      <div key={key}
                        className={`swatch ${key === custom.skin ? "selected" : ""} ${locked ? "locked" : ""}`}
                        onClick={() => !locked && setApp((st) => ({ ...st, custom: { ...st.custom, skin: key } }))}>
                        {locked && <span className="sw-lock">🔒</span>}
                        <div className="sw-dot" style={{ background: `linear-gradient(135deg,${s.stops[0]},${s.stops[2]})` }} />
                        <div className="sw-label">{s.name}{locked && <><br /><span style={{ fontSize: 9 }}>Lv.{s.minLevel}</span></>}</div>
                      </div>
                    );
                  })}
                </div>
                <h2 className="section-title"><span className="bar" />액세서리</h2>
                <div className="swatch-grid">
                  {Object.entries(ACCESSORIES).map(([key, a]) => {
                    const locked = app.level < a.minLevel;
                    const icon = { none: "🚫", bow: "🎀", glasses: "👓", star: "⭐" }[key];
                    return (
                      <div key={key}
                        className={`swatch ${key === custom.accessory ? "selected" : ""} ${locked ? "locked" : ""}`}
                        onClick={() => !locked && setApp((st) => ({ ...st, custom: { ...st.custom, accessory: key } }))}>
                        {locked && <span className="sw-lock">🔒</span>}
                        <div className="sw-dot" style={{ background: "var(--n100)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>{icon}</div>
                        <div className="sw-label">{a.name}{locked && <><br /><span style={{ fontSize: 9 }}>Lv.{a.minLevel}</span></>}</div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                <h2 className="section-title" style={{ marginTop: 6 }}><span className="bar" />방 테마</h2>
                <div className="swatch-grid">
                  {Object.entries(THEMES).map(([key, t]) => {
                    const locked = app.level < t.minLevel;
                    return (
                      <div key={key}
                        className={`swatch ${key === custom.theme ? "selected" : ""} ${locked ? "locked" : ""}`}
                        onClick={() => !locked && setApp((st) => ({ ...st, custom: { ...st.custom, theme: key } }))}>
                        {locked && <span className="sw-lock">🔒</span>}
                        <div className="sw-dot" style={{ background: t.accent }} />
                        <div className="sw-label">{t.name}{locked && <><br /><span style={{ fontSize: 9 }}>Lv.{t.minLevel}</span></>}</div>
                      </div>
                    );
                  })}
                </div>
                <h2 className="section-title"><span className="bar" />가구 · 소품</h2>
                {Object.entries(FURNITURE).map(([key, f]) => {
                  const locked = app.level < f.minLevel;
                  const on = custom.furniture[key] && !locked;
                  return (
                    <div className="toggle-row" key={key}>
                      <div>
                        <div className="tr-label">{f.name}{locked && " 🔒"}</div>
                        <div className="tr-sub">{locked ? `Lv.${f.minLevel}에 열려요` : f.sub}</div>
                      </div>
                      <div className={`switch ${on ? "on" : ""} ${locked ? "locked" : ""}`}
                        onClick={() => !locked && setApp((st) => ({
                          ...st,
                          custom: { ...st.custom, furniture: { ...st.custom.furniture, [key]: !st.custom.furniture[key] } },
                        }))}>
                        <div className="knob" />
                      </div>
                    </div>
                  );
                })}
              </>
            )}
          </div>
        )}
      </main>

      <button className="fab" onClick={() => setSheetOpen(true)}>+</button>

      <nav className="bottomnav">
        {([
          ["home", "🏠", "홈"], ["schedule", "📅", "일정"], ["priority", "🎯", "우선순위"],
          ["report", "📊", "리포트"], ["mypage", "🙂", "마이페이지"],
        ] as [View, string, string][]).map(([v, icon, label]) => (
          <button key={v} className={(view === v || (view === "customize" && v === "mypage")) ? "active" : ""}
            onClick={() => setView(v)}>
            <span className="icon">{icon}</span>{label}
          </button>
        ))}
      </nav>

      {/* 추가 시트 */}
      <div className={`sheet-overlay ${sheetOpen ? "show" : ""}`} onClick={() => setSheetOpen(false)} />
      <div className={`sheet ${sheetOpen ? "show" : ""}`}>
        <button className="close-sheet" onClick={() => setSheetOpen(false)}>✕</button>
        <div className="sheet-handle" />
        <div className="seg">
          <button className={sheetTab === "goal" ? "active" : ""} onClick={() => setSheetTab("goal")}>🎯 목표</button>
          <button className={sheetTab === "sched" ? "active" : ""} onClick={() => setSheetTab("sched")}>📅 일정</button>
        </div>
        {sheetTab === "goal" ? (
          <div>
            <textarea className="nomi-input" rows={2} value={goalInput}
              onChange={(e) => setGoalInput(e.target.value)}
              placeholder="예: 다음 주까지 해커톤 기획서 완성하기" />
            <div className="row">
              <button className="btn btn-primary btn-block" disabled={planLoading} onClick={decomposeGoal}>
                {planLoading ? <span className="loading-dots"><span /><span /><span /></span> : "✨ 노미에게 쪼개달라고 하기"}
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="row">
              <input type="text" className="nomi-input" value={sheetDumpInput}
                onChange={(e) => setSheetDumpInput(e.target.value)}
                placeholder="예: 내일 2시 병원 예약, 발표 자료도 정리해야 해" />
              <button className={`btn-mic ${listening === 2 ? "listening" : ""}`} onClick={() => toggleVoice(2)}>🎙</button>
            </div>
            <div className="row">
              <button className="btn btn-primary btn-block" disabled={dumpLoading} onClick={() => parseDump(2)}>
                {dumpLoading ? <span className="loading-dots"><span /><span /><span /></span> : "📅 정리해서 추가하기"}
              </button>
            </div>
            <div className="voice-hint">{voiceHint}</div>
          </div>
        )}
      </div>

      {/* 코치 토스트 (P0-2/P0-3) */}
      <div className={`coach-toast ${coach ? "show" : ""}`}>
        <div className="emoji">🔔</div>
        <div>
          <p>{coach?.message}</p>
          {coach?.microStep && <p className="micro">👉 {coach.microStep}</p>}
          <div className="actions">
            <button style={{ background: "var(--p500)", color: "#fff" }} onClick={() => setCoach(null)}>돌아왔어요</button>
            <button style={{ background: "var(--n100)", color: "var(--n700)" }} onClick={() => setCoach(null)}>5분만 쉴게요</button>
          </div>
        </div>
      </div>

      <div className={`level-toast ${levelToast ? "show" : ""}`}>{levelToast}</div>
    </div>
  );
}
