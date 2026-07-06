# NOMI — AI 인공 전두엽 기반 ADHD 실행 지원 서비스

> 2026 제8회 K-디지털 트레이닝 해커톤 출품작 · 팀 **NOMIROOM**
> 「AI와 함께, 인간의 역량을 확장하다」

ADHD 사용자는 해야 할 일을 몰라서가 아니라, **계획 수립·우선순위 결정·행동 시작/지속**(실행 기능, Executive Function)에서 어려움을 겪습니다. NOMI는 생성형 AI와 Multi-Agent 구조로 **목표 분해 → 행동 추천 → 집중 유지 → 행동 분석**을 반복하는 실행 루프(Execution Loop)를 만들어 실행 기능 자체를 보조합니다.

## ✨ 핵심 기능

| # | 기능 | 담당 Agent |
|---|---|---|
| ① | **Goal Decomposition** — 자연어 목표를 실행 가능한 Task로 분해 | Planner |
| ② | **Next Action** — 지금 가장 시작하기 쉬운 행동 1개 추천 | Priority |
| ③ | **Focus Monitoring** — 이탈 감지 후 비난 없는 복귀 유도 | Coach |
| ④ | **Reflection** — 완료율·집중시간 분석 주간 리포트 | Reflection |
| + | **AI Companion 「노미」** — 행동할수록 성장, 방치 시 상태 변화 | Orchestrator |

## 🧠 아키텍처

```
목표 입력 ─▶ Orchestrator (실행 루프 + 노미 상태)
              ├─ Planner     목표 → Task 분해
              ├─ Priority    다음 행동 1개 추천
              ├─ Coach       이탈 → 복귀 메시지
              └─ Reflection  로그 → 주간 리포트
                    │
                    ▼  OpenAI Structured Output (Zod 스키마로 강제)
```

각 Agent는 `callAgent({ system, user, schema, mock })` 하나로 통일되며, 모든 입출력은 **Zod 스키마 → OpenAI Structured Output**으로 강제되어 타입 안전합니다.

## 🛠 기술 스택

Next.js 16 (App Router) · TypeScript · React 19 · Tailwind CSS 4 · OpenAI SDK · Zod · (배포) Vercel · (본선) Supabase

## 🚀 실행 방법

```bash
npm install
cp .env.example .env.local     # (선택) OPENAI_API_KEY 입력
npm run dev                     # http://localhost:3000
```

> `OPENAI_API_KEY`가 없으면 **mock 모드**로 즉시 실행됩니다. 키를 넣으면 실제 AI로 전환됩니다.

### 환경변수
| 변수 | 필수 | 설명 |
|---|---|---|
| `OPENAI_API_KEY` | 선택 | 없으면 mock 모드 |
| `OPENAI_MODEL` | 선택 | 기본 `gpt-4o-mini` |

## 📁 코드 구조

```
src/
├─ app/
│  ├─ page.tsx                 # 메인 UI (실행 루프 전체)
│  ├─ components/NomiCharacter.tsx
│  └─ api/{plan,coach,reflect}/route.ts
└─ lib/ai/
   ├─ types.ts                 # Zod 스키마 = Agent 통신 계약
   ├─ openai.ts                # callAgent() 공용 관문 + mock
   ├─ orchestrator.ts          # 실행 루프 + 노미 상태
   └─ agents/{planner,priority,coach,reflection,scheduler,eisenhower}.ts
```

자세한 내용은 [`CODE_REVIEW.md`](./CODE_REVIEW.md) · [`STATUS_REPORT.md`](./STATUS_REPORT.md) 참고.

## 👥 팀 NOMIROOM

최려원(PM·FE) · 김태희(PD) · 이창호(FE·Backend)

---
🤖 초기 MVP는 [Claude Code](https://claude.com/claude-code)로 스캐폴딩되었습니다.
