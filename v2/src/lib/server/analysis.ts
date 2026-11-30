import "server-only";

import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { buildSajuProfile, calculateSaju } from "@/lib/saju";
import { relationshipLabel, type AnalysisInput } from "@/lib/validation/analysisInput";
import { PRODUCT_DOHWA, PRODUCT_NEWYEAR, productOf, type ProductId } from "@/lib/constants/newyear";
import { CURRENT_REPORT_VERSION, resolveReportVersion } from "@/lib/constants/reportVersion";
import { AiReportError, generateReport } from "./ai/generateReport";
import { generateNextSajuChaptersBatch } from "./ai/generateSajuChaptersReport";
import { aiReportSchemaV1, type AiReportV1 } from "./ai/reportSchema.v1";
import { aiReportSchemaV2, type AiReportV2 } from "./ai/reportSchema.v2";
import {
  isAiSajuChaptersReport,
  isCompleteSajuChaptersReport,
  SAJU_CHAPTERS_REPORT_VERSION,
  type AiSajuChaptersReport,
} from "./ai/reportSchema.sajuChapters";
import { sendReportEmail } from "./email/sendReportEmail";
import { sendReportFailureAlert } from "./email/sendReportFailureAlert";
import { INCOMPLETE_STALE_MS } from "./analysisClaim";
import { getAnalysisStore, type AnalysisRecord, type StoredAiReport } from "./store";

/** 이 시간보다 오래 generating이면 생성이 중단된 것으로 보고 다시 시작할 수 있다. */
const STALE_GENERATION_MS = 10 * 60 * 1000;
/** 미결제 분석은 이 기간이 지나면 삭제한다. 개인정보 보관 최소화. */
const UNPAID_ANALYSIS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * 같은 요청의 남은 maxDuration을 쓰지 않도록, 새 HTTP 호출로 다음 배치를 연다.
 * (after(continue)는 Vercel에서 300초 예산을 공유해 타임아웃이 난다.)
 */
function queueNextSajuBatch(token: string): void {
  after(async () => {
    try {
      const store = getAnalysisStore();
      await store.update(token, {
        updatedAt: Date.now() - INCOMPLETE_STALE_MS - 1_000,
      });
      const base = process.env.APP_URL?.replace(/\/+$/, "");
      if (!base) {
        console.error("[analysis] APP_URL missing; cannot queue next saju batch via HTTP");
        return;
      }
      const response = await fetch(`${base}/api/analysis/${token}`, {
        method: "POST",
        headers: {
          Origin: base,
          "Content-Type": "application/json",
        },
        cache: "no-store",
      });
      if (!response.ok) {
        console.error(`[analysis] ${token.slice(0, 6)}… queue next batch HTTP ${response.status}`);
      }
    } catch (error) {
      console.error(`[analysis] ${token.slice(0, 6)}… queue next batch failed: ${String(error).slice(0, 200)}`);
    }
  });
}

export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/;
const newToken = () => randomBytes(16).toString("base64url");

/** 저장된 리포트가 해당 버전 스키마에 맞을 때만 돌려준다. */
export function storedReport(record: AnalysisRecord): StoredAiReport | null {
  if (!record.report) return null;
  if (productOf(record) === PRODUCT_NEWYEAR) {
    if (!isAiSajuChaptersReport(record.report)) return null;
    if (!isCompleteSajuChaptersReport(record.report, Boolean(record.concern?.trim()))) return null;
    return record.report;
  }
  const version = resolveReportVersion(record.reportVersion);
  if (version === 1) {
    const parsed = aiReportSchemaV1.safeParse(record.report);
    return parsed.success ? parsed.data : null;
  }
  if (version === 2) {
    const parsed = aiReportSchemaV2.safeParse(record.report);
    return parsed.success ? parsed.data : null;
  }
  return null;
}

export type { AiReportV1, AiReportV2, AiSajuChaptersReport };

/** 만세력 계산만으로 무료 결과를 만든다. AI는 결제 후에만 호출한다. 계산 오류는 그대로 던진다(SajuCalculationError). */
export async function createAnalysis(input: AnalysisInput, product: ProductId = PRODUCT_DOHWA): Promise<AnalysisRecord> {
  const profile = buildSajuProfile(calculateSaju({ birth: input.birth, gender: input.gender }));
  const now = Date.now();
  const record: AnalysisRecord = {
    token: newToken(),
    product,
    status: "ready",
    createdAt: now,
    updatedAt: now,
    name: input.name,
    email: null,
    emailSentAt: null,
    emailError: null,
    reportError: null,
    reportRetryCount: 0,
    reportAlertSentAt: null,
    phone: null,
    marketingOptIn: null,
    relationshipStatus: input.relationshipStatus,
    concern: (() => {
      const job = typeof input.job === "string" ? input.job.trim() : "";
      const concern = typeof input.concern === "string" ? input.concern.trim() : "";
      const isPremiumStatus =
        input.relationshipStatus === "unmarried" ||
        input.relationshipStatus === "married" ||
        input.relationshipStatus === "coupled" ||
        input.relationshipStatus === "solo";
      const relationship = isPremiumStatus ? `연애/결혼: ${relationshipLabel(input.relationshipStatus)}` : null;
      if (!relationship && !job && !concern) return null;
      return [relationship, job ? `직업/직무: ${job}` : null, concern || null].filter(Boolean).join("\n\n");
    })(),
    attribution: input.attribution
      ? {
          utmSource: input.attribution.utmSource ?? null,
          utmMedium: input.attribution.utmMedium ?? null,
          utmCampaign: input.attribution.utmCampaign ?? null,
          utmContent: input.attribution.utmContent ?? null,
          utmTerm: input.attribution.utmTerm ?? null,
          landing: input.attribution.landing ?? null,
          capturedAt: input.attribution.capturedAt ?? null,
        }
      : null,
    profile,
    report: null,
    reportVersion: null,
    paidAt: null,
  };
  const store = getAnalysisStore();
  await store.create(record);
  // 미결제·오래된 건은 조용히 정리한다. 실패해도 새 제출은 막지 않는다.
  void store.deleteUnpaidAnalysesBefore(now - UNPAID_ANALYSIS_TTL_MS).catch((error) => {
    console.error("[analysis] unpaid cleanup failed", error);
  });
  return record;
}

/** 결제가 확인된 분석을 열고 리포트 생성을 시작한다. 결제 승인 검증을 마친 서버 코드에서만 호출한다. */
export async function markAnalysisPaid(token: string): Promise<boolean> {
  const store = getAnalysisStore();
  const record = await store.get(token);
  if (!record) return false;
  if (record.paidAt === null) {
    await store.update(token, { paidAt: Date.now() });
    if (storedReport(record)) after(() => sendReportEmail(record));
  }
  await startReportGeneration(token);
  return true;
}

/** 환불된 리포트를 다시 잠근다. */
export async function revokeAnalysisPaid(token: string): Promise<void> {
  await getAnalysisStore().update(token, { paidAt: null });
}

/**
 * 결제된 분석의 리포트 생성을 백그라운드로 시작한다. 이미 완성됐거나 다른 요청이 생성 중이면 아무것도 하지 않는다.
 * after()를 쓰므로 요청을 처리하는 중에만 호출한다.
 */
export async function startReportGeneration(token: string): Promise<void> {
  const store = getAnalysisStore();
  const record = await store.get(token);
  if (!record || record.paidAt === null || storedReport(record)) return;

  // 구형 종합사주 JSON은 새 1~15장 포맷으로 다시 뽑는다. 부분 생성본은 유지.
  if (productOf(record) === PRODUCT_NEWYEAR) {
    if (record.report && !isAiSajuChaptersReport(record.report)) {
      await store.update(token, { report: null, reportVersion: null });
    }
  } else if (record.report) {
    // 도화 등: 스키마 불일치로 storedReport가 null인 깨진 JSON이면 지우고 다시
    await store.update(token, { report: null, reportVersion: null });
  }

  const claimed = await store.claimReportGeneration(token, Date.now() - STALE_GENERATION_MS);
  if (claimed) after(() => runReportGeneration(token));
}

/** 리포트를 한 번(또는 한 배치) 생성해 저장하고 메일을 보낸다. 실패해도 예외를 밖으로 던지지 않고 상태만 바꾼다. */
async function runReportGeneration(token: string): Promise<void> {
  const store = getAnalysisStore();
  try {
    const record = await store.get(token);
    if (!record) return;

    if (productOf(record) === "newyear2027") {
      const previous = isAiSajuChaptersReport(record.report) ? record.report : null;
      const batch = await generateNextSajuChaptersBatch({
        profile: record.profile,
        concern: record.concern,
        previous,
        token,
      });
      await store.update(token, {
        status: batch.complete ? "ready" : "generating",
        report: batch.report,
        reportVersion: SAJU_CHAPTERS_REPORT_VERSION,
        reportError: null,
        reportAlertSentAt: null,
      });
      console.log(
        `[analysis] ${token.slice(0, 6)}… saju chapters +[${batch.generated.join(",")}] complete=${batch.complete}`,
      );
      if (batch.complete) {
        const latest = await store.get(token);
        if (latest?.paidAt) await sendReportEmail(latest);
      } else {
        queueNextSajuBatch(token);
      }
      return;
    }

    const report = await generateReport(record.profile, { relationshipStatus: record.relationshipStatus });
    await store.update(token, {
      status: "ready",
      report,
      reportVersion: CURRENT_REPORT_VERSION,
      reportError: null,
      reportAlertSentAt: null,
    });
    const latest = await store.get(token);
    if (latest?.paidAt) await sendReportEmail(latest);
  } catch (error) {
    // 사용자 입력이 섞이지 않도록 오류 코드와 메시지만 남긴다. 관리자·운영자 알림에서 본다.
    const detail =
      error instanceof AiReportError
        ? `${error.code}: ${error.message.replace(/^\[ai-report\]\s*[A-Z_]+:\s*/, "").slice(0, 400)}`
        : String(error).slice(0, 400);
    console.error(`[analysis] ${token.slice(0, 6)}… report generation failed: ${detail}`);
    try {
      await store.update(token, { status: "failed", reportError: detail });
      const failed = await store.get(token);
      if (failed?.paidAt) await sendReportFailureAlert(failed);
    } catch (storeError) {
      console.error(`[analysis] could not mark failed / alert: ${String(storeError)}`);
    }
  }
}

/** claim 없이 종합사주 다음 배치만 이어서 생성. */
async function continueSajuChaptersGeneration(token: string): Promise<void> {
  const store = getAnalysisStore();
  try {
    const record = await store.get(token);
    if (!record?.paidAt) return;
    if (storedReport(record)) return;
    if (productOf(record) !== "newyear2027") return;

    await store.update(token, { status: "generating", updatedAt: Date.now(), reportError: null });
    const previous = isAiSajuChaptersReport(record.report) ? record.report : null;
    const batch = await generateNextSajuChaptersBatch({
      profile: record.profile,
      concern: record.concern,
      previous,
      token,
    });
    await store.update(token, {
      status: batch.complete ? "ready" : "generating",
      report: batch.report,
      reportVersion: SAJU_CHAPTERS_REPORT_VERSION,
      reportError: null,
      reportAlertSentAt: null,
    });
    console.log(
      `[analysis] ${token.slice(0, 6)}… saju chapters continue +[${batch.generated.join(",")}] complete=${batch.complete}`,
    );
    if (batch.complete) {
      const latest = await store.get(token);
      if (latest?.paidAt) await sendReportEmail(latest);
    } else {
      queueNextSajuBatch(token);
    }
  } catch (error) {
    const detail = String(error).slice(0, 400);
    console.error(`[analysis] ${token.slice(0, 6)}… saju continue failed: ${detail}`);
    try {
      await store.update(token, { status: "failed", reportError: detail });
      const failed = await store.get(token);
      if (failed?.paidAt) await sendReportFailureAlert(failed);
    } catch (storeError) {
      console.error(`[analysis] could not mark failed / alert: ${String(storeError)}`);
    }
  }
}
