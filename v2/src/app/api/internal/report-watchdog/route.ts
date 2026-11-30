import { handOffNextChapter } from "@/lib/server/analysis";
import {
  WATCHDOG_ALERT_AFTER_MS,
  WATCHDOG_STALE_MS,
} from "@/lib/server/analysisClaim";
import { isAiSajuChaptersReport } from "@/lib/server/ai/reportSchema.sajuChapters";
import { sendReportFailureAlert } from "@/lib/server/email/sendReportFailureAlert";
import { isInternalRequest } from "@/lib/server/internalAuth";
import { getAnalysisStore } from "@/lib/server/store";

const NO_STORE = { "Cache-Control": "no-store" };
const MAX_PER_RUN = 10;

export const maxDuration = 60;

/**
 * 결제됐는데 멈춘 리포트 생성을 이어받는다. pg_cron이 1분마다 호출한다.
 * 잠금이 풀렸고(=실행 중이 아님) 일정 시간 갱신이 없는 건만 대상이며, 이어받기는 새 호출로 인계한다.
 * 결제 후 오래 지나도 못 끝낸 건은 운영자에게 알린다.
 */
async function run(request: Request) {
  if (!isInternalRequest(request)) return Response.json({ error: "forbidden" }, { status: 403, headers: NO_STORE });

  const store = getAnalysisStore();
  const tokens = await store.listStalledReportTokens(WATCHDOG_STALE_MS, MAX_PER_RUN);
  const resumed: string[] = [];
  const alerted: string[] = [];
  const now = Date.now();

  for (const token of tokens) {
    const record = await store.get(token);
    if (!record || record.paidAt === null) continue;

    if (now - record.paidAt > WATCHDOG_ALERT_AFTER_MS && !record.reportAlertSentAt) {
      const done = isAiSajuChaptersReport(record.report) ? record.report.chapters.length : 0;
      const waitedMin = Math.round((now - record.paidAt) / 60_000);
      const sent = await sendReportFailureAlert({
        ...record,
        reportError: `워치독: 결제 후 ${waitedMin}분째 미완성 (${done}장 저장). 자동 이어받기 중. 마지막 오류: ${record.reportError ?? "없음"}`,
      });
      if (sent) alerted.push(token.slice(0, 6));
    }

    const ok = await handOffNextChapter(token);
    console.log(`[watchdog] ${token.slice(0, 6)}… resume handoff ok=${ok} status=${record.status}`);
    if (ok) resumed.push(token.slice(0, 6));
  }

  return Response.json({ ok: true, stalled: tokens.length, resumed, alerted }, { headers: NO_STORE });
}

export const GET = run;
export const POST = run;
