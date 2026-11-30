import { describe, expect, it } from "vitest";
import { LEGACY_GENERATING_STALE_MS, canClaimReportGeneration } from "./analysisClaim";
import type { AnalysisRecord } from "./store/types";

const NOW = 1_800_000_000_000;

function record(patch: Partial<AnalysisRecord>): AnalysisRecord {
  return {
    token: "t".repeat(22),
    product: "newyear2027",
    status: "generating",
    createdAt: NOW - 1_000_000,
    updatedAt: NOW - 1_000,
    paidAt: NOW - 900_000,
    report: null,
    concern: null,
    reportLeaseUntil: null,
    reportLeaseToken: null,
    ...patch,
  } as unknown as AnalysisRecord;
}

describe("canClaimReportGeneration", () => {
  it("미결제는 불가", () => {
    expect(canClaimReportGeneration(record({ paidAt: null }), NOW)).toBe(false);
  });

  it("잠금이 유효하면 불가, 만료·해제되면 가능", () => {
    expect(canClaimReportGeneration(record({ reportLeaseUntil: NOW + 5_000 }), NOW)).toBe(false);
    expect(canClaimReportGeneration(record({ reportLeaseUntil: NOW - 1 }), NOW)).toBe(true);
    expect(canClaimReportGeneration(record({ reportLeaseUntil: NOW }), NOW)).toBe(true);
  });

  it("잠금 정보가 없는 예전 generating은 일정 시간 뒤에만 가능", () => {
    expect(canClaimReportGeneration(record({ updatedAt: NOW - 1_000 }), NOW)).toBe(false);
    expect(
      canClaimReportGeneration(record({ updatedAt: NOW - LEGACY_GENERATING_STALE_MS - 1 }), NOW),
    ).toBe(true);
  });

  it("generating이 아니면(failed·ready) 가능", () => {
    expect(canClaimReportGeneration(record({ status: "failed" }), NOW)).toBe(true);
    expect(canClaimReportGeneration(record({ status: "ready" }), NOW)).toBe(true);
  });
});
