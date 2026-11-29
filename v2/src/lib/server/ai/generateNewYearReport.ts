import "server-only";

import type { SajuProfile } from "@/lib/saju";
import { AiReportError, requestStructuredReport } from "./generateReport";
import { NEWYEAR_INSTRUCTIONS, buildNewYearInput } from "./prompt.newyear";
import { AI_NEWYEAR_JSON_SCHEMA, aiNewYearSchema, type AiNewYearReport } from "./reportSchema.newyear";

/** 종합사주 전용 모델. SAJU_REPORT_OPENAI_MODEL → gpt-5.4 (도화 OPENAI_MODEL과 분리) */
function resolveNewYearModel(): string {
  return process.env.SAJU_REPORT_OPENAI_MODEL?.trim() || "gpt-5.4";
}

export async function generateNewYearReport(profile: SajuProfile): Promise<AiNewYearReport> {
  return requestStructuredReport({
    instructions: NEWYEAR_INSTRUCTIONS,
    input: buildNewYearInput(profile),
    schemaName: "newyear_2027_report",
    schema: AI_NEWYEAR_JSON_SCHEMA,
    model: resolveNewYearModel(),
    parse(json) {
      const parsed = aiNewYearSchema.safeParse(json);
      if (!parsed.success) {
        throw new AiReportError(
          "INVALID_OUTPUT",
          parsed.error.issues.map((issue) => `${issue.path.join(".")} ${issue.message}`).join("; "),
        );
      }
      return parsed.data;
    },
  });
}
