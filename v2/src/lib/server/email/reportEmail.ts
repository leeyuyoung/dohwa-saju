import "server-only";

import { PRODUCT_NEWYEAR, type ProductId } from "@/lib/constants/newyear";
import { SERVICE } from "@/lib/constants/service";

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

/** 리포트가 완성되면 보내는 링크 메일. 리포트 본문은 담지 않고 링크만 보낸다. */
export function buildReportEmail({
  name,
  reportUrl,
  product = "dohwa",
  duo,
}: {
  name: string;
  reportUrl: string;
  product?: ProductId;
  /** 2인 팩: 본인·상대 링크를 한 메일에 담는다. */
  duo?: { primaryName: string; primaryUrl: string; partnerName: string; partnerUrl: string };
}) {
  if (product === PRODUCT_NEWYEAR && duo) return buildNewYearDuoEmail(duo);
  if (product === PRODUCT_NEWYEAR) return buildNewYearEmail({ name, reportUrl });
  const subject = `[${SERVICE.name}] ${name}, 도화살 리포트 완성됐어`;
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(reportUrl);

  const text = [
    `${name}, 기다렸지?`,
    "",
    "네 사주로만 쓴 도화살 리포트가 완성됐다.",
    "아래 링크에서 언제든 다시 열어 보거라.",
    "",
    reportUrl,
    "",
    "이 링크는 리포트를 여는 열쇠예요. 다른 사람과 공유하지 말아주세요.",
    "",
    "문의는 yylee00@naver.com 으로 메일 주세요.",
    "",
    `${SERVICE.tagline} | ${SERVICE.name}`,
  ].join("\n");

  const html = `<!doctype html>
<html lang="ko">
<body style="margin:0;padding:0;background:#07060e;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#07060e;padding:40px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#17132b;border:1px solid #4a1a3a;border-radius:16px;">
        <tr><td style="padding:40px 32px;font-family:'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#f5ede6;">
          <p style="margin:0 0 8px;font-size:12px;color:#e8899b;">도화살 리포트</p>
          <h1 style="margin:0 0 24px;font-size:22px;font-weight:400;line-height:1.5;color:#f5ede6;">
            <span style="color:#f4b8c2;">${safeName}</span>,<br>도화살 리포트 완성됐어
          </h1>
          <p style="margin:0 0 28px;font-size:14px;line-height:1.8;color:#bcb0c4;">
            네 사주로만 쓴 도화살 리포트가 완성됐다.<br>
            아래 버튼을 누르면 언제든 다시 볼 수 있지.
          </p>
          <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:999px;background:#9c3f62;">
            <a href="${safeUrl}" style="display:inline-block;padding:14px 32px;font-size:15px;color:#f5ede6;text-decoration:none;">내 꽃 펼쳐 보기</a>
          </td></tr></table>
          <p style="margin:28px 0 0;font-size:12px;line-height:1.7;color:#807590;">
            버튼이 열리지 않으면 아래 주소를 복사해 브라우저에 붙여넣어 주세요.<br>
            <a href="${safeUrl}" style="color:#e8899b;word-break:break-all;">${safeUrl}</a>
          </p>
          <p style="margin:20px 0 0;font-size:12px;line-height:1.7;color:#807590;">
            이 링크는 리포트를 여는 열쇠예요. 다른 사람과 공유하지 말아주세요.
          </p>
          <p style="margin:16px 0 0;font-size:12px;line-height:1.7;color:#807590;">
            문의 시 <a href="mailto:yylee00@naver.com" style="color:#e8899b;">yylee00@naver.com</a> 으로 메일 주세요.
          </p>
        </td></tr>
      </table>
      <p style="margin:20px 0 0;font-family:sans-serif;font-size:11px;color:#5f5a6e;">${SERVICE.tagline} | ${SERVICE.name}</p>
    </td></tr>
  </table>
</body>
</html>`;

  return { subject, html, text };
}

function buildNewYearEmail({ name, reportUrl }: { name: string; reportUrl: string }) {
  const subject = `${name}님의 인생 설계서가 준비되었습니다`;
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(reportUrl);
  const text = [
    `${name}님의 인생 설계서가 완성되었습니다.`,
    "",
    "아래 링크에서 다시 열어볼 수 있습니다.",
    "",
    reportUrl,
    "",
    "이 링크는 리포트를 여는 주소입니다. 다른 사람과 공유하지 말아 주세요.",
    "",
    "문의는 yylee00@naver.com 으로 메일 주세요.",
  ].join("\n");
  const html = `<!doctype html>
<html lang="ko">
<body style="margin:0;padding:0;background:#F3EEE3;color:#1A1714;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F3EEE3;">
    <tr><td align="center" style="padding:36px 16px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background:#FFFaf3;border:1px solid #E4DCCB;border-radius:16px;">
        <tr><td style="padding:36px 28px;font-family:'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#1A1714;">
          <p style="margin:0 0 10px;font-size:12px;letter-spacing:0.04em;color:#B8860B;">정통 종합사주</p>
          <p style="margin:0 0 16px;font-size:20px;line-height:1.55;font-weight:700;color:#1A1714;">${safeName}님의 인생 설계서가 완성되었습니다.</p>
          <p style="margin:0 0 24px;font-size:15px;line-height:1.75;color:#4A453C;">아래 버튼에서 설계서를 다시 열어볼 수 있습니다.</p>
          <a href="${safeUrl}" style="display:inline-block;padding:14px 22px;border-radius:10px;background:#C9A227;color:#1A1714;text-decoration:none;font-size:15px;font-weight:700;">설계서 열기</a>
          <p style="margin:28px 0 0;font-size:12px;line-height:1.75;color:#6F685C;">
            버튼이 열리지 않으면 아래 주소를 복사해 브라우저에 붙여넣어 주세요.<br>
            <a href="${safeUrl}" style="color:#8A6A12;word-break:break-all;">${safeUrl}</a>
          </p>
          <p style="margin:16px 0 0;font-size:12px;line-height:1.75;color:#6F685C;">이 링크는 리포트를 여는 주소입니다. 다른 사람과 공유하지 말아 주세요.</p>
          <p style="margin:12px 0 0;font-size:12px;line-height:1.75;color:#6F685C;">문의는 <a href="mailto:yylee00@naver.com" style="color:#8A6A12;">yylee00@naver.com</a> 으로 메일 주세요.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  return { subject, html, text };
}

function buildNewYearDuoEmail({
  primaryName,
  primaryUrl,
  partnerName,
  partnerUrl,
}: {
  primaryName: string;
  primaryUrl: string;
  partnerName: string;
  partnerUrl: string;
}) {
  const subject = `${primaryName}님·${partnerName}님의 인생 설계서가 준비되었습니다`;
  const safePrimary = escapeHtml(primaryName);
  const safePartner = escapeHtml(partnerName);
  const safePrimaryUrl = escapeHtml(primaryUrl);
  const safePartnerUrl = escapeHtml(partnerUrl);
  const text = [
    `${primaryName}님·${partnerName}님의 인생 설계서가 완성되었습니다.`,
    "",
    `[${primaryName}님] ${primaryUrl}`,
    `[${partnerName}님] ${partnerUrl}`,
    "",
    "이 링크는 리포트를 여는 주소입니다. 다른 사람과 공유하지 말아 주세요.",
    "",
    "문의는 yylee00@naver.com 으로 메일 주세요.",
  ].join("\n");
  const html = `<!doctype html>
<html lang="ko">
<body style="margin:0;padding:0;background:#F3EEE3;color:#1A1714;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F3EEE3;">
    <tr><td align="center" style="padding:36px 16px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background:#FFFaf3;border:1px solid #E4DCCB;border-radius:16px;">
        <tr><td style="padding:36px 28px;font-family:'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#1A1714;">
          <p style="margin:0 0 10px;font-size:12px;letter-spacing:0.04em;color:#B8860B;">정통 종합사주 · 2인</p>
          <p style="margin:0 0 16px;font-size:20px;line-height:1.55;font-weight:700;color:#1A1714;">${safePrimary}님·${safePartner}님의 인생 설계서가 완성되었습니다.</p>
          <p style="margin:0 0 20px;font-size:15px;line-height:1.75;color:#4A453C;">각자 리포트 링크입니다.</p>
          <p style="margin:0 0 8px;font-size:14px;font-weight:700;color:#1A1714;">${safePrimary}님</p>
          <a href="${safePrimaryUrl}" style="display:inline-block;margin:0 0 18px;padding:12px 18px;border-radius:10px;background:#C9A227;color:#1A1714;text-decoration:none;font-size:14px;font-weight:700;">${safePrimary}님 설계서 열기</a>
          <p style="margin:0 0 8px;font-size:14px;font-weight:700;color:#1A1714;">${safePartner}님</p>
          <a href="${safePartnerUrl}" style="display:inline-block;margin:0 0 18px;padding:12px 18px;border-radius:10px;background:#C9A227;color:#1A1714;text-decoration:none;font-size:14px;font-weight:700;">${safePartner}님 설계서 열기</a>
          <p style="margin:12px 0 0;font-size:12px;line-height:1.75;color:#6F685C;">이 링크는 리포트를 여는 주소입니다. 다른 사람과 공유하지 말아 주세요.</p>
          <p style="margin:12px 0 0;font-size:12px;line-height:1.75;color:#6F685C;">문의는 <a href="mailto:yylee00@naver.com" style="color:#8A6A12;">yylee00@naver.com</a> 으로 메일 주세요.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  return { subject, html, text };
}
