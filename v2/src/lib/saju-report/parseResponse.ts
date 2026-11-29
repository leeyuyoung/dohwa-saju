import type { ChapterLedger } from "./types";

const FENCE_RE = /```json\s*([\s\S]*?)```/gi;

/**
 * 규칙 16·19 금지어 어간 (활용형 포함).
 * 예: 잡혀/잡힌, 제시되-, 확인되-, 설정된, 판정, 데이터, 아군, 적군
 */
export const BANNED_STEM_RE = /잡혀|잡힌|제시되|설정된|확인되|판정|데이터|아군|적군/g;

/** 코드 치환 가능한 금지어 (최종 시도에서 재생성 대신 치환) */
export const SOFT_BANNED_SUBS: readonly [string, string][] = [
  ["잡혀 있고", "놓여 있고"],
  ["잡혀 있어", "자리해 있어"],
  ["잡힌", "자리한"],
  ["제시되", "나타나"],
  ["확인되", "보이"],
] as const;

/** 치환 불가 — 해당 문장만 모델에 다시 쓰게 함 */
export const HARD_REWRITE_BANNED = ["판정", "데이터", "아군", "적군"] as const;

/** 추가 고정 금지어 (한자 위치 표기·지시문 용어 등). 고르게/골고루는 십성·배치 근처만 별도 검사 */
export const BANNED_EXTRA = [
  "年干",
  "月干",
  "日干",
  "時干",
  "年支",
  "月支",
  "日支",
  "時支",
  "핵심 한 줄",
  "당신",
  "라는 말이 딱",
] as const;

/** 최소 위반본 채택 금지 · 재시도 소진 후 gpt-5.4 승격 대상 */
export const FATAL_RULES = ["latin", "foreign_chars", "headers", "position_notation"] as const;

/** 내부 키워드 노출 (latin 치명) */
export const INTERNAL_KEYWORD_RE = /\b(rating_ko|rating_why_ko|activates_text_ko|activates_ko|activates|text_ko|rating)\b/gi;

const BRANCH_KO: Record<string, string> = {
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
const BRANCH_HANJA = new Set(Object.values(BRANCH_KO));
const STEM_KO: Record<string, string> = {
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
const STEM_HANJA = new Set(Object.values(STEM_KO));

/** @deprecated BANNED_STEM_RE / BANNED_EXTRA 사용 */
export const BANNED_PHRASES = [
  "판정이 붙어",
  "유리 판정",
  "주의 판정",
  "잡혀 있어",
  "로 설정된",
  "확인되므로",
  "출생 시각이 있어",
  "데이터",
  "고르게",
  "골고루",
  "年干",
  "月干",
  "日干",
  "時干",
  "年支",
  "月支",
  "日支",
  "時支",
] as const;

/** 허용: 한글·한자(CJK)·영문·숫자·일반 문장부호·공백 */
const ALLOWED_CHAR_RE =
  /[\t\n\r\u0020-\u007E\u00A0-\u00FF\u1100-\u11FF\u3130-\u318F\uAC00-\uD7A3\u3000-\u303F\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u2010-\u2027\u2030-\u205E\u2190-\u21FF\u2E80-\u2FDF\uFE30-\uFE4F·※★☆○●◇◆□■…—–―''""「」『』【】〈〉《》]/u;

export type ParsedChapterResponse = {
  /** 사용자 노출용 본문 (JSON 펜스 제거) */
  body: string;
  ledger: ChapterLedger;
};

export type ChapterValidationResult = {
  ok: boolean;
  reason?: string;
  /** 위반 규칙명 (로그용) */
  rules?: string[];
  banned?: string[];
  ratingLeaks?: string[];
  inventedRelations?: string[];
  elementNumbers?: string[];
  overusedEvidence?: { key: string; count: number }[];
  foreignChars?: string[];
  missingTimeseries?: { index: number; title: string; expected: string }[];
  hanjaOutside?: string[];
  ganjiHanjaMismatch?: string[];
  latinRuns?: string[];
  disclaimer?: string[];
  seunLeaks?: string[];
  badPositions?: string[];
  labelEcho?: string[];
  awkward?: string[];
  /** 치명 위반 포함 여부 */
  fatal?: boolean;
};

export function isFatalRule(rule: string): boolean {
  return (FATAL_RULES as readonly string[]).includes(rule);
}

export function checkHasFatal(check: ChapterValidationResult): boolean {
  if (check.fatal) return true;
  return (check.rules ?? []).some(isFatalRule);
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function normalizeLedger(value: unknown): ChapterLedger | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (typeof v.chapter !== "number") return null;
  if (!Array.isArray(v.key_claims) || !Array.isArray(v.used_metaphors) || !Array.isArray(v.used_examples)) {
    return null;
  }
  if (!Array.isArray(v.referenced_to_other_chapters)) return null;
  return {
    chapter: v.chapter,
    key_claims: asStringArray(v.key_claims),
    used_metaphors: asStringArray(v.used_metaphors),
    used_examples: asStringArray(v.used_examples),
    used_evidence: asStringArray(v.used_evidence),
    referenced_to_other_chapters: asStringArray(v.referenced_to_other_chapters),
  };
}

/**
 * 응답 끝의 JSON 블록을 분리한다. 마지막 ```json ... ``` 우선, 없으면 마지막 {…} 시도.
 */
export function parseChapterResponse(text: string, expectedChapter: number): ParsedChapterResponse {
  const fences = [...text.matchAll(FENCE_RE)];
  if (fences.length > 0) {
    const last = fences[fences.length - 1]!;
    const jsonText = last[1]!.trim();
    const parsed = normalizeLedger(JSON.parse(jsonText) as unknown);
    if (!parsed) throw new Error(`장 ${expectedChapter}: ledger JSON 필드가 올바르지 않습니다`);
    if (parsed.chapter !== expectedChapter) {
      throw new Error(`장 ${expectedChapter}: ledger.chapter=${parsed.chapter} 불일치`);
    }
    const body = (text.slice(0, last.index) + text.slice(last.index! + last[0].length)).trim();
    return { body, ledger: parsed };
  }

  const braceStart = text.lastIndexOf("\n{");
  const start = braceStart >= 0 ? braceStart + 1 : text.lastIndexOf("{");
  if (start < 0) throw new Error(`장 ${expectedChapter}: 응답 끝 JSON 블록을 찾지 못했습니다`);
  const jsonText = text.slice(start).trim();
  const parsed = normalizeLedger(JSON.parse(jsonText) as unknown);
  if (!parsed) throw new Error(`장 ${expectedChapter}: ledger JSON 필드가 올바르지 않습니다`);
  if (parsed.chapter !== expectedChapter) {
    throw new Error(`장 ${expectedChapter}: ledger.chapter=${parsed.chapter} 불일치`);
  }
  return { body: text.slice(0, start).trim(), ledger: parsed };
}

/** text_ko를 따옴표로 그대로 인용한 경우 (녹여 쓰지 않음) */
export function findQuotedRelationTextKo(body: string): string[] {
  const found: string[] = [];
  const re =
    /[“"']([^“"']*(?:합을 이룹니다|서로 충입니다|충을 이룹니다|형을 이룹니다|형\(삼형의 일부\)을 이룹니다|삼형을 이룹니다|파의 관계입니다|파를 이룹니다|해의 관계입니다|해를 이룹니다)[^“"']*)[”"']/g;
  for (const m of body.matchAll(re)) {
    const quote = m[1] ?? "";
    if (/내\s/.test(quote) || /이\s*(달|해|대운)의/.test(quote)) {
      const label = m[0]!;
      if (!found.includes(label)) found.push(label);
    }
  }
  return found;
}

/** "고르게|골고루" — 앞뒤 20자 안에 십성|배치가 있을 때만 */
export function findEvenSpreadBanned(body: string): string[] {
  const found: string[] = [];
  for (const m of body.matchAll(/고르게|골고루/g)) {
    const i = m.index ?? 0;
    const window = body.slice(Math.max(0, i - 20), Math.min(body.length, i + m[0]!.length + 20));
    if (/십성|배치/.test(window)) {
      if (!found.includes(m[0]!)) found.push(m[0]!);
    }
  }
  return found;
}

/** 금지어 어간·고정 표현 검사 (활용형 포함) */
export function findBannedPhrases(body: string): string[] {
  const found = new Set<string>();
  for (const m of body.matchAll(BANNED_STEM_RE)) {
    if (m[0]) found.add(m[0]);
  }
  for (const phrase of BANNED_EXTRA) {
    if (body.includes(phrase)) found.add(phrase);
  }
  for (const w of findEvenSpreadBanned(body)) found.add(w);
  for (const q of findQuotedRelationTextKo(body)) {
    found.add(`따옴표인용:${q.slice(0, 24)}`);
  }
  return [...found];
}

/** 소프트 금지어 코드 치환 */
export function substituteSoftBanned(body: string): string {
  let out = body;
  for (const [from, to] of SOFT_BANNED_SUBS) {
    out = out.split(from).join(to);
  }
  return out;
}

/** 문장 재작성이 필요한 하드 금지어 */
export function findHardRewriteBanned(body: string): string[] {
  const found = new Set<string>();
  for (const w of HARD_REWRITE_BANNED) {
    if (body.includes(w)) found.add(w);
  }
  return [...found];
}

/** 등급 이름 노출: 혼재 단독, (유리|주의|보통)(한|의)? 흐름, 등급·분류 메타 문장 */
export function findRatingNameLeaks(body: string): string[] {
  const found = new Set<string>();
  if (/혼재/.test(body)) found.add("혼재");
  for (const m of body.matchAll(/(유리|주의|보통)(한|의)?\s*흐름/g)) {
    if (m[0]) found.add(m[0]);
  }
  // "시기로 분류되지는 않지만", "해 전체 등급도" 처럼 판정 체계를 설명하는 메타 표현
  for (const m of body.matchAll(/분류(되|된|돼|해서|하면)|(으로|로)\s*분류|등급(도|이|은|을|으로|상|에)?(?![가-힣])/g)) {
    if (m[0]) found.add(m[0].trim());
  }
  return [...found];
}

/** 같은 활성 영역 문구(activates_text_ko)를 한 장에서 N회 이상 그대로 읽은 경우 */
export function collectActivatesTextKo(saju: unknown): string[] {
  const out = new Set<string>();
  const walk = (v: unknown) => {
    if (Array.isArray(v)) {
      for (const x of v) walk(x);
      return;
    }
    if (!v || typeof v !== "object") return;
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (k === "activates_text_ko" && Array.isArray(val)) {
        for (const s of val) if (typeof s === "string" && s.trim()) out.add(s.trim());
      } else {
        walk(val);
      }
    }
  };
  walk(saju);
  return [...out];
}

export function findLabelEcho(body: string, saju: unknown, maxEach = 2): string[] {
  const found: string[] = [];
  for (const phrase of collectActivatesTextKo(saju)) {
    const n = body.split(phrase).length - 1;
    if (n > maxEach) found.push(`${phrase}×${n}`);
  }
  return found;
}

/** 어색한 틀: 기신 문구 오용("이미 강한 추진력"), 같은 말 되풀이("남는 결과를 남기는") */
export function findAwkwardPhrases(body: string): string[] {
  const found = new Set<string>();
  for (const m of body.matchAll(/이미 강한\s+([가-힣]+)/g)) {
    const noun = m[1]!;
    if (/^(목|화|토|금|수)(의|과|와|이|가|은|는)?$/.test(noun) || noun === "기운" || noun === "오행") continue;
    found.add(m[0]);
  }
  const tautology =
    /(남는|남은)\s[가-힣]{1,8}[을를]?\s?남기(는|고|며)|(만드는|만든)\s[가-힣]{1,8}[을를]?\s?만들(어|고|며|는)|(쌓이는|쌓은)\s[가-힣]{1,8}[을를]?\s?쌓(는|고|아)/g;
  for (const m of body.matchAll(tautology)) found.add(m[0]);
  return [...found];
}

function charToHanja(ch: string): string | null {
  if (BRANCH_HANJA.has(ch) || STEM_HANJA.has(ch)) return ch;
  return BRANCH_KO[ch] ?? STEM_KO[ch] ?? null;
}

function isStemOrBranchPair(pair: string): boolean {
  if (pair.length !== 2) return false;
  const a = pair[0]!;
  const b = pair[1]!;
  const ha = charToHanja(a);
  const hb = charToHanja(b);
  if (!ha || !hb) return false;
  const aBranch = BRANCH_HANJA.has(ha);
  const bBranch = BRANCH_HANJA.has(hb);
  const aStem = STEM_HANJA.has(ha);
  const bStem = STEM_HANJA.has(hb);
  return (aBranch && bBranch) || (aStem && bStem);
}

function pairToHanja(pair: string): string | null {
  if (pair.length !== 2) return null;
  const a = charToHanja(pair[0]!);
  const b = charToHanja(pair[1]!);
  if (!a || !b) return null;
  return a + b;
}

function addPairKeys(set: Set<string>, raw: string) {
  if (raw.length < 2) return;
  // 삼형 등 3글자 이상은 인접 쌍도 허용 목록에 넣음
  for (let i = 0; i + 2 <= raw.length; i++) {
    const slice = raw.slice(i, i + 2);
    const hanja = pairToHanja(slice) ?? (isStemOrBranchPair(slice) ? slice : null);
    if (!hanja || hanja.length !== 2) continue;
    set.add(hanja);
    set.add(hanja[1]! + hanja[0]!);
  }
  if (raw.length === 2) {
    const hanja = pairToHanja(raw);
    if (hanja) {
      set.add(hanja);
      set.add(hanja[1]! + hanja[0]!);
    }
  }
}

/** JSON relations 키·list에서 허용 글자쌍(한자) */
export function allowedRelationPairs(saju: unknown): Set<string> {
  const set = new Set<string>();
  if (!saju || typeof saju !== "object") return set;
  const relations = (saju as { relations?: Record<string, unknown> }).relations;
  if (!relations || typeof relations !== "object") return set;
  for (const bucket of ["hap", "chung", "hyeong", "pa", "hae"] as const) {
    const arr = relations[bucket];
    if (!Array.isArray(arr)) continue;
    for (const item of arr) {
      if (typeof item !== "string") continue;
      const pair = item.includes(":") ? item.slice(item.lastIndexOf(":") + 1) : item.replace(/^삼형:/, "");
      addPairKeys(set, pair);
    }
  }
  const list = relations.list;
  if (Array.isArray(list)) {
    for (const raw of list) {
      if (!raw || typeof raw !== "object") continue;
      const key = (raw as { key?: unknown }).key;
      if (typeof key !== "string") continue;
      const pair = key.includes(":") ? key.slice(key.lastIndexOf(":") + 1) : key.replace(/^삼형:/, "");
      addPairKeys(set, pair);
    }
  }
  return set;
}

const POS_KO_TO_EN: Record<string, string> = {
  년지: "year",
  월지: "month",
  일지: "day",
  시지: "hour",
  년주: "year",
  월주: "month",
  일주: "day",
  시주: "hour",
  년간: "year",
  월간: "month",
  일간: "day",
  시간: "hour",
};

/** natal relations.list 키에서 위치쌍+관계가 허용되는지 */
function allowedNatalPositionPairs(saju: unknown): Set<string> {
  const set = new Set<string>();
  if (!saju || typeof saju !== "object") return set;
  const relations = (saju as { relations?: { list?: unknown } }).relations;
  const list = relations?.list;
  if (!Array.isArray(list)) return set;
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as { type?: string; key?: string };
    if (!item.type || !item.key) continue;
    const key = item.key;
    if (key.startsWith("삼형:")) {
      set.add(`삼형:${item.type}`);
      continue;
    }
    // year-hour:午未 or 년지-시지 style
    const left = key.includes(":") ? key.slice(0, key.indexOf(":")) : key;
    const parts = left.split(/[-–—]/);
    if (parts.length >= 2) {
      const a = parts[0]!;
      const b = parts[1]!;
      set.add(`${a}|${b}|${item.type}`);
      set.add(`${b}|${a}|${item.type}`);
    }
  }
  return set;
}

/**
 * 본문에서 합·충·형·파·해 앞 지지/천간 글자쌍이 JSON relations에 없으면 반환.
 * 한글 위치쌍 문장("(년지|…) … (와|과) (년지|…) … (합|충|…)")도 검사.
 */
export function findInventedRelations(body: string, saju: unknown): string[] {
  const allowed = allowedRelationPairs(saju);
  const posAllowed = allowedNatalPositionPairs(saju);
  const found: string[] = [];
  // 한글 쌍은 앞이 한글이면 다른 단어의 끝(예: "무한경계"), 관계 글자 뒤가 한글이면 다른 단어(예: "경계 해소", "충돌", "합류")라 제외
  const re =
    /(?<![가-힣])([가-힣]{2}|[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]{2})(?:\s*[（(][^）)]*[）)])?\s*(충|합|형|파|해)(?=[^가-힣]|[을를이가은는의도로과와에입관]|$)/g;
  for (const m of body.matchAll(re)) {
    const pair = m[1]!;
    const type = m[2]!;
    if (!isStemOrBranchPair(pair)) continue;
    const hanja = pairToHanja(pair);
    if (!hanja) continue;
    if (allowed.has(hanja) || allowed.has(hanja[1]! + hanja[0]!)) continue;
    const label = `${pair} ${type}`;
    if (!found.includes(label)) found.push(label);
  }

  const koRe =
    /(년지|월지|일지|시지)\s+[가-힣]+(?:\([^)]*\))?(?:와|과)\s+(년지|월지|일지|시지)\s+[가-힣]+(?:\([^)]*\))?(?:가|이)\s+(합|충|형|파|해)/g;
  for (const m of body.matchAll(koRe)) {
    const aKo = m[1]!;
    const bKo = m[2]!;
    const type = m[3]!;
    const a = POS_KO_TO_EN[aKo] ?? aKo;
    const b = POS_KO_TO_EN[bKo] ?? bKo;
    const ok =
      posAllowed.has(`${a}|${b}|${type}`) ||
      posAllowed.has(`${b}|${a}|${type}`) ||
      posAllowed.size === 0;
    // posAllowed empty → skip (no natal list). If list exists and pair missing → fail
    if (posAllowed.size > 0 && !ok) {
      const label = `${aKo}-${bKo} ${type}`;
      if (!found.includes(label)) found.push(label);
    }
  }
  return found;
}

/** (목|화|토|금|수)+숫자+(점|개|%)만. 뒤에 ~ 또는 세가 이어지면 제외 */
export function findElementNumberLeaks(body: string): string[] {
  const found: string[] = [];
  for (const m of body.matchAll(/(목|화|토|금|수)\s?(\d+(?:\.\d+)?)\s?(점|개|%)/g)) {
    const end = (m.index ?? 0) + m[0]!.length;
    const rest = body.slice(end);
    if (/^~/.test(rest) || /^세/.test(rest) || /^\s+세/.test(rest)) continue;
    const label = `${m[1]} ${m[2]}${m[3]}`;
    if (!found.includes(label)) found.push(label);
  }
  return found;
}

/** 하드 금지어가 들어간 문장 목록 */
export function sentencesWithHardBanned(body: string): string[] {
  const parts = body.split(/(?<=[.。!?？\n])/);
  return parts.filter((p) => HARD_REWRITE_BANNED.some((w) => p.includes(w))).map((p) => p.trim()).filter(Boolean);
}

/** 허용 문자 집합 밖 문자(데바나가리·키릴·태국 등) */
export function findForeignChars(body: string): string[] {
  const bad: string[] = [];
  for (const ch of body) {
    if (ALLOWED_CHAR_RE.test(ch)) continue;
    if (!bad.includes(ch)) bad.push(ch);
  }
  return bad;
}

/** 비허용 문자만 제거 (공백은 유지) */
export function stripForeignChars(body: string): string {
  let out = "";
  for (const ch of body) {
    if (ALLOWED_CHAR_RE.test(ch)) out += ch;
  }
  return out;
}

const CJK_IDEOGRAPH_RE = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/u;

/** 괄호( ) / （ ） 밖의 한자 */
export function findHanjaOutsideParens(body: string): string[] {
  let stripped = body;
  let prev = "";
  while (stripped !== prev) {
    prev = stripped;
    stripped = stripped.replace(/（[^（）]*）|\([^()]*\)/g, "");
  }
  const found: string[] = [];
  for (const ch of stripped) {
    if (CJK_IDEOGRAPH_RE.test(ch) && !found.includes(ch)) found.push(ch);
  }
  return found;
}

/** 알파벳 연속 2자 이상 + 내부 키워드 */
export function findLatinRuns(body: string): string[] {
  const found: string[] = [];
  for (const m of body.matchAll(/[A-Za-z]{2,}/g)) {
    if (!found.includes(m[0]!)) found.push(m[0]!);
  }
  for (const m of body.matchAll(INTERNAL_KEYWORD_RE)) {
    const w = m[0]!;
    if (!found.includes(w)) found.push(w);
  }
  return found;
}

/** 면책 문구 (참고용|전문가) — 등장 목록(중복 포함 카운트용 고유 라벨) */
export function findDisclaimerPhrases(body: string): string[] {
  const found: string[] = [];
  // "전문가"는 일상어로도 쓰이므로 상담·진단 등 면책 맥락일 때만
  for (const m of body.matchAll(/참고용|전문가(?:와|에게|께|의)?\s*(?:상담|상의|문의|진단|자문|조언|확인)/g)) {
    found.push(m[0]!);
  }
  return found;
}

/** 위치 표기 오류: 연주·시간의 관대·년지 경오(庚午) 등 */
export function findBadPositionNotation(body: string): string[] {
  const found: string[] = [];
  for (const m of body.matchAll(/연주|연지|연간/g)) {
    if (!found.includes(m[0]!)) found.push(m[0]!);
  }
  const stage =
    /시간(의|이)? ?(관대|양|목욕|장생|건록|제왕|쇠|병|사|묘|절|태)/g;
  for (const m of body.matchAll(stage)) {
    if (!found.includes(m[0]!)) found.push(m[0]!);
  }
  const branchGanji =
    /(년지|월지|일지|시지) ?[가-힣]{2}\([一-龥]{2}\)/g;
  for (const m of body.matchAll(branchGanji)) {
    if (!found.includes(m[0]!)) found.push(m[0]!);
  }
  return found;
}

/** 검증 결과의 위반 건수 (채택 우선순위용) */
export function countValidationViolations(check: ChapterValidationResult): number {
  if (check.ok) return 0;
  let n = 0;
  n += check.banned?.length ?? 0;
  n += check.ratingLeaks?.length ?? 0;
  n += check.inventedRelations?.length ?? 0;
  n += check.elementNumbers?.length ?? 0;
  n += check.overusedEvidence?.length ?? 0;
  n += check.foreignChars?.length ?? 0;
  n += check.missingTimeseries?.length ?? 0;
  n += check.hanjaOutside?.length ?? 0;
  n += check.latinRuns?.length ?? 0;
  n += check.disclaimer?.length ?? 0;
  n += check.seunLeaks?.length ?? 0;
  n += check.badPositions?.length ?? 0;
  n += check.labelEcho?.length ?? 0;
  n += check.awkward?.length ?? 0;
  if (n === 0 && check.reason) n = 1;
  return n;
}

/**
 * 본문 헤더·소제목이 목차와 일치하는지 검사.
 * - ## 제N장 헤더는 정확히 1개
 * - ### 소제목은 번호·문구가 목차와 완전 일치 (추가 종합/요약/맺음말 금지)
 */
export function validateSubsections(
  body: string,
  subsections: string[],
  chapter: number,
): { ok: boolean; reason?: string } {
  const h2 = [...body.matchAll(/^##\s+(.+?)\s*$/gm)].map((m) => m[1]!.trim());
  if (h2.length !== 1) {
    return { ok: false, reason: `## 헤더 ${h2.length}개 (장 제목은 1개만 허용)` };
  }
  const expectedH2 = `제${chapter}장`;
  if (!h2[0]!.startsWith(expectedH2)) {
    return { ok: false, reason: `## 헤더 "${h2[0]}" ≠ "${expectedH2}. …"` };
  }

  const found: { n: number; title: string }[] = [];
  const re = /^###\s+(\d+)\.\s+(.+?)\s*$/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) {
    found.push({ n: Number(m[1]), title: m[2]!.trim() });
  }

  // ### 4.1. 처럼 소제목 번호 형식 불일치
  const dotted = [...body.matchAll(/^###\s+(\d+\.\d+\.?.*)$/gm)].map((x) => x[1]!.trim());
  if (dotted.length > 0) {
    return { ok: false, reason: `목차 외 ### 헤더: ${dotted.join(", ")}` };
  }

  // ### 인데 번호 형식이 아닌 헤더(종합/요약 등)
  const weird = [...body.matchAll(/^###\s+(?!\d+\.\s)(.+?)\s*$/gm)].map((x) => x[1]!.trim());
  if (weird.length > 0) {
    return { ok: false, reason: `목차 외 ### 헤더: ${weird.join(", ")}` };
  }

  if (found.length !== subsections.length) {
    return {
      ok: false,
      reason: `소제목 개수 ${found.length} ≠ 목차 ${subsections.length}`,
    };
  }

  for (let i = 0; i < subsections.length; i++) {
    const expectN = i + 1;
    const expectTitle = subsections[i]!;
    const got = found[i]!;
    if (got.n !== expectN || got.title !== expectTitle) {
      return {
        ok: false,
        reason: `소제목 ${expectN} 기대 "${expectTitle}" / 실제 ${got.n}. "${got.title}"`,
      };
    }
  }
  return { ok: true };
}

/** saju JSON에 daewoon[].rating이 있는지 (4장 이후 호출 전 확인) */
export function assertSajuHasDaewoonRatings(saju: unknown): void {
  if (!saju || typeof saju !== "object") throw new Error("saju JSON이 객체가 아닙니다");
  const list = (saju as { daewoon?: { list?: unknown } }).daewoon?.list;
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error("saju.daewoon.list가 비어 있습니다 (rating 전달 불가)");
  }
  for (const item of list) {
    if (!item || typeof item !== "object") throw new Error("daewoon.list 항목이 올바르지 않습니다");
    const r = (item as { rating?: unknown }).rating;
    if (r !== "유리" && r !== "주의" && r !== "보통" && r !== "혼재") {
      throw new Error(`daewoon[].rating 누락/오류: ${String(r)}`);
    }
  }
}
