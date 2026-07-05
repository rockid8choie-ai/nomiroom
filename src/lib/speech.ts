/**
 * 음성 입출력 (P0-2) — Web Speech API 래퍼
 *
 * TTS: 코치 메시지를 노미 목소리로 읽어준다. (API 키 불필요, 브라우저 내장)
 * STT: 마이크로 브레인덤프를 받아 텍스트로 변환한다. (ko-KR)
 * 본선에서 OpenAI Realtime API로 교체 시 이 파일의 speak/listen만 갈아끼운다.
 */

/** 코치 메시지를 한국어 음성으로 읽기 */
export function speak(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel(); // 겹침 방지
  const u = new SpeechSynthesisUtterance(text.replace(/[\p{Emoji_Presentation}‍]/gu, ""));
  u.lang = "ko-KR";
  u.rate = 1.05;
  u.pitch = 1.15; // 노미다운 밝은 톤
  const ko = window.speechSynthesis.getVoices().find((v) => v.lang.startsWith("ko"));
  if (ko) u.voice = ko;
  window.speechSynthesis.speak(u);
}

export interface RecognizerHandlers {
  onStart: () => void;
  onResult: (text: string) => void;
  onError: () => void;
  onEnd: () => void;
}

// SpeechRecognition은 표준 타입이 아직 없어 최소 형태만 선언
interface MinimalRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((ev: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

/** 한국어 음성 인식기 생성. 미지원 브라우저면 null */
export function createRecognizer(h: RecognizerHandlers): MinimalRecognition | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => MinimalRecognition;
    webkitSpeechRecognition?: new () => MinimalRecognition;
  };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Ctor) return null;
  const rec = new Ctor();
  rec.lang = "ko-KR";
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  rec.onstart = h.onStart;
  rec.onresult = (ev) => h.onResult(ev.results[0][0].transcript);
  rec.onerror = h.onError;
  rec.onend = h.onEnd;
  return rec;
}

/** 브라우저 알림 권한 요청 (P0-3 웹 넛지) */
export async function ensureNotifyPermission(): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;
  return (await Notification.requestPermission()) === "granted";
}

/** 탭이 백그라운드일 때 도착하는 복귀 넛지 */
export function notify(title: string, body: string) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  try {
    new Notification(title, { body, icon: "/favicon.ico" });
  } catch {
    /* 일부 브라우저는 페이지 컨텍스트 알림 미지원 */
  }
}
