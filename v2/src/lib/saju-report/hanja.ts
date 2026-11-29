/**
 * 규칙 20: 천간·지지는 한 장에서 처음 나올 때 한글(한자)로 쓴다.
 * 모델이 빠뜨린 첫 등장에만 코드가 한자를 붙인다 (재시도 없이 보정).
 */

const STEM_HANJA: Record<string, string> = {
  갑: "甲", 을: "乙", 병: "丙", 정: "丁", 무: "戊", 기: "己", 경: "庚", 신: "辛", 임: "壬", 계: "癸",
};
const BRANCH_HANJA: Record<string, string> = {
  자: "子", 축: "丑", 인: "寅", 묘: "卯", 진: "辰", 사: "巳", 오: "午", 미: "未", 신: "申", 유: "酉", 술: "戌", 해: "亥",
};

/** 지지 + 오행 (본기). 신금은 辛/申 구분이 불가해 제외. 단독 한자는 지지 글자 */
const BRANCH_ELEMENT_TERMS: Record<string, string> = {
  자수: "子", 축토: "丑", 인목: "寅", 묘목: "卯", 진토: "辰", 사화: "巳",
  오화: "午", 미토: "未", 유금: "酉", 술토: "戌", 해수: "亥",
};

/** 천간 + 오행. 신금(辛/申)·정화·계수는 일상어·지지와 겹쳐 제외 */
const STEM_ELEMENT_TERMS: Record<string, string> = {
  갑목: "甲", 을목: "乙", 병화: "丙", 무토: "戊", 기토: "己", 경금: "庚", 임수: "壬",
};

const STEMS_KO = Object.keys(STEM_HANJA);
const BRANCHES_KO = Object.keys(BRANCH_HANJA);

/** 일상어와 겹치는 간지는 사주 맥락(주·대운 등)일 때만 */
const RISKY_GANJI = new Set(["갑자", "기사", "신사", "임신", "병신", "무술", "정사", "정미", "경신", "무자"]);

function ganjiHanja(ko: string): string {
  return `${STEM_HANJA[ko[0]!]}${BRANCH_HANJA[ko[1]!]}`;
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

function hasHanjaAfter(text: string, end: number): boolean {
  return /^\s?[（(][一-龥]/.test(text.slice(end, end + 4));
}

function ganjiContextOk(ko: string, text: string, start: number, end: number): boolean {
  if (ko === "갑자" && text[end] === "기") return false;
  if (!RISKY_GANJI.has(ko)) return true;
  const after = text.slice(end, end + 4);
  const before = text.slice(Math.max(0, start - 4), start);
  return /^\s?(대운|세운|월운|년주|월주|일주|시주|월|년)/.test(after) || /(년주|월주|일주|시주|월운|세운|대운)\s?$/.test(before);
}

/**
 * 장 본문(소제목 줄 제외)에서 각 간지·오행 용어의 첫 등장에 한자 병기가 없으면 붙인다.
 * ganjiInSaju가 있으면 그 사주에 나오는 간지만 대상으로 한다.
 */
export function insertFirstMentionHanja(body: string, ganjiInSaju?: Set<string>): string {
  const terms: { ko: string; hanja: string; kind: "plain" | "ganji" }[] = [];
  for (const [ko, h] of Object.entries(BRANCH_ELEMENT_TERMS)) terms.push({ ko, hanja: h, kind: "plain" });
  for (const [ko, h] of Object.entries(STEM_ELEMENT_TERMS)) terms.push({ ko, hanja: h, kind: "plain" });
  for (const s of STEMS_KO) {
    for (const b of BRANCHES_KO) {
      const ko = `${s}${b}`;
      if (ganjiInSaju && !ganjiInSaju.has(ko)) continue;
      terms.push({ ko, hanja: ganjiHanja(ko), kind: "ganji" });
    }
  }
  const byKo = new Map(terms.map((t) => [t.ko, t]));
  // 간지와 오행 용어가 겹치면(예: 기사 vs 기토) 서로 다른 글자라 충돌 없음. 신사 등 위험 간지는 ganjiContextOk에서 거름
  const re = new RegExp(`(?<![가-힣])(${[...byKo.keys()].join("|")})`, "g");

  const seen = new Set<string>();
  return body
    .split("\n")
    .map((line) => {
      if (/^\s*#/.test(line)) return line;
      let out = "";
      let last = 0;
      for (const m of line.matchAll(re)) {
        const ko = m[1]!;
        const start = m.index ?? 0;
        const end = start + ko.length;
        const term = byKo.get(ko)!;
        if (term.kind === "ganji" && !ganjiContextOk(ko, line, start, end)) continue;
        const already = hasHanjaAfter(line, end);
        if (seen.has(ko)) continue;
        seen.add(ko);
        if (already) continue;
        out += `${line.slice(last, end)}(${term.hanja})`;
        last = end;
      }
      return out + line.slice(last);
    })
    .join("\n");
}
