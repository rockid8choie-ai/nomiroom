"use client";
/**
 * AI Companion 「노미」 캐릭터
 * 상태(mood/level/exp)에 따라 표정과 경험치 바가 바뀐다.
 */
import type { NomiState, NomiMood } from "@/lib/ai/types";

const FACE: Record<NomiMood, { emoji: string; label: string; ring: string }> = {
  excited: { emoji: "🤩", label: "신남!", ring: "ring-violet-400" },
  happy: { emoji: "😊", label: "행복해요", ring: "ring-violet-300" },
  neutral: { emoji: "🙂", label: "그럭저럭", ring: "ring-slate-300" },
  sleepy: { emoji: "😴", label: "졸려요...", ring: "ring-amber-300" },
  sad: { emoji: "🥺", label: "보고 싶었어요", ring: "ring-blue-300" },
};

export default function NomiCharacter({ state }: { state: NomiState }) {
  const face = FACE[state.mood];
  return (
    <div className="flex flex-col items-center gap-3">
      <div
        className={`flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br from-violet-100 to-indigo-100 text-6xl shadow-inner ring-4 ${face.ring} transition-all`}
      >
        {face.emoji}
      </div>
      <div className="text-center">
        <div className="text-sm font-bold text-violet-700">노미 · Lv.{state.level}</div>
        <div className="text-xs text-slate-500">{face.label}</div>
      </div>
      <div className="h-2 w-32 overflow-hidden rounded-full bg-slate-200">
        <div
          className="h-full rounded-full bg-gradient-to-r from-violet-500 to-indigo-500 transition-all duration-500"
          style={{ width: `${state.exp}%` }}
        />
      </div>
    </div>
  );
}
