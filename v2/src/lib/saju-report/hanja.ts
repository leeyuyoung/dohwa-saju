/**
 * 60갑자 한자 병기 검증.
 * 병기 자체는 LLM이 쓰고, 코드는 오삽입·불일치만 잡는다.
 */

const STEM_HANJA: Record<string, string> = {
  갑: "甲",
  을: "乙",
  병: "丙",
  정: "丁",
  무: "戊",
  기: "己",
  경: "庚",
  신: "辛",
  임: "壬",
  계: "癸",
};
const BRANCH_HANJA: Record<string, string> = {
  자: "子",
  축: "丑",
  인: "寅",
  묘: "卯",
  진: "辰",
  사: "巳",
  오: "午",
  미: "未",
  신: "申",
  유: "酉",
  술: "戌",
  해: "亥",
};

const STEMS_KO = Object.keys(STEM_HANJA);
const BRANCHES_KO = Object.keys(BRANCH_HANJA);

/** 60갑자 한글 → 한자 */
export const GANJI_KO_TO_HANJA: Readonly<Record<string, string>> = (() => {
  const out: Record<string, string> = {};
  for (const s of STEMS_KO) {
    for (const b of BRANCHES_KO) {
      out[`${s}${b}`] = `${STEM_HANJA[s]}${BRANCH_HANJA[b]}`;
    }
  }
  return out;
})();

/** 한글 두 글자 + 괄호 한자 두 글자 */
const GANJI_PAIR_RE = /([가-힣]{2})\(([一-龥]{2})\)/g;

/**
 * 일상어 어간과 겹치기 쉬운 간지.
 * 예: 정해진 → 정해(丁亥) 진/준
 */
const CONJUGATION_RISKY_GANJI = new Set([
  "갑자",
  "기사",
  "신사",
  "임신",
  "병신",
  "무술",
  "무진",
  "정사",
  "정해",
  "정미",
  "경신",
  "무자",
]);

/** 오삽입 뒤에 남는 활용 조각 */
const CONJUGATION_TAIL_RE =
  /^\s*(준|두|버|진|지|하|해)(?=(?:다|요|서|야|도|니|면|고|지|음|은|을|이|아|어|며|,|\.|\s|$|[”"’']))/;

function ganjiHanja(ko: string): string | undefined {
  return GANJI_KO_TO_HANJA[ko];
}

/** saju JSON에 실제로 등장하는 간지(한자) → 한글 간지 집합 */
export function ganjiKoSetFromSaju(saju: unknown): Set<string> {
  const text = JSON.stringify(saju ?? {});
  const hanjaToKo = new Map<string, string>();
  for (const s of STEMS_KO) {
    for (const b of BRANCHES_KO) hanjaToKo.set(`${STEM_HANJA[s]}${BRANCH_HANJA[b]}`, `${s}${b}`);
  }
  const out = new Set<string>();
  for (const m of text.matchAll(/[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]/g)) {
    const ko = hanjaToKo.get(m[0]!);
    if (ko) out.add(ko);
  }
  return out;
}

/**
 * 60갑자 한글인데 괄호 한자가 매핑과 다르면 반환.
 * 한글이 갑자가 아니면 무시(예: 대운(大運)).
 */
export function findGanjiHanjaMismatches(body: string): string[] {
  const hits: string[] = [];
  for (const m of body.matchAll(GANJI_PAIR_RE)) {
    const ko = m[1]!;
    const hanja = m[2]!;
    const expected = ganjiHanja(ko);
    if (!expected) continue;
    if (expected !== hanja) hits.push(`${ko}(${hanja})≠${expected}`);
  }
  return [...new Set(hits)];
}

/**
 * 일상어 어간에 한자를 끼워 넣은 경우.
 * 예: "정해(丁亥) 준", "정해(丁亥)진", "임신(壬申)하"
 */
export function findGanjiHanjaConjugationErrors(body: string): string[] {
  const hits: string[] = [];
  for (const m of body.matchAll(GANJI_PAIR_RE)) {
    const ko = m[1]!;
    const hanja = m[2]!;
    if (!CONJUGATION_RISKY_GANJI.has(ko)) continue;
    const expected = ganjiHanja(ko);
    // 갑자 병기 형태일 때만 (매핑 일치·불일치 모두 오삽입 가능)
    if (!expected) continue;
    const after = body.slice((m.index ?? 0) + m[0].length);
    const tail = after.match(CONJUGATION_TAIL_RE);
    if (!tail) continue;
    hits.push(`${ko}(${hanja})${tail[0]!.replace(/^\s*/, " ")}`);
  }
  return [...new Set(hits)];
}

/**
 * 일상어 오삽입의 괄호 한자만 제거한다(재생성 비용 없음).
 * "정해(丁亥) 준" → "정해준", "정해(丁亥)진" → "정해진"
 */
export function stripGanjiHanjaConjugationErrors(body: string): string {
  const re =
    /([가-힣]{2})\(([一-龥]{2})\)(\s*)(?=(?:준|두|버|진|지|하|해)(?=(?:다|요|서|야|도|니|면|고|지|음|은|을|이|아|어|며|,|\.|\s|$|[”"’'])))/g;
  return body.replace(re, (full, ko: string) => {
    if (!CONJUGATION_RISKY_GANJI.has(ko)) return full;
    if (!ganjiHanja(ko)) return full;
    return ko;
  });
}
