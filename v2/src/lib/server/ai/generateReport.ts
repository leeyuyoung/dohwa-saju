import "server-only";

import type { SajuProfile } from "@/lib/saju";
import { REPORT_INSTRUCTIONS_V2, buildReportInputV2, type ReportContext } from "./prompt.v2";
import { repairIncompleteReportV2, validateReportForFinalOutputV2 } from "./repairReport.v2";
import { AI_REPORT_JSON_SCHEMA_V2, aiReportSchemaV2, type AiReportV2 } from "./reportSchema.v2";
import { scrubDeep } from "./scrubReportText";

const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";
const REQUEST_TIMEOUT_MS = 240_000;
const MAX_OUTPUT_TOKENS = 32_000;
/** 스키마 미달·일시 오류가 잦아 2회로는 부족하다. 결제 후 실패를 줄이기 위해 5회. */
const MAX_ATTEMPTS = 5;

export type AiReportErrorCode = "CONFIG" | "UPSTREAM" | "TIMEOUT" | "INVALID_OUTPUT" | "REFUSED";

export class AiReportError extends Error {
  readonly code: AiReportErrorCode;
  constructor(code: AiReportErrorCode, message: string) {
    super(`[ai-report] ${code}: ${message}`);
    this.name = "AiReportError";
    this.code = code;
  }
}

type ResponsesPayload = {
  status?: string;
  incomplete_details?: { reason?: string } | null;
  error?: { message?: string } | null;
  output?: { type: string; content?: { type: string; text?: string; refusal?: string }[] }[];
};

type StructuredReportRequest<T> = {
  instructions: string;
  input: string;
  schemaName: string;
  schema: object;
  parse: (json: unknown) => T;
  /** 지정 시 OPENAI_MODEL 대신 이 모델 사용 (종합사주 등) */
  model?: string;
};

function readConfig(modelOverride?: string) {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = modelOverride?.trim() || process.env.OPENAI_MODEL?.trim() || "";
  if (!apiKey || !model) throw new AiReportError("CONFIG", "OPENAI_API_KEY 또는 OPENAI_MODEL이 설정되지 않았습니다.");
  return { apiKey, model };
}

async function requestOnce<T>(request: StructuredReportRequest<T>): Promise<T> {
  const { apiKey, model } = readConfig(request.model);
  let response: Response;
  try {
    response = await fetch(OPENAI_RESPONSES_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        instructions: request.instructions,
        input: request.input,
        reasoning: { effort: "low" },
        max_output_tokens: MAX_OUTPUT_TOKENS,
        store: false,
        text: { format: { type: "json_schema", name: request.schemaName, strict: true, schema: request.schema } },
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === "TimeoutError";
    throw new AiReportError(timedOut ? "TIMEOUT" : "UPSTREAM", timedOut ? "응답 시간 초과" : String(error));
  }

  const payload = (await response.json().catch(() => null)) as ResponsesPayload | null;
  if (!response.ok || !payload) {
    throw new AiReportError("UPSTREAM", `HTTP ${response.status} ${payload?.error?.message ?? ""}`.trim());
  }
  if (payload.status !== "completed") {
    throw new AiReportError("INVALID_OUTPUT", `status=${payload.status} ${payload.incomplete_details?.reason ?? ""}`.trim());
  }

  const content = (payload.output ?? []).filter((item) => item.type === "message").flatMap((item) => item.content ?? []);
  if (content.some((item) => item.type === "refusal")) throw new AiReportError("REFUSED", "모델이 응답을 거부했습니다.");
  const text = content.find((item) => item.type === "output_text")?.text;
  if (!text) throw new AiReportError("INVALID_OUTPUT", "응답 본문이 비어 있습니다.");

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new AiReportError("INVALID_OUTPUT", "JSON 파싱 실패");
  }
  return request.parse(json);
}

/** 같은 OpenAI 설정으로 스키마만 바꿔 호출한다. 형식 오류나 일시 오류면 한 번 더 시도한다. */
export async function requestStructuredReport<T>(request: StructuredReportRequest<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      return await requestOnce(request);
    } catch (error) {
      lastError = error;
      const retryable = error instanceof AiReportError && (error.code === "INVALID_OUTPUT" || error.code === "UPSTREAM");
      if (!retryable) break;
    }
  }
  throw lastError;
}

/** 계산된 사주로 연애 리포트 v2 전체를 한 번에 생성한다. */
export async function generateReport(profile: SajuProfile, context: ReportContext): Promise<AiReportV2> {
  return requestStructuredReport({
    instructions: REPORT_INSTRUCTIONS_V2,
    input: buildReportInputV2(profile, context),
    schemaName: "saju_report_v2",
    schema: AI_REPORT_JSON_SCHEMA_V2,
    parse(json) {
      const scrubbed = scrubDeep(json);

      // Happy path: 엄격 스키마에 맞으면 보정 없이 최종 검증만 통과시킨다.
      const parsed = aiReportSchemaV2.safeParse(scrubbed);
      if (parsed.success) {
        const valid = validateReportForFinalOutputV2(parsed.data);
        if (valid.ok) return valid.data;
      }

      // Error path: 불완전·스키마 미달일 때만 서버 구조 보정 후 재검증.
      const repaired = repairIncompleteReportV2(scrubbed);
      const repairedValid = validateReportForFinalOutputV2(repaired, scrubbed);
      if (repairedValid.ok) return repairedValid.data;

      const reasons = [
        ...(parsed.success ? [] : parsed.error.issues.map((issue) => `${issue.path.join(".")} ${issue.message}`)),
        ...repairedValid.reasons,
      ];
      throw new AiReportError("INVALID_OUTPUT", reasons.join("; ") || "final validation failed");
    },
  });
}
