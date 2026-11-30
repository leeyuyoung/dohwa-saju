import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { MemoryAnalysisStore } from "./memoryStore";
import type { AnalysisRecord } from "./types";

function base(): AnalysisRecord {
  const now = Date.now();
  return {
    token: "a".repeat(22),
    product: "newyear2027",
    status: "generating",
    createdAt: now,
    updatedAt: now,
    paidAt: now,
    report: null,
    concern: null,
    reportLeaseUntil: null,
    reportLeaseToken: null,
    reportRetryCount: 0,
    reportAlertSentAt: null,
    reportError: null,
    // 잠금 없는 예전 generating을 바로 잡을 수 있게 오래된 것으로
    ...({ updatedAt: now - 10 * 60 * 1000 } as object),
  } as unknown as AnalysisRecord;
}

describe("MemoryAnalysisStore lease", () => {
  it("동시에 잡으려 하면 한 쪽만 성공하고, 소유자만 저장·해제할 수 있다", async () => {
    const store = new MemoryAnalysisStore();
    const record = base();
    await store.create(record);

    const first = await store.claimReportGeneration(record.token, 60_000);
    const second = await store.claimReportGeneration(record.token, 60_000);
    expect(first).toBeTruthy();
    expect(second).toBeNull();

    // 소유자가 아니면 저장 거부
    expect(await store.saveReportGeneration(record.token, "someone-else", { reportError: "x" })).toBe(false);
    expect((await store.get(record.token))?.reportError).toBeNull();

    // 소유자는 저장되고 잠금이 풀려 다음 호출이 바로 잡을 수 있다
    expect(await store.saveReportGeneration(record.token, first!, { status: "generating", reportRetryCount: 0 })).toBe(true);
    const third = await store.claimReportGeneration(record.token, 60_000);
    expect(third).toBeTruthy();
    expect(third).not.toBe(first);

    // 이전 소유자의 늦은 저장은 반영되지 않는다
    expect(await store.saveReportGeneration(record.token, first!, { reportError: "stale" })).toBe(false);
  });

  it("잠금이 풀린 채 오래 갱신 없는 건만 워치독 대상", async () => {
    const store = new MemoryAnalysisStore();
    const record = base();
    await store.create(record);
    const lease = await store.claimReportGeneration(record.token, 60_000);
    expect(await store.listStalledReportTokens(0, 10)).toEqual([]); // 실행 중
    await store.saveReportGeneration(record.token, lease!, { status: "generating" });
    expect(await store.listStalledReportTokens(-1_000, 10)).toEqual([record.token]);
    expect(await store.listStalledReportTokens(3 * 60_000, 10)).toEqual([]); // 방금 갱신됨
  });
});
