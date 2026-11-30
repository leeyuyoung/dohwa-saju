import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

/** 서버가 자기 자신·워치독에 보내는 내부 요청 인증 헤더. */
export const INTERNAL_HEADER = "x-internal-token";

/**
 * 내부 요청 토큰. CRON_SECRET이 있으면 그 값으로, 없으면 Supabase 비밀키에서 파생한다.
 * (비밀키는 서버에만 있어 외부에서 알 수 없다. 로컬 개발에서는 고정값.)
 */
export function internalToken(): string | null {
  const secret = process.env.CRON_SECRET?.trim() || process.env.SUPABASE_SECRET_KEY?.trim();
  if (secret) return createHmac("sha256", secret).update("report-internal-v1").digest("hex");
  return process.env.NODE_ENV === "production" ? null : "dev-internal-token";
}

export function isInternalRequest(request: Request): boolean {
  const expected = internalToken();
  const given = request.headers.get(INTERNAL_HEADER);
  if (!expected || !given) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}
