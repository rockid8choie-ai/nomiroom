# NOMI MVP — 구현 상태 검토 보고서 (팀원용)

> ADHD AI 실행 지원 서비스 · Multi-Agent MVP
> 작성일 2026-07-02 · 코드 위치 `C:\PROJECTS\nomiroom`
> 상태: **타입체크 통과 · 빌드 성공 · 5개 화면 상태 캡처 완료 (mock 모드)**

---

## ① 팀원용 30초 요약

- 지금 MVP는 **단일 페이지 웹앱**입니다. 화면(라우트)은 `/` 하나이며, 그 안에서 상태가 바뀌며 6개 UI가 순차 노출됩니다.
- **동작하는 것:** 목표 입력 → AI 작업 분해 → Next Action 추천 → Task 완료 시 노미 성장 → 탭 이탈 시 코치 메시지 → 주간 리포트. **핵심 실행 루프 전체가 클릭으로 시연 가능**합니다.
- **핵심 기술:** 4개 Agent(Planner/Priority/Coach/Reflection) + Orchestrator, 모든 입출력을 Zod→OpenAI Structured Output으로 강제.
- **아직 없는 것:** 로그인/온보딩/설정 화면, **DB(영속화)**, 실제 사용자 인증·데이터 수집. 지금은 `OPENAI_API_KEY` 없이 **mock 모드**로 돌고, 리포트 데이터는 하드코딩입니다.
- **가장 큰 리스크:** 상태가 메모리에만 있어 **새로고침하면 전부 초기화**됩니다. DB 연동이 본선 1순위.

---

## ② 화면 목록 · 목적 · 구현 여부

현재 모든 화면은 **단일 페이지(`/`)의 상태(state)** 로 구현되어 있습니다. 별도 라우트로 분리된 화면은 없습니다.

| 화면 | 목적 | 구현 여부 | 비고 |
|---|---|---|---|
| 메인 (목표 입력) | 자연어 목표 입력 진입점 | ✅ 구현 | `page.tsx` 상단 |
| AI 작업 분해 | 목표 → Task 목록 | ✅ 구현 | Planner Agent |
| Next Action 추천 | 지금 할 행동 1개 | ✅ 구현 | Priority Agent |
| 노미 캐릭터 성장 | 행동 결과 시각화(레벨/기분) | ✅ 구현 | 완료 시 exp+ |
| 코치(복귀 유도) | 이탈 감지 후 복귀 메시지 | ✅ 구현 | 탭 전환 트리거 |
| 주간 리포트(기록) | 완료율·집중시간 분석 | 🔶 부분 | **데이터 하드코딩** |
| 로그인 | 사용자 인증 | ❌ 미구현 | 라우트 없음 |
| 온보딩 | 첫 사용자 안내 | ❌ 미구현 | 라우트 없음 |
| 설정 | 환경설정 | ❌ 미구현 | 라우트 없음 |
| 대시보드(별도) | 종합 홈 | ❌ 미구현 | 메인이 겸함 |

---

## ③ 아키텍처

### Frontend
- **Next.js 16 App Router** + React 19, **단일 클라이언트 컴포넌트**(`page.tsx`).
- 상태 관리: React `useState`만 사용 → **메모리 저장(비영속)**. 라우팅/전역 스토어 없음.
- 컴포넌트: `NomiCharacter.tsx`(캐릭터 표정/경험치 바). 스타일 Tailwind CSS 4.
- Focus Monitoring: `document.visibilitychange` 이벤트 리스너로 탭 이탈 감지 → `/api/coach` 호출.

### Backend
- **Next.js Route Handlers** 3개(`/api/plan`, `/api/coach`, `/api/reflect`). 별도 서버 없음(서버리스 함수).
- Multi-Agent 로직은 `src/lib/ai/`에 집중. API 라우트는 **입력 검증(Zod) + Agent 호출**만 하는 얇은 래퍼.
- OpenAI 호출은 `callAgent()` 하나로 통일, `OPENAI_API_KEY` 없으면 **mock 값 반환**.

### DB
- **없음(미구현).** 예선 MVP는 메모리 + 하드코딩 `DEMO_LOGS`.
- 본선에서 Supabase(Postgres) 연동 예정. 제안 스키마는 §위험/확장 참고.

### 기술 스택
| 구분 | 기술 |
|---|---|
| 프레임워크 | Next.js 16 (App Router, Turbopack) |
| 언어 | TypeScript |
| UI | React 19, Tailwind CSS 4 |
| AI | OpenAI SDK (`gpt-4o-mini` 기본), Structured Output |
| 검증 | Zod |
| (개발용) | puppeteer-core — 스크린샷 캡처 전용, 런타임 미사용 |
| 배포(예정) | Vercel |
| DB(예정) | Supabase |

---

## ④ 코드 구조

```
nomiroom/
├─ src/
│  ├─ app/
│  │  ├─ page.tsx                 # 메인 UI (실행 루프 전체, 클라이언트 컴포넌트)
│  │  ├─ layout.tsx               # 루트 레이아웃
│  │  ├─ globals.css              # Tailwind + 다크모드
│  │  ├─ components/
│  │  │  └─ NomiCharacter.tsx     # 노미 캐릭터 (표정/레벨/exp 바)
│  │  └─ api/
│  │     ├─ plan/route.ts         # POST — Planner+Priority 실행 루프
│  │     ├─ coach/route.ts        # POST — Coach 복귀 메시지
│  │     └─ reflect/route.ts      # POST — Reflection 주간 리포트
│  └─ lib/ai/
│     ├─ types.ts                 # ★ Zod 스키마 = Agent 통신 계약 + 데이터 모델
│     ├─ openai.ts                # ★ callAgent() 공용 관문 + mock 폴백
│     ├─ orchestrator.ts          # ★ 실행 루프 + 노미 상태 전이 규칙
│     └─ agents/
│        ├─ planner.ts            # ① 목표 → Task 분해
│        ├─ priority.ts           # ② 다음 행동 1개 추천
│        ├─ coach.ts              # ③ 이탈 → 복귀 메시지
│        └─ reflection.ts         # ④ 로그 → 주간 리포트
├─ .env.example                   # 환경변수 템플릿
├─ CODE_REVIEW.md                 # 백엔드 상세 코드리뷰
└─ STATUS_REPORT.md               # (이 문서)
```

### 주요 컴포넌트
- **`page.tsx`** — 실행 루프 UI 전체. `submitGoal()`(분해), `completeTask()`(노미 성장), `handleBlur()`(코치), `loadReport()`(리포트). 상태 8종을 `useState`로 보관.
- **`NomiCharacter.tsx`** — `NomiState`(level/exp/mood)를 받아 표정 이모지·경험치 바 렌더.

### API 스펙
| Method | Endpoint | Body | 응답 |
|---|---|---|---|
| POST | `/api/plan` | `{ goal, completedTaskIds? }` | `{ plan, nextAction, mock }` |
| POST | `/api/coach` | `FocusEvent { type, awayMinutes, currentTaskTitle }` | `{ tone, message, microStep, mock }` |
| POST | `/api/reflect` | `{ logs: ActivityLog[] }` | `ReflectionOutput & { mock }` |

모든 라우트: 입력 `safeParse`(Zod) → 실패 시 400, 예외 시 500. 응답 `mock:true`는 프론트 배너용.

### DB Schema (현재 없음 / 본선 제안)
`types.ts`의 Zod 스키마와 1:1로 대응:
```sql
goals(id, user_id, raw_text, summary, created_at)
tasks(id, goal_id, title, detail, est_min, difficulty, completed_at)
activity_logs(id, user_id, task_id, focus_min, postponed_count, date)
nomi_state(user_id, level, exp, mood, days_inactive, updated_at)
```

---

## ⑤ 현재 동작 가능한 기능

### ✅ 실제 실행 가능 (mock 모드, 키 없이)
- Goal Decomposition / Next Action / Coach / Reflection **전 기능 클릭 시연 가능**
- 노미 캐릭터 성장(Task 완료 → exp+ → 레벨업/기분 변화)

### ✅ 실제 실행 가능 (real 모드, 키 필요)
- 위 전부 OpenAI 실호출로 전환됨 (`OPENAI_API_KEY` 주입 시). **단, 실키 응답 품질은 미검증**.

### 🔶 부분 구현
- **주간 리포트/기록** — UI·집계 로직은 동작하나 입력이 하드코딩 `DEMO_LOGS`(실제 사용자 데이터 아님).
- **Focus Monitoring** — 탭 이탈(`tab_blur`)만 감지. `idle`/`task_abandoned`는 스키마만 존재, 미연결. `awayMinutes=2` 고정.

### ⚙️ Mock 데이터 기능
- 모든 Agent의 mock 반환값, `DEMO_LOGS`, 노미 초기 상태.

### ❌ 미구현
- 로그인/인증, 온보딩, 설정 화면
- **DB 영속화**(전부 메모리), 실제 행동 로그 수집
- 집중 타이머 UI(값만 표시, 카운트다운 없음), 알림/푸시
- 웨어러블·HealthKit 연동(본선 계획)

---

## ⑥ 실행 방법

### 로컬 실행
```bash
cd C:\PROJECTS\nomiroom
npm install
cp .env.example .env.local     # (선택) OPENAI_API_KEY 입력
npm run dev                     # http://localhost:3000
```
> 키를 넣지 않으면 mock 모드로 즉시 실행됩니다.

### 환경변수
| 변수 | 필수 | 설명 |
|---|---|---|
| `OPENAI_API_KEY` | 선택 | 없으면 mock 모드. 넣으면 실제 AI |
| `OPENAI_MODEL` | 선택 | 기본 `gpt-4o-mini` |
| `NEXT_PUBLIC_SUPABASE_URL` 등 | 미사용 | 본선 확장용 (주석 처리) |

### 빌드
```bash
npm run build      # 프로덕션 빌드 (검증 완료)
npm run start      # 빌드 결과 실행
npx tsc --noEmit   # 타입 체크 (에러 0)
```

---

## ⑦ 위험 요소

### 발견된 버그 / 취약점
1. **상태 비영속** — 목표·진행·노미 레벨이 메모리에만 있어 **새로고침 시 전부 초기화**. (구조적 한계)
2. **프론트 에러 처리 없음** — `submitGoal/handleBlur/loadReport`의 `fetch`에 try/catch 없음 → 네트워크/500 오류 시 UI가 멈추거나 빈 화면.
3. **코치 중복 호출** — 탭을 여러 번 전환하면 매번 `/api/coach` 호출(디바운스 없음). 실키 시 비용·중복 알림.
4. **리포트 데이터 하드코딩** — `DEMO_LOGS` 고정이라 실제 완료 Task와 무관.

### 기술 부채
- **인증/멀티유저 부재** — user 구분 불가, 모든 데이터 전역.
- **죽은 코드** — `decayByInactivity()`(미사용 일수 기분 변화) 정의됐으나 UI 미연결.
- **타이머 미연결** — `suggestedTimerMinutes` 값만 표시, 실제 카운트다운 없음.
- **Focus 이벤트 단순화** — `awayMinutes` 하드코딩, idle 타이머 없음.

### 리팩토링 필요 영역
- `page.tsx`가 모든 상태·핸들러를 한 컴포넌트에 보유 → **상태를 커스텀 훅/스토어(zustand 등)로 분리** 권장.
- API 호출부를 `lib/api-client.ts`로 추출 + 공통 에러 처리·로딩 처리.
- DB 연동 시 `types.ts` Zod 스키마를 그대로 재사용해 마이그레이션.
- Agent별 `temperature`/모델 분리(Planner 정확·Coach 공감), Planner 결과 캐싱으로 비용 관리.

---

## 검증 상태 요약
| 항목 | 결과 |
|---|---|
| `tsc --noEmit` | ✅ 에러 0 |
| `next build` | ✅ 성공 (3 API routes) |
| 화면 캡처 | ✅ 5개 상태 (초기/분해/성장/리포트/코치) |
| OpenAI 실키 | ⏳ 미검증 (mock→real 전환만 하면 됨) |
| DB 연동 | ❌ 미착수 (본선) |
