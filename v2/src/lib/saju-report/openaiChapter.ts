import type { TokenUsage } from "./types";

const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";
const REQUEST_TIMEOUT_MS = 300_000;
const MAX_OUTPUT_TOKENS = 16_000;

type ResponsesPayload = {
  status?: string;
  incomplete_details?: { reason?: string } | null;
  error?: { message?: string } | null;
  output_text?: string;
  output?: { type: string; content?: { type: string; text?: string; refusal?: string }[] }[];
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    total_tokens?: number;
  };
};

/**
 * 종합사주 전용 모델.
 * 우선순위: CLI/옵션 override → SAJU_REPORT_OPENAI_MODEL → OPENAI_MODEL
 * (도화사주는 OPENAI_MODEL만 사용)
 */
export function resolveSajuReportModel(modelOverride?: string): string {
  const model =
    modelOverride?.trim() ||
    process.env.SAJU_REPORT_OPENAI_MODEL?.trim() ||
    process.env.OPENAI_MODEL?.trim() ||
    "";
  if (!model) {
    throw new Error(
      "SAJU_REPORT_OPENAI_MODEL 또는 OPENAI_MODEL이 설정되지 않았습니다.",
    );
  }
  return model;
}

function readConfig(modelOverride?: string) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY가 설정되지 않았습니다.");
  }
  return { apiKey, model: resolveSajuReportModel(modelOverride) };
}

function extractText(payload: ResponsesPayload): string {
  if (typeof payload.output_text === "string" && payload.output_text.trim()) {
    return payload.output_text;
  }
  const content = (payload.output ?? []).filter((item) => item.type === "message").flatMap((item) => item.content ?? []);
  if (content.some((item) => item.type === "refusal")) {
    throw new Error("모델이 응답을 거부했습니다.");
  }
  const text = content.find((item) => item.type === "output_text")?.text;
  if (!text?.trim()) throw new Error("응답 본문이 비어 있습니다.");
  return text;
}

/** 시스템+유저 프롬프트로 장 본문(마크다운+ledger JSON)을 생성한다. */
export async function fetchChapterFromOpenAI(args: {
  system: string;
  user: string;
  model?: string;
  /** 호출 제한. 함수 maxDuration 안에 저장까지 끝나도록 남은 예산으로 줄여 넘긴다. */
  timeoutMs?: number;
}): Promise<{ text: string; usage: TokenUsage }> {
  const { apiKey, model } = readConfig(args.model);
  let response: Response;
  try {
    response = await fetch(OPENAI_RESPONSES_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        instructions: args.system,
        input: args.user,
        max_output_tokens: MAX_OUTPUT_TOKENS,
        store: false,
      }),
      signal: AbortSignal.timeout(Math.min(REQUEST_TIMEOUT_MS, args.timeoutMs ?? REQUEST_TIMEOUT_MS)),
    });
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === "TimeoutError";
    throw new Error(timedOut ? "OpenAI 응답 시간 초과" : String(error));
  }

  const payload = (await response.json().catch(() => null)) as ResponsesPayload | null;
  if (!response.ok || !payload) {
    throw new Error(`OpenAI HTTP ${response.status} ${payload?.error?.message ?? ""}`.trim());
  }
  if (payload.status && payload.status !== "completed") {
    throw new Error(`OpenAI status=${payload.status} ${payload.incomplete_details?.reason ?? ""}`.trim());
  }

  const text = extractText(payload);
  return {
    text,
    usage: {
      inputTokens: payload.usage?.input_tokens ?? 0,
      outputTokens: payload.usage?.output_tokens ?? 0,
    },
  };
}
