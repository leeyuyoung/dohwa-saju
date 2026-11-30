import "server-only";

import { PRODUCT_NEWYEAR, productOf } from "@/lib/constants/newyear";
import {
  isAiSajuChaptersReport,
  isCompleteSajuChaptersReport,
} from "@/lib/server/ai/reportSchema.sajuChapters";
import type { AnalysisRecord } from "@/lib/server/store";
import { getAnalysisStore } from "@/lib/server/store";
import { buildReportEmail } from "./reportEmail";

function reportReady(record: AnalysisRecord): boolean {
  if (productOf(record) === PRODUCT_NEWYEAR) {
    if (!isAiSajuChaptersReport(record.report)) return false;
    return isCompleteSajuChaptersReport(record.report, Boolean(record.concern?.trim()));
  }
  return record.report !== null && record.status === "ready";
}

const RESEND_API = "https://api.resend.com/emails";
const REQUEST_TIMEOUT_MS = 10_000;
const NEWYEAR_FROM_NAME = "정통 종합사주";

/** 도화는 EMAIL_FROM 그대로. FateNavi는 같은 주소에 표시 이름만 바꾼다. */
function senderFor(product: ReturnType<typeof productOf>, configured: string): string {
  const bracket = configured.match(/<([^>]+)>/);
  const address = (bracket?.[1] ?? configured).trim();
  if (product !== PRODUCT_NEWYEAR) return configured;
  return `${NEWYEAR_FROM_NAME} <${address}>`;
}

function reportUrlFor(record: Pick<AnalysisRecord, "token" | "product">, appUrl: string) {
  const path = productOf(record) === PRODUCT_NEWYEAR ? `/FateNavi/report/${record.token}` : `/report/${record.token}`;
  return new URL(path, appUrl).toString();
}

async function markEmailResult(tokens: string[], ok: boolean, error: string | null) {
  const store = getAnalysisStore();
  for (const token of tokens) {
    try {
      await store.update(token, ok ? { emailSentAt: Date.now(), emailError: null } : { emailError: error });
    } catch (storeError) {
      console.error("[email] could not save send status", String(storeError));
    }
  }
}

/**
 * 결제가 끝난 리포트의 링크를 입력한 이메일로 보낸다.
 * 2인 팩은 본인·상대가 둘 다 완성됐을 때만 결제자 메일 1통에 링크 2개를 보낸다.
 * 같은 리포트로 여러 번 불려도 Resend 멱등 키(24시간 유효)로 한 통만 나간다.
 */
export async function sendReportEmail(record: AnalysisRecord): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  const appUrl = process.env.APP_URL;
  const store = getAnalysisStore();

  if (!apiKey || !from || !appUrl) {
    console.error("[email] RESEND_API_KEY, EMAIL_FROM, APP_URL must be set; report email skipped");
    await markEmailResult([record.token], false, "메일 설정(RESEND/EMAIL_FROM/APP_URL) 누락");
    return false;
  }

  // 2인 팩: primary 기준으로만 보낸다. partner 완료 시에도 primary를 찾아 검사한다.
  let primary = record;
  let partner: AnalysisRecord | null = null;
  if (record.duoPack && record.duoPeerToken) {
    if (record.duoRole === "partner") {
      const found = await store.get(record.duoPeerToken);
      if (!found) {
        console.error(`[email] ${record.token.slice(0, 6)}… duo primary missing`);
        return false;
      }
      primary = found;
      partner = record;
    } else {
      partner = await store.get(record.duoPeerToken);
    }
  }

  if (primary.duoPack) {
    if (!partner || !reportReady(primary) || !reportReady(partner)) {
      console.log(
        `[email] ${primary.token.slice(0, 6)}… duo wait peerReady=${Boolean(partner && reportReady(partner))} primaryReady=${Boolean(reportReady(primary))}`,
      );
      return false;
    }
    if (primary.emailSentAt) return true;

    const email = primary.email;
    if (!email) {
      console.error(`[email] ${primary.token.slice(0, 6)}… has no email; duo report email skipped`);
      await markEmailResult([primary.token, partner.token], false, "이메일 없음");
      return false;
    }

    const primaryUrl = reportUrlFor(primary, appUrl);
    const partnerUrl = reportUrlFor(partner, appUrl);
    const { subject, html, text } = buildReportEmail({
      name: primary.name,
      reportUrl: primaryUrl,
      product: productOf(primary),
      duo: {
        primaryName: primary.name,
        primaryUrl,
        partnerName: partner.name,
        partnerUrl,
      },
    });

    try {
      const response = await fetch(RESEND_API, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `report-email/duo/${primary.token}`,
        },
        body: JSON.stringify({
          from: senderFor(productOf(primary), from),
          to: [email],
          subject,
          html,
          text,
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) {
        const body = await response.text().catch(() => "");
        console.error(`[email] resend HTTP ${response.status} ${body.slice(0, 200)}`);
        const short = body.replace(/\s+/g, " ").slice(0, 120) || `HTTP ${response.status}`;
        await markEmailResult([primary.token, partner.token], false, `Resend ${response.status}: ${short}`);
        return false;
      }
      await markEmailResult([primary.token, partner.token], true, null);
      return true;
    } catch (error) {
      console.error("[email] resend request failed", String(error));
      await markEmailResult([primary.token, partner.token], false, String(error).slice(0, 160));
      return false;
    }
  }

  if (!record.email) {
    console.error(`[email] ${record.token.slice(0, 6)}… has no email; report email skipped`);
    await markEmailResult([record.token], false, "이메일 없음");
    return false;
  }

  const product = productOf(record);
  const reportUrl = reportUrlFor(record, appUrl);
  const { subject, html, text } = buildReportEmail({ name: record.name, reportUrl, product });

  try {
    const response = await fetch(RESEND_API, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `report-email/${record.token}`,
      },
      body: JSON.stringify({ from: senderFor(product, from), to: [record.email], subject, html, text }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      const body = await response.text().catch(() => "");
      console.error(`[email] resend HTTP ${response.status} ${body.slice(0, 200)}`);
      const short = body.replace(/\s+/g, " ").slice(0, 120) || `HTTP ${response.status}`;
      await markEmailResult([record.token], false, `Resend ${response.status}: ${short}`);
      return false;
    }
    await markEmailResult([record.token], true, null);
    return true;
  } catch (error) {
    console.error("[email] resend request failed", String(error));
    await markEmailResult([record.token], false, String(error).slice(0, 160));
    return false;
  }
}
