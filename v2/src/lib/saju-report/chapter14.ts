/** 14장 제목 바로 아래(1번 소제목 위)에 코드가 넣는 고정 안내 (AI 작성 금지) */
export const CHAPTER14_JIEQI_PREAMBLE =
  "사주에서는 달이 바뀌는 날이 1일이 아니라 계절이 바뀌는 날(절기)입니다. 그래서 각 달의 첫 며칠은 지난달의 기운이 조금 남아 있습니다.";

/** 14장에서 금지 — 세운(병오·정미) 언급 */
export function findChapter14SeunLeaks(body: string): string[] {
  const found = new Set<string>();
  for (const m of body.matchAll(/병오년|정미년|2026년\s*세운|2027년\s*세운|병오\s*세운|정미\s*세운/g)) {
    if (m[0]) found.add(m[0]);
  }
  // "세운" + 병오/정미 (월 제외)
  if (/세운/.test(body) && /병오(?!월)/.test(body)) found.add("세운+병오");
  if (/세운/.test(body) && /정미(?!월)/.test(body)) found.add("세운+정미");
  return [...found];
}

/**
 * ## 제14장 … 바로 아래에 절기 안내문을 넣고, ### 1. 소제목은 그 다음에 둔다.
 * ### 1. 아래에 있던 경우도 제목 아래로 옮긴다.
 */
export function injectChapter14Preamble(body: string): string {
  const stripped = body
    .replace(new RegExp(`\\n*${escapeRegExp(CHAPTER14_JIEQI_PREAMBLE)}\\n*`, "g"), "\n\n")
    .replace(/\n{3,}/g, "\n\n");
  const re = /^(##\s+제\s*14장[^\n]*)\n+/m;
  if (!re.test(stripped)) return stripped;
  return stripped.replace(re, `$1\n\n${CHAPTER14_JIEQI_PREAMBLE}\n\n`);
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
