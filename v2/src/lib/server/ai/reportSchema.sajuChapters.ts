import { z } from "zod";

/** 결제 후 저장하는 1~15장 마크다운 리포트 포맷. */
export const SAJU_CHAPTERS_FORMAT = "saju_chapters_v1" as const;
/** analyses.report_version 에 찍는 값. */
export const SAJU_CHAPTERS_REPORT_VERSION = 3;

const chapterSchema = z.object({
  chapter: z.number().int().min(1).max(15),
  title: z.string().min(1),
  body: z.string().min(1),
});

const ledgerSchema = z.object({
  chapter: z.number().int().min(1).max(15),
  key_claims: z.array(z.string()),
  used_metaphors: z.array(z.string()),
  used_examples: z.array(z.string()),
  used_evidence: z.array(z.string()),
  referenced_to_other_chapters: z.array(z.string()),
});

export const aiSajuChaptersSchema = z.object({
  format: z.literal(SAJU_CHAPTERS_FORMAT),
  chapters: z.array(chapterSchema).min(1),
  ledger: z.array(ledgerSchema).optional(),
});

export type AiSajuChaptersReport = z.infer<typeof aiSajuChaptersSchema>;

export function isAiSajuChaptersReport(value: unknown): value is AiSajuChaptersReport {
  return aiSajuChaptersSchema.safeParse(value).success;
}

/** 1~14장은 필수. 고민이 있으면 15장도 있어야 완성. */
export function isCompleteSajuChaptersReport(
  report: AiSajuChaptersReport | null | undefined,
  hasConcern: boolean,
): boolean {
  if (!report) return false;
  const have = new Set(report.chapters.map((c) => c.chapter));
  for (let n = 1; n <= 14; n += 1) {
    if (!have.has(n)) return false;
  }
  if (hasConcern && !have.has(15)) return false;
  return true;
}
