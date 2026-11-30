import "server-only";

import { PRODUCT_NEWYEAR, productOf } from "@/lib/constants/newyear";
import type { AnalysisRecord } from "@/lib/server/store";
import { getAnalysisStore } from "@/lib/server/store";
import { buildReportEmail } from "./reportEmail";

const RESEND_API = "https://api.resend.com/emails";
const REQUEST_TIMEOUT_MS = 10_000;
const NEWYEAR_FROM_NAME = "정통 종합사주";

/** 도화는 EMAIL_FROM 그대로. FateNavi는 같은 주소에 표시 이름만 바꾼다. */
function senderFor(product: ReturnType<typeof productOf>, configured: string): string {
  if (product !== PRODUCT_NEWYEAR) return configured;
  const bracket = configured.match(/<([^>]+)>/);
  const address = (bracket?.[1] ?? configured).trim();
  return `${NEWYEAR_FROM_NAME} <${address}>`;
}

async function markEmailResult(token: string, ok: boolean, error: string | null) {
  try {
    await getAnalysisStore().update(
      token,
      ok ? { emailSentAt: Date.now(), emailError: null } : { emailError: error },
    );
  } catch (storeError) {
    console.error("[email] could not save send status", String(storeError));
  }
}

/**
 * 결제가 끝난 리포트의 링크를 입력한 이메일로 보낸다.
 * 같은 리포트로 여러 번 불려도 Resend 멱등 키(24시간 유효)로 한 통만 나간다.
 * 메일 실패가 결제를 되돌리면 안 되므로 예외를 던지지 않고 결과만 돌려준다.
 * 발송 성공/실패는 analyses.email_sent_at / email_error에 남겨 관리자 화면에서 본다.
 */
export async function sendReportEmail(
  record: Pick<AnalysisRecord, "token" | "name" | "email" | "product">,
): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  const appUrl = process.env.APP_URL;
  if (!apiKey || !from || !appUrl) {
    console.error("[email] RESEND_API_KEY, EMAIL_FROM, APP_URL must be set; report email skipped");
    await markEmailResult(record.token, false, "메일 설정(RESEND/EMAIL_FROM/APP_URL) 누락");
    return false;
  }
  if (!record.email) {
    console.error(`[email] ${record.token.slice(0, 6)}… has no email; report email skipped`);
    await markEmailResult(record.token, false, "이메일 없음");
    return false;
  }

  const product = productOf(record);
  const reportPath = product === PRODUCT_NEWYEAR ? `/FateNavi/report/${record.token}` : `/report/${record.token}`;
  const reportUrl = new URL(reportPath, appUrl).toString();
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
      await markEmailResult(record.token, false, `Resend ${response.status}: ${short}`);
      return false;
    }
    await markEmailResult(record.token, true, null);
    return true;
  } catch (error) {
    console.error("[email] resend request failed", String(error));
    await markEmailResult(record.token, false, String(error).slice(0, 160));
    return false;
  }
}
