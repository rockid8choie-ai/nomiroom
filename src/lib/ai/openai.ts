/**
 * OpenAI 클라이언트 + 공용 LLM 호출 헬퍼
 *
 * 핵심 설계
 * ─────────
 * 1. callAgent() 하나로 모든 Agent가 "역할(system) + 입력 → 구조화 JSON"을 얻습니다.
 * 2. Zod 스키마를 OpenAI Structured Output(json_schema)으로 강제하여,
 *    반환값이 항상 타입에 맞도록 보장합니다. (파싱 실패/환각 방지)
 * 3. OPENAI_API_KEY 가 없으면 mock 모드로 동작 → 키 없이도 데모 실행 가능.
 *    (백엔드에서 키만 넣으면 즉시 실제 AI로 전환)
 */
import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import type { ZodType } from "zod";

const apiKey = process.env.OPENAI_API_KEY;
export const IS_MOCK = !apiKey;

const client = apiKey ? new OpenAI({ apiKey }) : null;

// 비용/속도 균형용 기본 모델. 필요 시 env로 오버라이드.
const MODEL = process.env.OPENAI_MODEL ?? "gpt-4o-mini";

export interface CallAgentArgs<T> {
  /** Agent의 역할을 정의하는 system prompt */
  system: string;
  /** 이번 호출의 사용자/컨텍스트 입력 */
  user: string;
  /** 반환 구조를 강제할 Zod 스키마 */
  schema: ZodType<T>;
  /** json_schema 이름 (OpenAI 요구사항) */
  schemaName: string;
  /** mock 모드에서 반환할 값 */
  mock: T;
}

/**
 * 모든 Agent 공용 호출 함수.
 * 실제 모드: OpenAI structured output → 검증된 객체 반환
 * mock 모드: mock 값 반환 (약간의 지연으로 실제 호출 흉내)
 */
export async function callAgent<T>({
  system,
  user,
  schema,
  schemaName,
  mock,
}: CallAgentArgs<T>): Promise<T> {
  if (IS_MOCK || !client) {
    await new Promise((r) => setTimeout(r, 400));
    return mock;
  }

  const completion = await client.chat.completions.parse({
    model: MODEL,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    response_format: zodResponseFormat(schema, schemaName),
    temperature: 0.7,
  });

  const parsed = completion.choices[0]?.message.parsed;
  if (!parsed) throw new Error(`${schemaName}: LLM이 유효한 구조를 반환하지 않았습니다.`);
  return parsed;
}
