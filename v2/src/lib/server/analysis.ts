import "server-only";

import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { buildSajuProfile, calculateSaju } from "@/lib/saju";
import { relationshipLabel, type AnalysisInput } from "@/lib/validation/analysisInput";
import {
  NEWYEAR_REPORT_PRICE_DUO,
  PRODUCT_DOHWA,
  PRODUCT_NEWYEAR,
  productOf,
  type ProductId,
} from "@/lib/constants/newyear";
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
import { REPORT_LEASE_MS } from "./analysisClaim";
import { INTERNAL_HEADER, internalToken } from "./internalAuth";
import {
  getAnalysisStore,
  type AnalysisRecord,
  type DuoPartnerInput,
  type StoredAiReport,
} from "./store";

/** 미결제 분석은 이 기간이 지나면 삭제한다. 개인정보 보관 최소화. */
const UNPAID_ANALYSIS_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/**
 * 한 번의 호출(장 하나)이 OpenAI 작업에 쓸 수 있는 시간. maxDuration 300초에서
 * 저장·다음 호출 인계에 필요한 여유(약 45초)를 뺀 값.
 */
const REPORT_RUN_BUDGET_MS = 255_000;
/** 장 생성이 연속으로 실패해도 이 횟수까지는 조용히 다시 시도하고, 넘으면 실패 처리·운영자 알림. */
const AUTO_RETRY_LIMIT = 3;
const HANDOFF_ATTEMPTS = 3;
const HANDOFF_ACK_TIMEOUT_MS = 12_000;

const shortToken = (token: string) => `${token.slice(0, 6)}…`;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 다음 장을 새 호출(자체 300초 예산)로 넘긴다.
 * 받는 쪽이 잠금을 잡고 202로 바로 응답하므로, 그 ACK를 기다려 "정말 도착했는지" 확인한다.
 * 끝내 실패해도 잠금은 이미 풀려 있어 워치독(pg_cron)이 이어받는다.
 */
export async function handOffNextChapter(token: string): Promise<boolean> {
  const base = process.env.APP_URL?.replace(/\/+$/, "");
  const secret = internalToken();
  if (!base || !secret) {
    console.error(`[analysis] ${shortToken(token)} handoff skipped: APP_URL or internal secret missing`);
    return false;
  }
  for (let attempt = 1; attempt <= HANDOFF_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(`${base}/api/analysis/${token}`, {
        method: "POST",
        headers: { [INTERNAL_HEADER]: secret, "Content-Type": "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(HANDOFF_ACK_TIMEOUT_MS),
      });
      if (response.ok) {
        console.log(`[analysis] ${shortToken(token)} handoff ack status=${response.status} attempt=${attempt}`);
        return true;
      }
      console.error(`[analysis] ${shortToken(token)} handoff http ${response.status} attempt=${attempt}`);
    } catch (error) {
      console.error(`[analysis] ${shortToken(token)} handoff error attempt=${attempt}: ${String(error).slice(0, 160)}`);
    }
    if (attempt < HANDOFF_ATTEMPTS) await sleep(attempt * 1_500);
  }
  console.error(`[analysis] ${shortToken(token)} handoff failed; watchdog will resume`);
  return false;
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
    reportLeaseUntil: null,
    reportLeaseToken: null,
    duoPack: false,
    duoPeerToken: null,
    duoRole: null,
    duoPartner: null,
    phone: null,
    marketingOptIn: null,
    relationshipStatus: input.relationshipStatus,
    concern: (() => {
      const job = typeof input.job === "string" ? input.job.trim() : "";
      const concern = typeof input.concern === "string" ? input.concern.trim() : "";
      const isPremiumStatus =
        input.relationshipStatus === "married" ||
        input.relationshipStatus === "coupled" ||
        input.relationshipStatus === "solo" ||
        input.relationshipStatus === "unmarried";
      const relationship = isPremiumStatus
        ? `연애/결혼: ${relationshipLabel(
            input.relationshipStatus === "unmarried" ? "solo" : input.relationshipStatus,
          )}`
        : null;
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

/**
 * 2인 팩 상대 입력으로 peer analysis를 만든다.
 * 이미 peer가 있으면 그 token을 돌려준다. 상대 입력이 없으면 null.
 * @param partnerOverride 주문에 고정된 상대 입력(체크아웃 레이스로 analysis가 비워진 경우).
 */
async function ensureDuoPartnerAnalysis(
  primary: AnalysisRecord,
  partnerOverride?: DuoPartnerInput | null,
): Promise<string | null> {
  const store = getAnalysisStore();
  if (primary.duoPeerToken) {
    const existing = await store.get(primary.duoPeerToken);
    if (existing) return primary.duoPeerToken;
  }
  const partner = partnerOverride ?? primary.duoPartner;
  if (!partner) return null;

  const concern = typeof partner.concern === "string" ? partner.concern.trim() : "";
  const peer = await createAnalysis(
    {
      name: partner.name,
      gender: partner.gender,
      birth: {
        calendarType: partner.calendarType,
        isLeapMonth: partner.isLeapMonth,
        year: partner.year,
        month: partner.month,
        day: partner.day,
        hour: partner.birthTimeUnknown ? null : partner.hour,
        minute: partner.birthTimeUnknown ? null : partner.minute,
      },
      relationshipStatus: "solo",
      concern: concern || null,
      job: null,
      attribution: null,
    },
    PRODUCT_NEWYEAR,
  );

  const paidAt = primary.paidAt ?? Date.now();
  await store.update(peer.token, {
    email: primary.email,
    phone: primary.phone,
    marketingOptIn: primary.marketingOptIn,
    paidAt,
    duoPack: true,
    duoRole: "partner",
    duoPeerToken: primary.token,
    duoPartner: null,
  });
  await store.update(primary.token, {
    duoPack: true,
    duoRole: "primary",
    duoPeerToken: peer.token,
    duoPartner: null,
  });
  return peer.token;
}

/**
 * 결제가 확인된 분석을 열고 리포트 생성을 시작한다. 결제 승인 검증을 마친 서버 코드에서만 호출한다.
 * @param amount 확정된 주문 금액. 2인 peer는 이 값이 2인 가격일 때만 만든다(1인 결제창·2인 플래그 레이스 방지).
 * @param duoPartner 주문에 고정된 상대 입력. analysis가 비워져 있어도 2인 결제면 peer를 만든다.
 */
export async function markAnalysisPaid(
  token: string,
  options: { amount?: number; duoPartner?: DuoPartnerInput | null } = {},
): Promise<boolean> {
  const store = getAnalysisStore();
  const record = await store.get(token);
  if (!record) return false;
  if (record.paidAt === null) {
    await store.update(token, { paidAt: Date.now() });
  }

  // 2인 peer는 “이번 결제 금액 = 2인 가격”일 때만. 분석 행의 duo 플래그만 보면 안 된다.
  const paidDuo = options.amount === NEWYEAR_REPORT_PRICE_DUO;
  const orderPartner = options.duoPartner ?? null;
  let peerToken: string | null = null;
  if (paidDuo) {
    const latest = await store.get(token);
    if (latest) peerToken = await ensureDuoPartnerAnalysis(latest, orderPartner);
    if (!peerToken) {
      console.error(
        `[analysis] ${shortToken(token)} duo amount paid but peer could not be created (missing partner input)`,
      );
    }
  } else if (record.duoPartner || (record.duoPack && !record.duoPeerToken)) {
    // 1인(또는 금액 미확인) 결제인데 체크아웃만 2인으로 바뀐 상태 → 상대 입력·플래그 폐기.
    console.warn(
      `[analysis] ${shortToken(token)} solo/unknown pay clears pending duo flags amount=${options.amount ?? "n/a"}`,
    );
    await store.update(token, { duoPack: false, duoRole: null, duoPartner: null });
  }

  const refreshed = await store.get(token);
  if (refreshed && storedReport(refreshed)) {
    // 이미 완성본이 있으면(재결제 등) 메일 조건을 다시 본다.
    after(() => sendReportEmail(refreshed));
  }

  await startReportGeneration(token);
  if (peerToken) await startReportGeneration(peerToken);
  return true;
}

/** 환불된 리포트를 다시 잠근다. 2인 팩이면 상대도 함께 잠근다. */
export async function revokeAnalysisPaid(token: string): Promise<void> {
  const store = getAnalysisStore();
  const record = await store.get(token);
  await store.update(token, { paidAt: null });
  if (record?.duoPeerToken) {
    await store.update(record.duoPeerToken, { paidAt: null });
  }
}

/**
 * 결제된 분석의 리포트 생성을 시작한다. 이미 완성됐거나 다른 요청이 생성 중(잠금 유효)이면 아무것도 하지 않는다.
 * @param wait true면 이번 장을 요청 안에서 끝까지 돌린다(브라우저 POST). false면 after()로 백그라운드(결제 웹훅·내부 인계).
 * @returns 이 호출이 잠금을 잡아 생성을 맡았는지
 */
export async function startReportGeneration(
  token: string,
  options: { wait?: boolean; source?: string } = {},
): Promise<boolean> {
  const store = getAnalysisStore();
  const source = options.source ?? (options.wait ? "client" : "background");
  const record = await store.get(token);
  if (!record || record.paidAt === null || storedReport(record)) {
    console.log(`[analysis] ${shortToken(token)} claim skipped source=${source} (not paid/not found/already complete)`);
    return false;
  }

  // 구형 종합사주 JSON은 새 1~15장 포맷으로 다시 뽑는다. 부분 생성본은 유지.
  if (productOf(record) === PRODUCT_NEWYEAR) {
    if (record.report && !isAiSajuChaptersReport(record.report)) {
      await store.update(token, { report: null, reportVersion: null });
    }
  } else if (record.report) {
    // 도화 등: 스키마 불일치로 storedReport가 null인 깨진 JSON이면 지우고 다시
    await store.update(token, { report: null, reportVersion: null });
  }

  // 실패로 멈춘 건을 사용자가 다시 누른 경우: 자동 재시도 횟수를 새로 센다.
  if (record.status === "failed" && options.source !== "watchdog") {
    await store.update(token, { reportRetryCount: 0, reportAlertSentAt: null });
  }

  const leaseToken = await store.claimReportGeneration(token, REPORT_LEASE_MS);
  if (!leaseToken) {
    console.log(`[analysis] ${shortToken(token)} claim busy source=${source} status=${record.status}`);
    return false;
  }
  console.log(`[analysis] ${shortToken(token)} claim ok source=${source} wait=${Boolean(options.wait)}`);
  const startedAt = Date.now();
  if (options.wait) await runReportGeneration(token, leaseToken, startedAt);
  else after(() => runReportGeneration(token, leaseToken, startedAt));
  return true;
}

/**
 * 리포트를 한 번(장 하나) 생성해 저장하고, 남았으면 다음 호출로 넘기고, 끝났으면 메일을 보낸다.
 * 저장은 잠금 소유자일 때만 반영된다. 실패해도 예외를 밖으로 던지지 않는다.
 */
async function runReportGeneration(token: string, leaseToken: string, startedAt: number): Promise<void> {
  const store = getAnalysisStore();
  try {
    const record = await store.get(token);
    if (!record) return;

    if (productOf(record) === "newyear2027") {
      const previous = isAiSajuChaptersReport(record.report) ? record.report : null;
      const batch = await generateNextSajuChaptersBatch({
        profile: record.profile,
        concern: record.concern,
        relationshipStatus: record.relationshipStatus,
        previous,
        token,
        deadlineAt: startedAt + REPORT_RUN_BUDGET_MS,
      });
      const saved = await store.saveReportGeneration(token, leaseToken, {
        status: batch.complete ? "ready" : "generating",
        report: batch.report,
        reportVersion: SAJU_CHAPTERS_REPORT_VERSION,
        reportError: null,
        reportRetryCount: 0,
        reportAlertSentAt: null,
      });
      console.log(
        `[analysis] ${shortToken(token)} saju chapters +[${batch.generated.join(",")}] complete=${batch.complete} saved=${saved} ${Date.now() - startedAt}ms`,
      );
      if (!saved) return; // 잠금을 잃었다: 다른 실행이 이어받았으니 덮어쓰지 않고 끝낸다.
      if (batch.complete) {
        const latest = await store.get(token);
        if (latest?.paidAt) await sendReportEmail(latest);
      } else {
        await handOffNextChapter(token);
      }
      return;
    }

    const report = await generateReport(record.profile, { relationshipStatus: record.relationshipStatus });
    const saved = await store.saveReportGeneration(token, leaseToken, {
      status: "ready",
      report,
      reportVersion: CURRENT_REPORT_VERSION,
      reportError: null,
      reportAlertSentAt: null,
    });
    if (!saved) return;
    const latest = await store.get(token);
    if (latest?.paidAt) await sendReportEmail(latest);
  } catch (error) {
    // 사용자 입력이 섞이지 않도록 오류 코드와 메시지만 남긴다. 관리자·운영자 알림에서 본다.
    const detail =
      error instanceof AiReportError
        ? `${error.code}: ${error.message.replace(/^\[ai-report\]\s*[A-Z_]+:\s*/, "").slice(0, 400)}`
        : String(error).slice(0, 400);
    console.error(`[analysis] ${shortToken(token)} report generation failed: ${detail}`);
    try {
      const current = await store.get(token);
      const retries = (current?.reportRetryCount ?? 0) + 1;
      const isSaju = current ? productOf(current) === "newyear2027" : false;
      if (isSaju && retries < AUTO_RETRY_LIMIT) {
        // 일시 오류(타임아웃·OpenAI 5xx 등)일 수 있어 알림 없이 새 호출로 다시 시도한다.
        const saved = await store.saveReportGeneration(token, leaseToken, {
          status: "generating",
          reportError: detail,
          reportRetryCount: retries,
        });
        console.error(`[analysis] ${shortToken(token)} auto retry ${retries}/${AUTO_RETRY_LIMIT} saved=${saved}`);
        if (saved) await handOffNextChapter(token);
        return;
      }
      const saved = await store.saveReportGeneration(token, leaseToken, {
        status: "failed",
        reportError: detail,
        reportRetryCount: retries,
      });
      if (!saved) return;
      const failed = await store.get(token);
      if (failed?.paidAt) await sendReportFailureAlert(failed);
    } catch (storeError) {
      console.error(`[analysis] could not mark failed / alert: ${String(storeError)}`);
    }
  }
}
