"use client";
/**
 * 노미 캐릭터 SVG — 표정(state) × 피부(skin) × 액세서리(accessory)
 * 디자인 시안(nomi_app.html)의 벡터를 그대로 포팅했다.
 */
import { useId } from "react";

export const SKINS: Record<
  string,
  { name: string; minLevel: number; stops: [string, string, string] }
> = {
  teal: { name: "민트 젤리", minLevel: 1, stops: ["#8FEEDD", "#4FCDBB", "#2FAF9E"] },
  jelly: { name: "무지개 젤리", minLevel: 1, stops: ["#c9c3ee", "#c6b8e8", "#e6bcc9"] },
  sunny: { name: "선셋 옐로우", minLevel: 4, stops: ["#FFE9A8", "#FFC65C", "#E3A400"] },
  sky: { name: "스카이 블루", minLevel: 6, stops: ["#C9E0ED", "#8FC7E8", "#4FA3D1"] },
  coral: { name: "코랄 핑크", minLevel: 8, stops: ["#F8D0C9", "#F0A99B", "#E37A66"] },
};

export const ACCESSORIES: Record<string, { name: string; minLevel: number }> = {
  none: { name: "없음", minLevel: 1 },
  bow: { name: "리본", minLevel: 3 },
  glasses: { name: "안경", minLevel: 5 },
  star: { name: "별핀", minLevel: 7 },
};

export type NomiExpression =
  | "happy"
  | "calm"
  | "celebrate"
  | "worried"
  | "sleepy"
  | "thinking";

const EYES: Record<NomiExpression, React.ReactNode> = {
  happy: (
    <>
      <circle cx="78" cy="108" r="7" fill="#20303A" />
      <circle cx="122" cy="108" r="7" fill="#20303A" />
    </>
  ),
  calm: (
    <>
      <path d="M71 108 Q78 102 85 108" stroke="#20303A" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M115 108 Q122 102 129 108" stroke="#20303A" strokeWidth="4" fill="none" strokeLinecap="round" />
    </>
  ),
  celebrate: (
    <>
      <path d="M72 108 Q78 100 84 108" stroke="#20303A" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M116 108 Q122 100 128 108" stroke="#20303A" strokeWidth="4" fill="none" strokeLinecap="round" />
    </>
  ),
  worried: (
    <>
      <circle cx="78" cy="110" r="6" fill="#20303A" />
      <circle cx="122" cy="110" r="6" fill="#20303A" />
    </>
  ),
  sleepy: (
    <>
      <path d="M72 108 L84 108" stroke="#20303A" strokeWidth="4" strokeLinecap="round" />
      <path d="M116 108 L128 108" stroke="#20303A" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  thinking: (
    <>
      <circle cx="78" cy="106" r="6" fill="#20303A" />
      <circle cx="122" cy="106" r="6" fill="#20303A" />
    </>
  ),
};

const MOUTHS: Record<NomiExpression, string> = {
  happy: "M90 132 Q100 142 110 132",
  calm: "M91 133 Q100 138 109 133",
  celebrate: "M86 130 Q100 148 114 130",
  worried: "M92 136 Q100 130 108 136",
  sleepy: "M94 133 L106 133",
  thinking: "M92 134 Q100 132 108 134",
};

function Accessory({ kind }: { kind: string }) {
  if (kind === "bow")
    return (
      <g transform="translate(100,34)">
        <path d="M0 0 L-14 -8 L-14 8 Z" fill="#FF7A9C" />
        <path d="M0 0 L14 -8 L14 8 Z" fill="#FF7A9C" />
        <circle cx="0" cy="0" r="5" fill="#E85C82" />
      </g>
    );
  if (kind === "glasses")
    return (
      <g>
        <circle cx="78" cy="108" r="13" fill="none" stroke="#32353E" strokeWidth="3" />
        <circle cx="122" cy="108" r="13" fill="none" stroke="#32353E" strokeWidth="3" />
        <line x1="91" y1="106" x2="109" y2="106" stroke="#32353E" strokeWidth="3" />
      </g>
    );
  if (kind === "star")
    return (
      <g transform="translate(138,42) scale(0.9)">
        <path
          d="M0 -12 L3.5 -3.5 L12 -3 L5 2.5 L7.5 11 L0 6 L-7.5 11 L-5 2.5 L-12 -3 L-3.5 -3.5 Z"
          fill="#FFD873"
        />
      </g>
    );
  return null;
}

export default function NomiSVG({
  expression = "happy",
  skin = "teal",
  accessory = "none",
  className,
}: {
  expression?: NomiExpression;
  skin?: string;
  accessory?: string;
  className?: string;
}) {
  const uid = useId();
  const s = SKINS[skin] ?? SKINS.teal;
  return (
    <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" className={className}>
      <defs>
        <radialGradient id={uid} cx="35%" cy="28%" r="80%">
          <stop offset="0%" stopColor={s.stops[0]} />
          <stop offset="55%" stopColor={s.stops[1]} />
          <stop offset="100%" stopColor={s.stops[2]} />
        </radialGradient>
      </defs>
      <path
        d="M100 18 C 145 18 172 68 172 118 C 172 162 140 182 100 182 C 60 182 28 162 28 118 C 28 68 55 18 100 18 Z"
        fill={`url(#${uid})`}
      />
      <ellipse cx="72" cy="70" rx="16" ry="10" fill="#ffffff" opacity="0.35" />
      {EYES[expression]}
      <ellipse cx="65" cy="128" rx="10" ry="6" fill="#FF9EAE" opacity="0.7" />
      <ellipse cx="135" cy="128" rx="10" ry="6" fill="#FF9EAE" opacity="0.7" />
      <path d={MOUTHS[expression]} stroke="#20303A" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      <Accessory kind={accessory} />
    </svg>
  );
}
