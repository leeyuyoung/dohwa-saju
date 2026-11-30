/** 1장 6번(용신·희신·기신 분석) 본문 아래에 코드가 넣는 고정 뜻 풀이 (AI 작성·생략 금지) */
export const CHAPTER1_YONGSIN_DEFINITIONS = [
  {
    term: "용신",
    meaning: "내 사주의 균형을 맞춰 주는 가장 필요한 기운",
  },
  {
    term: "희신",
    meaning: "용신을 도와주는 반가운 기운",
  },
  {
    term: "기신",
    meaning: "용신을 방해할 수 있어 지나치지 않게 다뤄야 하는 기운",
  },
] as const;

/** 본문·문단에서 고정 뜻 풀이를 중복으로 넣지 않도록 걸러 낼 때 쓴다. */
export function isYongsinDefinitionParagraph(text: string): boolean {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t) return false;
  if (/^용신\s*[:：]/.test(t) && t.includes("균형을 맞춰")) return true;
  if (/^희신\s*[:：]/.test(t) && t.includes("도와주는")) return true;
  if (/^기신\s*[:：]/.test(t) && t.includes("방해할 수 있어")) return true;
  if (t.includes("용신·희신·기신 뜻") || t.includes("용신(用神) · 희신(喜神) · 기신(忌神)")) return true;
  return false;
}

/**
 * ### 6. 용신·희신·기신 분석 본문 바로 아래에 고정 뜻 풀이를 넣는다.
 * 이미 있으면 한 번만 남긴다.
 */
export function injectChapter1YongsinDefinitions(body: string): string {
  const block = [
    "",
    ...CHAPTER1_YONGSIN_DEFINITIONS.map((item) => `${item.term}: ${item.meaning}`),
    "",
  ].join("\n");

  // 기존에 붙어 있던 같은 뜻 풀이 줄은 먼저 걷다.
  let next = body
    .split("\n")
    .filter((line) => !isYongsinDefinitionParagraph(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");

  const section6 = /(^###\s*6\.\s*용신[^\n]*\n)([\s\S]*?)(?=^###\s*\d+\.|\Z)/m;
  if (!section6.test(next)) return next;
  return next.replace(section6, (_full, head: string, content: string) => {
    const trimmed = content.replace(/\s+$/, "\n");
    return `${head}${trimmed}${block}`;
  });
}
