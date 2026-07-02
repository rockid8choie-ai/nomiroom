# NOMI MVP — 백엔드 코드 리뷰 리포트

> AI 인공 전두엽 기반 ADHD 실행 지원 서비스 · Multi-Agent 구조
> 작성: 2026-07-01 · 대상: 백엔드(이창호) 검토용
> 상태: **타입체크 통과 · 프로덕션 빌드 성공 · API 스모크테스트 통과 (mock 모드)**

---

## 0. 30초 요약

- **스택:** Next.js 16(App Router) + TypeScript + Tailwind + OpenAI SDK + Zod
- **핵심:** 4개 Agent(Planner/Priority/Coach/Reflection)를 Orchestrator가 실행 루프로 호출
- **Agent 통신 계약:** 모든 입출력이 **Zod 스키마 → OpenAI Structured Output**으로 강제됨 (파싱/환각 방지)
- **키 없이 실행 가능:** `OPENAI_API_KEY`가 없으면 자동 **mock 모드**. 키만 넣으면 실제 AI로 전환.
- **백엔드가 볼 곳:** `src/lib/ai/` 폴더 하나에 AI 로직 전부 모여 있음. API는 얇은 래퍼.

```bash
# 실행
cp .env.example .env.local   # OPENAI_API_KEY 입력(선택)
npm install
npm run dev                  # http://localhost:3000
```

---

## 1. 아키텍처

```
                     ┌───────────────────────────┐
   목표 입력  ─────▶ │   Orchestrator            │ ◀──  행동 데이터
   (자연어)          │   (실행 루프 + 노미 상태)  │      (예선: 메모리 / 본선: Supabase)
                     └──┬─────┬──────┬──────┬─────┘
                        │     │      │      │
                ┌───────┘     │      │      └────────┐
                ▼             ▼      ▼               ▼
           Planner       Priority   Coach        Reflection
           목표→Task분해   다음행동   이탈→복귀     로그→주간리포트

  각 Agent = callAgent({ system, user, schema, mock }) 한 함수로 통일
                          │
                          ▼
               OpenAI Structured Output (json_schema)  ← Zod 스키마로 강제
```

**설계 의도**
- Agent는 상태를 모르는 **순수 함수**. "루프 제어 + 노미 상태 관리"는 Orchestrator 한 곳에 격리 → 관심사 분리.
- Reflection의 **통계 집계는 코드로**(신뢰성), **해석/제안만 LLM**(자연스러움)으로 분담.

---

## 2. 파일 구조 (검토 우선순위 순)

| 순위 | 파일 | 역할 | 라인수 |
|---|---|---|---|
| ⭐1 | `src/lib/ai/types.ts` | **Agent 간 통신 계약** (Zod 스키마 = 이 서비스의 데이터 모델) | ~110 |
| ⭐2 | `src/lib/ai/openai.ts` | `callAgent()` 공용 호출 헬퍼 + mock 폴백 | ~75 |
| ⭐3 | `src/lib/ai/orchestrator.ts` | 실행 루프, 노미 상태 전이 규칙 | ~90 |
| 4 | `src/lib/ai/agents/planner.ts` | ① 목표 → Task 분해 | ~40 |
| 5 | `src/lib/ai/agents/priority.ts` | ② 다음 행동 1개 추천 | ~50 |
| 6 | `src/lib/ai/agents/coach.ts` | ③ 이탈 감지 → 복귀 메시지 | ~40 |
| 7 | `src/lib/ai/agents/reflection.ts` | ④ 로그 → 주간 리포트 | ~55 |
| 8 | `src/app/api/{plan,coach,reflect}/route.ts` | HTTP 진입점 (얇은 검증 래퍼) | 각 ~25 |
| 9 | `src/app/page.tsx`, `components/NomiCharacter.tsx` | 데모 UI (프론트 담당) | — |

---

## 3. Agent 간 통신 계약 (핵심)

모든 Agent 입출력은 `types.ts`의 Zod 스키마로 정의되고, 그대로 OpenAI에 강제됩니다.
→ 백엔드에서 **DB 스키마·API 응답 타입을 여기서 그대로 가져다 쓸 수 있음.**

| Agent | 입력 | 출력 스키마 |
|---|---|---|
| Planner | `goal: string` | `PlannerOutput { goalSummary, tasks: Task[] }` |
| Priority | `tasks, completedTaskIds` | `PriorityOutput { recommendedTaskId, reason, suggestedTimerMinutes, encouragement }` |
| Coach | `FocusEvent { type, awayMinutes, currentTaskTitle }` | `CoachOutput { tone, message, microStep }` |
| Reflection | `ActivityLog[]` | `ReflectionOutput { completedCount, totalFocusMinutes, bestTimeOfDay, mostPostponedTask, insight, suggestion }` |

`Task = { id, title, detail, estimatedMinutes, difficulty: easy|medium|hard }`

---

## 4. `callAgent()` — 모든 Agent의 단일 관문

```ts
export async function callAgent<T>({ system, user, schema, schemaName, mock }): Promise<T> {
  if (IS_MOCK || !client) {           // 키 없으면 mock 반환 (데모/CI 가능)
    await sleep(400);
    return mock;
  }
  const completion = await client.chat.completions.parse({
    model: MODEL,                     // env OPENAI_MODEL, 기본 gpt-4o-mini
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    response_format: zodResponseFormat(schema, schemaName),  // ← 구조 강제
    temperature: 0.7,
  });
  return completion.choices[0].message.parsed;  // 항상 T 타입 보장
}
```

**백엔드 검토 포인트**
- `zodResponseFormat`로 응답 구조를 강제 → JSON 파싱/재시도 로직 불필요.
- 모델은 `OPENAI_MODEL` env로 교체 가능 (비용/품질 튜닝 지점).
- `temperature 0.7` — Planner는 낮추고 Coach는 높이는 식으로 Agent별 조정 여지 있음(개선안 §7).

---

## 5. API 스펙

| Method | Endpoint | Body | 응답 |
|---|---|---|---|
| POST | `/api/plan` | `{ goal, completedTaskIds? }` | `{ plan, nextAction, mock }` |
| POST | `/api/coach` | `FocusEvent` | `{ tone, message, microStep, mock }` |
| POST | `/api/reflect` | `{ logs: ActivityLog[] }` | `ReflectionOutput & { mock }` |

- 모든 라우트가 입력을 **Zod로 검증**(`safeParse`) 후 400/500 분기.
- 응답의 `mock: true`는 "지금 키 없이 가짜 데이터"라는 표시 → 프론트에서 배너 노출.

**스모크 테스트 결과 (mock 모드)**
```
POST /api/plan   → 200, tasks 4개 정상 분해 ✓
POST /api/reflect→ 200, 집계 completedCount=1 정확 ✓
```

---

## 6. 노미 상태 전이 규칙 (orchestrator.ts)

```ts
gainExp(state)            // Task 완료 시 +34 exp, 100 넘으면 레벨업, mood=excited
decayByInactivity(state, days)  // 1일↑ neutral / 3일↑ sleepy / 5일↑ sad
```
→ 예선은 클라이언트 메모리 상태. **본선에서 Supabase `nomi_state` 테이블로 이전**하면 됨.

---

## 7. 백엔드가 이어서 할 일 (본선 확장 포인트)

1. **영속화** — 현재 상태는 메모리/데모 로그. Supabase 스키마 제안:
   ```sql
   goals(id, user_id, raw_text, summary, created_at)
   tasks(id, goal_id, title, detail, est_min, difficulty, completed_at)
   activity_logs(id, user_id, task_id, focus_min, postponed_count, date)
   nomi_state(user_id, level, exp, mood, days_inactive, updated_at)
   ```
   `types.ts`의 Zod 스키마와 1:1 대응되므로 마이그레이션 간단.
2. **인증** — Supabase Auth 붙이고 API 라우트에 user_id 스코프 추가.
3. **Reflection 스케줄링** — 주간 배치(Vercel Cron)로 `/api/reflect` 자동 실행 + 알림.
4. **Agent별 temperature/model 분리** — Planner(정확) 낮게, Coach(공감) 높게.
5. **비용 관리** — Planner 결과 캐싱, Priority는 규칙 기반 프리필터 후 LLM 호출.

---

## 8. 검증 상태

| 항목 | 결과 |
|---|---|
| `tsc --noEmit` | ✅ 에러 0 |
| `next build` | ✅ 성공 (3 API routes 컴파일) |
| `/api/plan` 런타임 | ✅ 200 |
| `/api/reflect` 런타임 | ✅ 200 |
| OpenAI 실키 연동 | ⏳ 키 주입 후 확인 필요 (mock→real 전환만 하면 됨) |

**남은 것:** `.env.local`에 실제 `OPENAI_API_KEY` 넣고 real 모드 응답 품질 확인.
