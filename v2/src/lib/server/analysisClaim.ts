import { PRODUCT_NEWYEAR, productOf } from "@/lib/constants/newyear";
import {
  isAiSajuChaptersReport,
  isCompleteSajuChaptersReport,
} from "@/lib/server/ai/reportSchema.sajuChapters";
import type { AnalysisRecord } from "@/lib/server/store/types";

/**
 * 한 번의 생성(장 하나 + 메일)이 최대로 쓸 수 있는 잠금 시간.
 * 함수 제한(maxDuration 300초)보다 조금 길게 잡아, 타임아웃으로 죽은 실행의 잠금도 곧 풀린다.
 */
export const REPORT_LEASE_MS = 310_000;

/** 잠금 정보가 없는(예전 방식) generating 기록은 이 시간이 지나면 중단된 것으로 본다. */
export const LEGACY_GENERATING_STALE_MS = 2 * 60 * 1000;

/** 워치독이 "멈췄다"고 보는 무갱신 시간. 장 하나가 보통 30~180초라 그보다 길게. */
export const WATCHDOG_STALE_MS = 3 * 60 * 1000;

/** 결제 후 이 시간이 지나도 못 끝낸 건은 운영자에게 알린다. */
export const WATCHDOG_ALERT_AFTER_MS = 40 * 60 * 1000;

export function isIncompleteSajuChaptersRecord(record: AnalysisRecord): boolean {
  if (!isAiSajuChaptersReport(record.report)) return false;
  return !isCompleteSajuChaptersReport(record.report, Boolean(record.concern?.trim()));
}

/** 완성본이면 claim 불가. 부분 생성·미생성만 가능. 진행 중(잠금 유효)이어도 불가. */
export function canClaimReportGeneration(record: AnalysisRecord, now = Date.now()): boolean {
  if (record.paidAt === null) return false;

  if (productOf(record) === PRODUCT_NEWYEAR) {
    if (isAiSajuChaptersReport(record.report)) {
      if (isCompleteSajuChaptersReport(record.report, Boolean(record.concern?.trim()))) return false;
    }
    // 구형 JSON·부분 생성·미생성 → claim 가능
  } else if (record.report !== null) {
    return false;
  }

  if (record.status !== "generating") return true;
  if (record.reportLeaseUntil !== null) return record.reportLeaseUntil <= now;
  return record.updatedAt < now - LEGACY_GENERATING_STALE_MS;
}
