/**
 * 모델 호출 없이 고칠 수 있는 흔한 검증 위반을 코드로 교정한다.
 * (재시도 한 번이 ~80초라, 이걸로 못 고치던 건이 재시도·채택으로 넘어가며 시간을 쓰던 것을 줄인다.)
 */
import { findDisclaimerPhrases } from "./parseResponse";

const STEM_KO: Record<string, string> = {
  甲: "갑",
  乙: "을",
  丙: "병",
  丁: "정",
  戊: "무",
  己: "기",
  庚: "경",
  辛: "신",
  壬: "임",
  癸: "계",
};
const BRANCH_KO: Record<string, string> = {
  子: "자",
  丑: "축",
  寅: "인",
  卯: "묘",
  辰: "진",
  巳: "사",
  午: "오",
  未: "미",
  申: "신",
  酉: "유",
  戌: "술",
  亥: "해",
};
const GAN_ZHI_KO: Record<string, string> = { ...STEM_KO, ...BRANCH_KO };

/**
 * 괄호 밖에 나온 천간·지지 한자를 한글로 바꾼다. 괄호 안 병기는 그대로 둔다.
 * 예: "丁未 일주는" → "정미 일주는". 천간·지지가 아닌 한자는 건드리지 않는다(검증에서 걸림).
 */
export function replaceGanjiHanjaOutsideParens(body: string): string {
  let depth = 0;
  let out = "";
  for (const ch of body) {
    if (ch === "(" || ch === "（") {
      depth += 1;
      out += ch;
    } else if (ch === ")" || ch === "）") {
      depth = Math.max(0, depth - 1);
      out += ch;
    } else if (depth === 0 && GAN_ZHI_KO[ch]) {
      out += GAN_ZHI_KO[ch];
    } else {
      out += ch;
    }
  }
  return out;
}

const SENTENCE_RE = /[^.!?\n]+[.!?]+["'”’)\]]*\s*|[^.!?\n]+$/g;

/**
 * 면책 문구가 든 문장을 지운다. 5·10장은 허용 횟수(2회)까지만 남기고, 그 외 장은 전부 지운다.
 * 제목·표 줄은 건드리지 않는다.
 */
export function stripDisclaimerSentences(body: string, chapter: number): string {
  const allowed = chapter === 5 || chapter === 10 ? 2 : 0;
  let kept = 0;
  const lines = body.split("\n").map((line) => {
    if (/^\s*(#|\|)/.test(line)) return line;
    if (findDisclaimerPhrases(line).length === 0) return line;
    const sentences = line.match(SENTENCE_RE) ?? [line];
    const rebuilt = sentences
      .filter((sentence) => {
        const hits = findDisclaimerPhrases(sentence).length;
        if (hits === 0) return true;
        if (kept + hits <= allowed) {
          kept += hits;
          return true;
        }
        return false;
      })
      .join("")
      .trimEnd();
    return rebuilt;
  });
  // 문장이 다 지워져 비게 된 줄은 연속 빈 줄만 정리한다.
  return lines.join("\n").replace(/\n{3,}/g, "\n\n");
}

/** 모델 호출 없이 하는 교정을 한 번에 적용한다. */
export function autoFixChapterBody(body: string, chapter: number): string {
  return stripDisclaimerSentences(replaceGanjiHanjaOutsideParens(body), chapter);
}
