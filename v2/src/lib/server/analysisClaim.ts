import { PRODUCT_NEWYEAR, productOf } from "@/lib/constants/newyear";
import {
  isAiSajuChaptersReport,
  isCompleteSajuChaptersReport,
} from "@/lib/server/ai/reportSchema.sajuChapters";
import type { AnalysisRecord } from "@/lib/server/store/types";

/** 부분 생성된 종합사주 장은 금방 이어서 claim 할 수 있게 한다. (배치 저장 후 self-POST용) */
export const INCOMPLETE_STALE_MS = 5_000;

export function isIncompleteSajuChaptersRecord(record: AnalysisRecord): boolean {
  if (!isAiSajuChaptersReport(record.report)) return false;
  return !isCompleteSajuChaptersReport(record.report, Boolean(record.concern?.trim()));
}

export function effectiveClaimStaleBefore(record: AnalysisRecord, staleBefore: number): number {
  if (isIncompleteSajuChaptersRecord(record)) return Date.now() - INCOMPLETE_STALE_MS;
  return staleBefore;
}

/** 완성본이면 claim 불가. 부분 생성·미생성만 가능. */
export function canClaimReportGeneration(record: AnalysisRecord, staleBefore: number): boolean {
  if (record.paidAt === null) return false;

  if (productOf(record) === PRODUCT_NEWYEAR) {
    if (isAiSajuChaptersReport(record.report)) {
      if (isCompleteSajuChaptersReport(record.report, Boolean(record.concern?.trim()))) return false;
    }
    // 구형 JSON·부분 생성·미생성 → claim 가능
  } else if (record.report !== null) {
    return false;
  }

  const effectiveStale = effectiveClaimStaleBefore(record, staleBefore);
  if (record.status === "generating" && record.updatedAt >= effectiveStale) return false;
  return true;
}
