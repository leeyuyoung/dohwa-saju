import { TOKEN_PATTERN, startReportGeneration, storedReport } from "@/lib/server/analysis";
import { productOf } from "@/lib/constants/newyear";
import { isSameOrigin, jsonError as fail } from "@/lib/server/http";
import { isInternalRequest } from "@/lib/server/internalAuth";
import { clientIp, consumeRateLimit } from "@/lib/server/rateLimit";
import { getAnalysisStore } from "@/lib/server/store";
import { isAiSajuChaptersReport } from "@/lib/server/ai/reportSchema.sajuChapters";

const NO_STORE = { "Cache-Control": "no-store" };
const RETRY_LIMIT = { limit: 10, windowMs: 60 * 60 * 1000 };

export const maxDuration = 300;

function chapterProgress(record: {
  report: unknown;
  concern: string | null;
  reportLeaseUntil: number | null;
  updatedAt: number;
}) {
  return {
    chaptersDone: isAiSajuChaptersReport(record.report) ? record.report.chapters.length : 0,
    chaptersTotal: record.concern?.trim() ? 15 : 14,
    idleMs: Math.max(0, Date.now() - record.updatedAt),
    running: record.reportLeaseUntil !== null && record.reportLeaseUntil > Date.now(),
  };
}

/** 리포트 생성 진행 상태만 알려준다. 리포트 내용은 이 응답에 담지 않는다. */
export async function GET(_request: Request, ctx: RouteContext<"/api/analysis/[token]">) {
  const { token } = await ctx.params;
  const store = getAnalysisStore();
  const record = TOKEN_PATTERN.test(token) ? await store.get(token) : null;
  if (!record) return Response.json({ status: "not_found" }, { status: 404, headers: NO_STORE });

  const selfReady = storedReport(record) !== null;
  const progress = chapterProgress(record);
  let peer: {
    token: string;
    reportReady: boolean;
    status: string;
    chaptersDone: number;
    chaptersTotal: number;
    idleMs: number;
    running: boolean;
  } | null = null;

  if (record.duoPack && record.duoPeerToken) {
    const peerRecord = await store.get(record.duoPeerToken);
    if (peerRecord) {
      const peerProgress = chapterProgress(peerRecord);
      peer = {
        token: peerRecord.token,
        reportReady: storedReport(peerRecord) !== null,
        status: peerRecord.status,
        ...peerProgress,
      };
    }
  }

  const duoPack = Boolean(record.duoPack && record.duoPeerToken);
  // 2인 팩은 양쪽이 다 준비돼야 화면에서 완료로 본다.
  const reportReady = duoPack ? selfReady && Boolean(peer?.reportReady) : selfReady;

  return Response.json(
    {
      status: record.status,
      paid: record.paidAt !== null,
      reportReady,
      product: productOf(record),
      ...progress,
      duoPack,
      peer,
    },
    { headers: NO_STORE },
  );
}

/**
 * 결제된 리포트의 생성을 이어간다. 결제되지 않았으면 아무것도 하지 않는다.
 * - 내부 요청(이전 장 인계·워치독): 잠금만 잡고 202로 즉시 응답, 생성은 이 호출의 예산 안에서 백그라운드로 돈다.
 *   보낸 쪽은 이 ACK를 받아야 인계가 성공한 것으로 본다.
 * - 브라우저 요청: 같은 출처만 허용, IP별 제한, 장 하나를 이 요청 안에서 끝낸다.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/analysis/[token]">) {
  const internal = isInternalRequest(request);
  if (!internal) {
    if (!isSameOrigin(request)) return fail(403, "허용되지 않은 요청입니다.");
    const retryAfter = consumeRateLimit(`report-retry:ip:${clientIp(request)}`, RETRY_LIMIT);
    if (retryAfter !== null) {
      return fail(429, "요청이 너무 많습니다. 잠시 후 다시 시도해주세요.", { "Retry-After": String(retryAfter) });
    }
  }

  const { token } = await ctx.params;
  const record = TOKEN_PATTERN.test(token) ? await getAnalysisStore().get(token) : null;
  if (!record || record.paidAt === null) return fail(404, "리포트를 찾지 못했습니다.");

  if (internal) {
    const claimed = await startReportGeneration(token, { wait: false, source: "handoff" });
    return Response.json({ ok: true, claimed }, { status: 202, headers: NO_STORE });
  }
  const claimed = await startReportGeneration(token, { wait: true, source: "client" });
  return Response.json({ ok: true, claimed }, { status: 202, headers: NO_STORE });
}
