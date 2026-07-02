"use client";
/**
 * NOMI — 실행 루프 데모 UI
 * 목표 입력 → (Planner)Task 분해 → (Priority)다음 행동 → Task 완료로 노미 성장
 *          → 이탈 감지 시 (Coach) 복귀 메시지 → (Reflection) 주간 리포트
 */
import { useState, useEffect, useCallback } from "react";
import NomiCharacter from "./components/NomiCharacter";
import type {
  PlannerOutput,
  PriorityOutput,
  CoachOutput,
  ReflectionOutput,
  NomiState,
} from "@/lib/ai/types";
import { initialNomi, gainExp } from "@/lib/ai/orchestrator";

const DEMO_LOGS = [
  { date: "2026-06-24", taskTitle: "시장조사", completed: true, focusMinutes: 40, postponedCount: 0 },
  { date: "2026-06-25", taskTitle: "경쟁사 분석", completed: true, focusMinutes: 35, postponedCount: 1 },
  { date: "2026-06-26", taskTitle: "발표자료 작성", completed: false, focusMinutes: 15, postponedCount: 3 },
  { date: "2026-06-27", taskTitle: "기능 정의", completed: true, focusMinutes: 50, postponedCount: 0 },
];

export default function Home() {
  const [goal, setGoal] = useState("");
  const [loading, setLoading] = useState(false);
  const [plan, setPlan] = useState<PlannerOutput | null>(null);
  const [next, setNext] = useState<PriorityOutput | null>(null);
  const [done, setDone] = useState<string[]>([]);
  const [nomi, setNomi] = useState<NomiState>(initialNomi());
  const [coach, setCoach] = useState<CoachOutput | null>(null);
  const [report, setReport] = useState<ReflectionOutput | null>(null);
  const [mock, setMock] = useState(false);

  async function submitGoal() {
    if (!goal.trim()) return;
    setLoading(true);
    setReport(null);
    const res = await fetch("/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ goal, completedTaskIds: [] }),
    });
    const data = await res.json();
    setPlan(data.plan);
    setNext(data.nextAction);
    setMock(data.mock);
    setDone([]);
    setLoading(false);
  }

  function completeTask(id: string) {
    if (done.includes(id)) return;
    setDone((d) => [...d, id]);
    setNomi((n) => gainExp(n));
  }

  // ③ Focus Monitoring — 탭 이탈 감지 → Coach 호출
  const handleBlur = useCallback(async () => {
    if (!next || !plan) return;
    const task = plan.tasks.find((t) => t.id === next.recommendedTaskId);
    const res = await fetch("/api/coach", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "tab_blur", awayMinutes: 2, currentTaskTitle: task?.title ?? "작업" }),
    });
    setCoach(await res.json());
  }, [next, plan]);

  useEffect(() => {
    function onVis() {
      if (document.visibilityState === "hidden") handleBlur();
    }
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [handleBlur]);

  async function loadReport() {
    const res = await fetch("/api/reflect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ logs: DEMO_LOGS }),
    });
    setReport(await res.json());
  }

  return (
    <main className="mx-auto max-w-2xl px-5 py-10">
      <header className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-violet-700">NOMI</h1>
          <p className="text-xs text-slate-500">AI 인공 전두엽 · ADHD 실행 지원</p>
        </div>
        <NomiCharacter state={nomi} />
      </header>

      {mock && (
        <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
          ⚙️ Mock 모드로 실행 중입니다. <code>OPENAI_API_KEY</code>를 설정하면 실제 AI로 전환됩니다.
        </p>
      )}

      {/* 목표 입력 */}
      <section className="mb-6 flex gap-2">
        <input
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submitGoal()}
          placeholder="예) 다음 주까지 해커톤 기획서 완성하기"
          className="flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-violet-500"
        />
        <button
          onClick={submitGoal}
          disabled={loading}
          className="rounded-xl bg-violet-600 px-5 py-3 text-sm font-bold text-white hover:bg-violet-700 disabled:opacity-50"
        >
          {loading ? "분해 중..." : "분해하기"}
        </button>
      </section>

      {/* ② 다음 행동 추천 */}
      {next && plan && (
        <section className="mb-5 rounded-2xl bg-violet-50 p-5">
          <div className="mb-1 text-xs font-bold text-violet-500">지금 딱 하나만!</div>
          <div className="text-lg font-bold text-slate-800">
            {plan.tasks.find((t) => t.id === next.recommendedTaskId)?.title}
          </div>
          <p className="mt-1 text-sm text-slate-600">{next.reason}</p>
          <p className="mt-2 text-sm font-medium text-violet-700">
            ⏱ {next.suggestedTimerMinutes}분 집중 · {next.encouragement}
          </p>
        </section>
      )}

      {/* ① 분해된 Task 목록 */}
      {plan && (
        <section className="mb-6">
          <div className="mb-2 text-xs font-bold text-slate-400">🎯 {plan.goalSummary}</div>
          <ul className="space-y-2">
            {plan.tasks.map((t) => {
              const isDone = done.includes(t.id);
              return (
                <li
                  key={t.id}
                  className={`flex items-center justify-between rounded-xl border px-4 py-3 ${
                    isDone ? "border-violet-200 bg-violet-50 opacity-60" : "border-slate-200 bg-white"
                  }`}
                >
                  <div>
                    <div className={`text-sm font-semibold ${isDone ? "text-slate-400 line-through" : "text-slate-800"}`}>
                      {t.title}
                    </div>
                    <div className="text-xs text-slate-500">
                      {t.detail} · {t.estimatedMinutes}분 · {t.difficulty}
                    </div>
                  </div>
                  <button
                    onClick={() => completeTask(t.id)}
                    disabled={isDone}
                    className="shrink-0 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-bold text-white disabled:bg-slate-300"
                  >
                    {isDone ? "완료 ✓" : "완료"}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* ③ Coach 복귀 메시지 */}
      {coach && (
        <section className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <div className="text-xs font-bold text-amber-600">🔔 노미 코치</div>
          <p className="mt-1 text-sm text-slate-700">{coach.message}</p>
          <p className="mt-1 text-xs text-slate-500">👉 {coach.microStep}</p>
          <button onClick={() => setCoach(null)} className="mt-2 text-xs text-amber-700 underline">
            돌아가기
          </button>
        </section>
      )}

      {/* ④ 주간 리포트 */}
      <section className="mb-10">
        <button onClick={loadReport} className="text-sm font-semibold text-violet-600 underline">
          📊 이번 주 리포트 보기
        </button>
        {report && (
          <div className="mt-3 rounded-2xl bg-slate-50 p-5 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <Stat label="완료한 행동" value={`${report.completedCount}개`} />
              <Stat label="총 집중시간" value={`${report.totalFocusMinutes}분`} />
              <Stat label="집중 잘 된 시간" value={report.bestTimeOfDay} />
              <Stat label="자주 미룬 작업" value={report.mostPostponedTask} />
            </div>
            <p className="mt-3 text-slate-700">🔎 {report.insight}</p>
            <p className="mt-1 font-medium text-violet-700">💡 {report.suggestion}</p>
          </div>
        )}
      </section>

      <p className="text-center text-xs text-slate-400">
        탭을 다른 창으로 전환하면 Coach Agent가 복귀 메시지를 보냅니다.
      </p>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white p-3">
      <div className="text-xs text-slate-400">{label}</div>
      <div className="text-base font-bold text-slate-800">{value}</div>
    </div>
  );
}
