import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  findMissingTimeseriesCitations,
  formatEvidenceAssignment,
  loadEvidenceMap,
} from "./evidenceAssign";
import {
  accumulateEvidenceCounts,
  adaptSubsectionsForRelationship,
  fillChapterTemplate,
} from "./fillTemplate";
import {
  loadChaptersMeta,
  loadChapterTemplate,
  loadEvidenceMapFromPrompts,
  loadGlossary,
  loadSystemPrompt,
} from "./loadPrompts";
import {
  findBadPositionNotation,
  findBannedPhrases,
  findDisclaimerPhrases,
  findElementNumberLeaks,
  findForeignChars,
  findHanjaOutsideParens,
  findInventedRelations,
  findLatinRuns,
  findRatingNameLeaks,
  parseChapterResponse,
  substituteSoftBanned,
  validateSubsections,
} from "./parseResponse";
import { evidenceMaxForKey } from "./evidenceAssign";
import { injectChapter1YongsinDefinitions } from "./chapter1";
import { CHAPTER14_JIEQI_PREAMBLE, injectChapter14Preamble } from "./chapter14";
import { generateSajuReport, parseChaptersArg, REPORT_DISCLAIMER, sanitizeSajuForPrompt } from "./pipeline";
import { resolvePromptsDir } from "./paths";
import type { ChapterMeta } from "./types";

const promptsDir = resolvePromptsDir();

const RATING_KO = {
  유리: "힘이 붙는 시기",
  보통: "무난한 시기",
  주의: "조심해서 다뤄야 하는 시기",
  혼재: "도움과 부담이 함께 오는 시기",
} as const;

const FIXTURE_SAJU = {
  pillars: { year: "庚午", month: "辛巳", day: "庚辰", hour: "癸未" },
  day_master: "庚",
  elements: { wood: 4, fire: 16, earth: 18, metal: 33, water: 13 },
  gyeokguk: { name: "편관격", basis: "월지 사" },
  yongsin: { yongsin: "목", huisin: "수", gisin: "금" },
  ten_gods: [
    { position: "year", stemOrBranch: "stem", name: "비견" },
    { position: "year", stemOrBranch: "branch", name: "정관" },
    { position: "month", stemOrBranch: "stem", name: "겁재" },
    { position: "month", stemOrBranch: "branch", name: "편관" },
    { position: "day", stemOrBranch: "stem", name: "일간" },
    { position: "day", stemOrBranch: "branch", name: "편인" },
    { position: "hour", stemOrBranch: "stem", name: "상관" },
    { position: "hour", stemOrBranch: "branch", name: "정인" },
  ],
  ten_god_counts: {
    비견: 1,
    겁재: 1,
    식신: 0,
    상관: 1,
    편재: 0,
    정재: 0,
    편관: 1,
    정관: 1,
    편인: 1,
    정인: 1,
  },
  missing_ten_gods: ["식신", "편재", "정재"],
  twelve_stages: { year: "목욕", month: "장생", day: "양", hour: "관대" },
  relations: {
    hap: ["year-hour:午未"],
    chung: [],
    hyeong: [],
    pa: [],
    hae: [],
    list: [
      {
        type: "합",
        key: "year-hour:午未",
        text_ko: "년지 오와 시지 미가 합을 이룹니다",
      },
    ],
  },
  sinsal: ["화개", "천을귀인"],
  special_patterns: [
    { name: "관살혼잡", basis: "정관·편관" },
    { name: "상관견관", basis: "상관·관" },
    { name: "무재", basis: "정재·편재 부재" },
    { name: "방합", basis: "巳午未 화 방합" },
  ],
  palaces: {
    year: { role: "조상·초년·바깥 환경", ganji: "庚午", stem_ten_god: "비견", branch_ten_god: "정관" },
    month: { role: "부모·형제·사회 활동", ganji: "辛巳", stem_ten_god: "겁재", branch_ten_god: "편관" },
    spouse: { role: "배우자궁", ganji: "辰", ten_god: "편인" },
    hour: { role: "자녀·말년", ganji: "癸未", stem_ten_god: "상관", branch_ten_god: "정인" },
  },
  liuqin: {
    배우자성: { gods: ["정관", "편관"], positions: ["년지 午 정관"], count: 1 },
    자녀성: { gods: ["식신", "상관"], positions: ["시간 癸 상관"], count: 1 },
    부성: { gods: ["편재"], positions: [], count: 0, status: "부재" },
    모성: { gods: ["정인"], positions: ["시지 未 정인"], count: 1 },
  },
  daewoon: {
    list: [
      { age: "3~12", ganji: "庚辰", ten_god: "비견", rating: "주의", rating_ko: RATING_KO.주의 },
      { age: "13~22", ganji: "己卯", ten_god: "정인", rating: "유리", rating_ko: RATING_KO.유리 },
      { age: "23~32", ganji: "戊寅", ten_god: "편인", rating: "유리", rating_ko: RATING_KO.유리 },
      { age: "33~42", ganji: "丁丑", ten_god: "정관", rating: "보통", rating_ko: RATING_KO.보통 },
      { age: "43~52", ganji: "丙子", ten_god: "편관", rating: "유리", rating_ko: RATING_KO.유리 },
      { age: "53~62", ganji: "乙亥", ten_god: "정재", rating: "유리", rating_ko: RATING_KO.유리 },
      { age: "63~72", ganji: "甲戌", ten_god: "편재", rating: "유리", rating_ko: RATING_KO.유리 },
      { age: "73~82", ganji: "癸酉", ten_god: "상관", rating: "혼재", rating_ko: RATING_KO.혼재 },
      { age: "83~92", ganji: "壬申", ten_god: "식신", rating: "혼재", rating_ko: RATING_KO.혼재 },
      { age: "93~102", ganji: "辛未", ten_god: "겁재", rating: "주의", rating_ko: RATING_KO.주의 },
    ],
  },
  seun_10y: [
    {
      year: 2027,
      ganji: "丁未",
      ten_god_stem: "정관",
      ten_god_branch: "정인",
      relations: { hap: [], chung: [], hyeong: [], pa: [], hae: [], list: [] },
      rating: "보통",
      rating_ko: RATING_KO.보통,
      rating_basis: "x",
    },
    {
      year: 2028,
      ganji: "戊申",
      ten_god_stem: "편인",
      ten_god_branch: "비견",
      relations: { hap: [], chung: [], hyeong: [], pa: [], hae: [], list: [] },
      rating: "주의",
      rating_ko: RATING_KO.주의,
      rating_basis: "x",
    },
  ],
  wolun_2027: [
    ["辛丑", "신축", "소한", "2027-01-05", "23:10", "1월 5일 밤 소한부터 신축월이 시작됩니다."],
    ["壬寅", "임인", "입춘", "2027-02-04", "10:46", "이 달은 2월 4일 입춘부터 임인월이 시작됩니다."],
    ["癸卯", "계묘", "경칩", "2027-03-06", "04:40", "이 달은 3월 6일 경칩부터 계묘월이 시작됩니다."],
    ["甲辰", "갑진", "청명", "2027-04-05", "09:18", "이 달은 4월 5일 청명부터 갑진월이 시작됩니다."],
    ["乙巳", "을사", "입하", "2027-05-06", "02:25", "이 달은 5월 6일 입하부터 을사월이 시작됩니다."],
    ["丙午", "병오", "망종", "2027-06-06", "06:26", "이 달은 6월 6일 망종부터 병오월이 시작됩니다."],
    ["丁未", "정미", "소서", "2027-07-07", "16:37", "이 달은 7월 7일 소서부터 정미월이 시작됩니다."],
    ["戊申", "무신", "입추", "2027-08-08", "02:27", "이 달은 8월 8일 입추부터 무신월이 시작됩니다."],
    ["己酉", "기유", "백로", "2027-09-08", "05:28", "이 달은 9월 8일 백로부터 기유월이 시작됩니다."],
    ["庚戌", "경술", "한로", "2027-10-08", "21:17", "이 달은 10월 8일 한로부터 경술월이 시작됩니다."],
    ["辛亥", "신해", "입동", "2027-11-08", "00:39", "이 달은 11월 8일 입동부터 신해월이 시작됩니다."],
    ["壬子", "임자", "대설", "2027-12-07", "17:38", "이 달은 12월 7일 대설부터 임자월이 시작됩니다."],
  ].map(([ganji, ganji_ko, solar_term, solar_start, solar_start_hm, opening], i) => ({
    month: i + 1,
    solar_start,
    solar_start_hm,
    solar_term,
    ganji,
    ganji_ko,
    month_ko: `${ganji_ko}월`,
    opening,
    ten_god_stem: "식신",
    ten_god_branch: "편재",
    relations: { hap: [], chung: [], hyeong: [], pa: [], hae: [], list: [] },
    rating: "유리" as const,
    rating_ko: RATING_KO.유리,
    rating_basis: "x",
  })),
};

describe("parseChaptersArg", () => {
  it("파싱 1-4, 목록, 혼합", () => {
    expect(parseChaptersArg("1-4")).toEqual([1, 2, 3, 4]);
    expect(parseChaptersArg("1,3,5")).toEqual([1, 3, 5]);
    expect(parseChaptersArg("1-3,5")).toEqual([1, 2, 3, 5]);
  });
});

describe("chapter1 yongsin definitions", () => {
  it("1장 6번 본문 아래에 용신·희신·기신 뜻을 고정 삽입한다", () => {
    const body = `## 제1장. 나의 타고난 사주

### 5. 격국 분석
격국 본문입니다.

### 6. 용신·희신·기신 분석
용신은 목입니다.

### 7. 십성 분석
십성 본문입니다.
`;
    const out = injectChapter1YongsinDefinitions(body);
    expect(out).toContain("용신: 내 사주의 균형을 맞춰 주는 가장 필요한 기운");
    expect(out).toContain("희신: 용신을 도와주는 반가운 기운");
    expect(out).toContain("기신: 용신을 방해할 수 있어 지나치지 않게 다뤄야 하는 기운");
    expect(out.indexOf("용신은 목입니다.")).toBeLessThan(out.indexOf("용신: 내 사주의 균형을"));
    expect(out.indexOf("용신: 내 사주의 균형을")).toBeLessThan(out.indexOf("### 7."));
    expect(injectChapter1YongsinDefinitions(out).split("용신: 내 사주의 균형을").length - 1).toBe(1);
  });
});

describe("chapter14 preamble", () => {
  it("장 제목 바로 아래(1번 소제목 위)에 절기 안내 삽입", () => {
    const body = `## 제14장. t\n\n### 1. 1월 월운 (신축월)\n본문\n`;
    const out = injectChapter14Preamble(body);
    expect(CHAPTER14_JIEQI_PREAMBLE).toContain("계절이 바뀌는 날(절기)");
    expect(out).toContain(CHAPTER14_JIEQI_PREAMBLE);
    expect(out.indexOf(CHAPTER14_JIEQI_PREAMBLE)).toBeGreaterThan(out.indexOf("## 제14장"));
    expect(out.indexOf(CHAPTER14_JIEQI_PREAMBLE)).toBeLessThan(out.indexOf("### 1."));
    expect(injectChapter14Preamble(out)).toBe(out);

    const misplaced = `## 제14장. t\n\n### 1. 1월 월운 (신축월)\n${CHAPTER14_JIEQI_PREAMBLE}\n\n본문\n`;
    const fixed = injectChapter14Preamble(misplaced);
    expect(fixed.indexOf(CHAPTER14_JIEQI_PREAMBLE)).toBeLessThan(fixed.indexOf("### 1."));
    expect(fixed.split(CHAPTER14_JIEQI_PREAMBLE).length - 1).toBe(1);
  });
});

describe("sanitizeSajuForPrompt relations text_ko", () => {
  it("3~14장 시계열 relations는 text_ko 배열만", () => {
    const raw = {
      ...FIXTURE_SAJU,
      wolun_2027: [
        {
          ...FIXTURE_SAJU.wolun_2027[0],
          relations: {
            hap: ["일지:戌辰"],
            chung: ["일지:戌辰"],
            hyeong: [],
            pa: [],
            hae: [],
            list: [
              {
                type: "충",
                key: "일지:戌辰",
                text_ko: "이 달의 술토(戌)와 내 일지 진토(辰)가 충을 이룹니다",
              },
            ],
          },
        },
      ],
    };
    const ch14 = sanitizeSajuForPrompt(raw, 14) as {
      wolun_2027: { relations: unknown }[];
      relations: { list?: unknown; hap?: unknown };
    };
    expect(ch14.wolun_2027[0]?.relations).toEqual([
      "이 달의 술토(戌)와 내 일지 진토(辰)가 충을 이룹니다",
    ]);
    const ch14Dw = sanitizeSajuForPrompt(
      {
        ...FIXTURE_SAJU,
        daewoon: {
          list: [
            {
              age: "3~12",
              ganji: "庚辰",
              ten_god: "비견",
              rating: "주의",
              rating_ko: RATING_KO.주의,
              activates_ko: ["경쟁·동료"],
              activates_text_ko: ["동료와 비교되고 겨루는 일"],
            },
          ],
        },
      },
      3,
    ) as { daewoon: { list: Record<string, unknown>[] } };
    expect(ch14Dw.daewoon.list[0]?.activates_text_ko).toEqual(["동료와 비교되고 겨루는 일"]);
    expect(ch14Dw.daewoon.list[0]?.activates_ko).toBeUndefined();
    // 원국 relations는 유지
    expect(Array.isArray(ch14.relations.hap) || Array.isArray(ch14.relations.list)).toBe(true);

    const ch1 = sanitizeSajuForPrompt(raw, 1) as {
      pillars?: unknown;
      daewoon?: unknown;
      wolun_2027?: unknown;
    };
    // 사주팔자·시계열은 1장 프롬프트에서 제외 (화면/표·다른 장에서 처리)
    expect(ch1.pillars).toBeUndefined();
    expect(ch1.daewoon).toBeUndefined();
    expect(ch1.wolun_2027).toBeUndefined();
  });
});

describe("prompts load + fill", () => {
  it("system/template/chapters/evidence-map/glossary 로드", () => {
    const system = loadSystemPrompt(promptsDir);
    expect(system).toContain("절대 규칙");
    expect(system).toContain("소제목당 400~600자");
    expect(system).toContain("한자는 반드시 괄호 안에만 쓰고");
    expect(system).toContain("한자는 간지를 가리킬 때만 괄호로 병기한다");
    expect(system).toContain("영문·로마자 단어를 쓰지 않는다");
    expect(system).toContain("relations[].text_ko");
    expect(system).toContain("rating_ko 문구만 쓴다");
    expect(system).toContain("'삼형'이라는 말은 relations[].text_ko에 있을 때만 쓴다");
    expect(system).toContain("activates_ko 활용");
    expect(system).toContain("activates_text_ko와 rating_why_ko는 그대로 읽지 말고");
    expect(system).toContain("연주·연지 금지");
    expect(system).toContain("하반기에 몰려 있다");
    expect(loadChapterTemplate(promptsDir)).toContain("[소제목별 우선 근거 — 장별 렌즈]");
    expect(loadChaptersMeta(promptsDir)).toHaveLength(15);
    expect(loadGlossary(promptsDir)).toContain("사주 용어 쉽게 보기");
    const map = loadEvidenceMapFromPrompts(promptsDir);
    expect(map["3"]?.mode).toBe("daewoon_age_subsections");
    expect(map["14"]?.require_timeseries).toBe(true);
  });

  it("템플릿 치환 — 장별 렌즈 근거 주입", () => {
    const template = loadChapterTemplate(promptsDir);
    const map = loadEvidenceMap(promptsDir);
    const meta = loadChaptersMeta(promptsDir)[0]!;
    const filled = fillChapterTemplate(template, {
      meta,
      sajuJson: JSON.stringify(FIXTURE_SAJU),
      saju: FIXTURE_SAJU,
      evidenceMap: map,
      user: { gender: "여", birth: "1990-05-15", age: "35" },
      ledger: [],
    });
    expect(filled).toContain("렌즈:");
    expect(filled).toContain("장별 렌즈");
    expect(filled).not.toContain("{{소제목별 우선 근거}}");

    const ch3 = loadChaptersMeta(promptsDir)[2]!;
    const filled3 = fillChapterTemplate(template, {
      meta: ch3,
      sajuJson: "{}",
      saju: FIXTURE_SAJU,
      evidenceMap: map,
      user: { gender: "여", birth: "1990-05-15", age: "35" },
      ledger: [],
    });
    expect(filled3).toContain("庚辰");
    expect(filled3).toContain("초년운");
    expect(filled3).toContain("원국 묶음 순환 금지");

    expect(
      accumulateEvidenceCounts([
        {
          chapter: 1,
          key_claims: [],
          used_metaphors: [],
          used_examples: [],
          used_evidence: ["화개", "용신 목"],
          referenced_to_other_chapters: [],
        },
      ]),
    ).toEqual({ 화개: 1, "용신 목": 1 });
  });

  it("13장 4번 소제목·상태별 서술 전제", () => {
    const base = [
      "2027년 재물운과 금전 흐름",
      "2027년 직업운과 사업운",
      "2027년 이직·취업·승진운",
      "2027년 연애운과 새로운 인연",
      "2027년 결혼운과 배우자운",
    ];
    expect(adaptSubsectionsForRelationship(13, base, "coupled")[3]).toBe(
      "2027년 연애운과 현재 인연",
    );
    expect(adaptSubsectionsForRelationship(13, base, "married")[3]).toBe(
      "2027년 연애운과 부부 관계",
    );
    expect(adaptSubsectionsForRelationship(13, base, "solo")[3]).toBe(
      "2027년 연애운과 새로운 인연",
    );

    const template = loadChapterTemplate(promptsDir);
    const meta = loadChaptersMeta(promptsDir).find((c) => c.chapter === 13)!;
    const filledCoupled = fillChapterTemplate(template, {
      meta,
      sajuJson: "{}",
      saju: FIXTURE_SAJU,
      evidenceMap: loadEvidenceMap(promptsDir),
      user: {
        gender: "여",
        birth: "1990-05-15",
        age: "35",
        relationshipStatus: "coupled",
        relationshipLabel: "연애",
      },
      ledger: [],
    });
    expect(filledCoupled).toContain("4. 2027년 연애운과 현재 인연");
    expect(filledCoupled).toContain("전제: 지금 연애 중이다");
    expect(filledCoupled).not.toMatch(/4\. 2027년 연애운과 새로운 인연/);

    const filledSolo = fillChapterTemplate(template, {
      meta,
      sajuJson: "{}",
      saju: FIXTURE_SAJU,
      evidenceMap: loadEvidenceMap(promptsDir),
      user: {
        gender: "여",
        birth: "1990-05-15",
        age: "35",
        relationshipStatus: "solo",
        relationshipLabel: "솔로",
      },
      ledger: [],
    });
    expect(filledSolo).toContain("4. 2027년 연애운과 새로운 인연");
    expect(filledSolo).toContain("전제: 지금은 솔로(혼자)이다");
    expect(filledSolo).toContain("새로운 인연·만남의 시기");
  });
});

describe("evidence lens", () => {
  it("3장 나이대 대운 · 7장 소제목 근거 · 14장 월운", () => {
    const map = loadEvidenceMap(promptsDir);
    const chapters = loadChaptersMeta(promptsDir);
    const text3 = formatEvidenceAssignment(chapters[2]!, FIXTURE_SAJU, map);
    expect(text3).toContain("3. 초년운");
    expect(text3).toContain("庚辰");
    expect(text3).toContain("rating_ko");
    expect(text3).toContain("평생 곡선을 2~3문장");
    expect(text3).not.toMatch(/월지 巳, 화개, 용신 목/);

    const text7 = formatEvidenceAssignment(chapters[6]!, FIXTURE_SAJU, map);
    expect(text7).toContain("소제목별 근거");
    expect(text7).toContain("관살혼잡 반복 금지");
    expect(text7).toContain("1. ");
    expect(text7).toContain("관살혼잡");
    expect(text7).toContain("6. ");
    expect(text7).toContain("배우자궁");
    expect(text7).toContain("7. ");
    expect(text7).toContain("배우자성만");
    expect(text7).toContain("4. ");
    expect(text7).toContain("상관견관");

    const text14 = formatEvidenceAssignment(chapters[13]!, FIXTURE_SAJU, map);
    expect(text14).toContain("辛丑");
    expect(text14).toContain("壬子");
    expect(text14).toContain("opening");
    expect(text14).toContain("신축월");
    expect(text14).not.toContain("癸丑");
    expect(chapters[13]!.subsections[0]).toBe("1월 월운 (신축월)");
    expect(chapters[13]!.subsections[11]).toBe("12월 월운 (임자월)");
  });

  it("시계열 미인용 검증", () => {
    const map = loadEvidenceMap(promptsDir);
    const ch3 = loadChaptersMeta(promptsDir)[2]!;
    const bodyMissing = `## 제3장. t
${ch3.subsections.map((t, i) => `### ${i + 1}. ${t}\n내용만`).join("\n\n")}
`;
    const miss = findMissingTimeseriesCitations(bodyMissing, ch3, FIXTURE_SAJU, map);
    expect(miss.some((m) => m.expected === "庚辰")).toBe(true);

    const bodyOkParts = ch3.subsections.map((t, i) => {
      const n = i + 1;
      const idx = map["3"]?.subsection_daewoon_index?.[String(n)];
      const ganji =
        idx !== undefined
          ? String(FIXTURE_SAJU.daewoon.list[idx]?.ganji ?? "")
          : "";
      return `### ${n}. ${t}\n${ganji || "개요"} 흐름`;
    });
    const bodyOk = `## 제3장. t\n\n${bodyOkParts.join("\n\n")}\n`;
    expect(findMissingTimeseriesCitations(bodyOk, ch3, FIXTURE_SAJU, map)).toEqual([]);

    const ch14 = loadChaptersMeta(promptsDir)[13]!;
    const body14bad = `## 제14장. t
${ch14.subsections.map((t, i) => `### ${i + 1}. ${t}\n그냥 설명`).join("\n\n")}
`;
    expect(
      findMissingTimeseriesCitations(body14bad, ch14, FIXTURE_SAJU, map)[0]?.expected,
    ).toBe("신축월");
  });
});

describe("parseChapterResponse / validateSubsections", () => {
  it("본문과 ledger JSON 분리, 소제목·금지어·문자·한자·영문·면책 검증", () => {
    const body = `## 제1장. 나의 타고난 사주

### 1. 사주팔자와 원국 구성
본문1

### 2. 일간과 일주의 특성
본문2
`;
    const text =
      body +
      `\n\`\`\`json
{
  "chapter": 1,
  "key_claims": ["주장1"],
  "used_metaphors": ["비유1"],
  "used_examples": ["예시1"],
  "used_evidence": ["월지 巳 편관", "화개"],
  "referenced_to_other_chapters": []
}
\`\`\`
`;
    const parsed = parseChapterResponse(text, 1);
    expect(parsed.ledger.used_evidence).toEqual(["월지 巳 편관", "화개"]);
    expect(validateSubsections(parsed.body, ["사주팔자와 원국 구성", "일간과 일주의 특성"], 1).ok).toBe(
      true,
    );
    expect(findBannedPhrases("데이터상 잡혀 있어")).toEqual(
      expect.arrayContaining(["데이터", "잡혀"]),
    );
    expect(findBannedPhrases("핵심 한 줄로 말하면 당신")).toEqual(
      expect.arrayContaining(["핵심 한 줄", "당신"]),
    );
    expect(
      findBannedPhrases('"내 년지 오화(午)와 내 시지 미토(未)가 합을 이룹니다"라고'),
    ).toEqual(expect.arrayContaining([expect.stringContaining("따옴표인용")]));
    expect(findForeignChars("이상 नमस्ते")).toContain("न");
    expect(findHanjaOutsideParens("경금(庚)과 사화")).toEqual([]);
    expect(findHanjaOutsideParens("월지 巳 편관")).toContain("巳");
    expect(findLatinRuns("year-hour 합")).toEqual(expect.arrayContaining(["year", "hour"]));
    expect(findLatinRuns("한글만")).toEqual([]);
    expect(findDisclaimerPhrases("참고용이며 전문가 상담")).toEqual(
      expect.arrayContaining(["참고용", "전문가 상담"]),
    );
    expect(substituteSoftBanned("값이 잡혀 있어 보입니다")).toContain("자리해 있어");
    expect(findRatingNameLeaks("혼재 구간과 주의 흐름")).toEqual(
      expect.arrayContaining(["혼재", "주의 흐름"]),
    );
    expect(findElementNumberLeaks("금 33점과 목 4개")).toEqual(
      expect.arrayContaining(["금 33점", "목 4개"]),
    );
    expect(findElementNumberLeaks("화 30세와 화 30~40")).toEqual([]);
    expect(findBannedPhrases("십성이 고르게 있다")).toContain("고르게");
    expect(findBannedPhrases("성격이 고르게 드러난다")).not.toContain("고르게");
    expect(findBadPositionNotation("연지와 시간의 관대")).toEqual(
      expect.arrayContaining(["연지", "시간의 관대"]),
    );
    expect(findBadPositionNotation("년지 경오(庚午)")).toContain("년지 경오(庚午)");
    expect(findBadPositionNotation("년주 경오(庚午)와 시지의 관대")).toEqual([]);
    expect(findInventedRelations("일지 술진 충이 있습니다", FIXTURE_SAJU)).toEqual(
      expect.arrayContaining(["술진 충"]),
    );
    expect(findInventedRelations("오미 합이 있습니다", FIXTURE_SAJU)).toEqual([]);
    expect(evidenceMaxForKey(7, "관살혼잡")).toBe(6);
    expect(evidenceMaxForKey(5, "무재")).toBe(6);
    expect(evidenceMaxForKey(4, "재성 부재")).toBe(6);
    expect(evidenceMaxForKey(4, "상관견관")).toBe(6);
    expect(evidenceMaxForKey(14, "壬寅")).toBe(6);
    expect(evidenceMaxForKey(2, "화개")).toBe(3);
  });
});

describe("generateSajuReport (mock fetch)", () => {
  it("1-2장 순차 + 렌즈 주입 + 금지어 재시도", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "saju-report-"));
    const metas = loadChaptersMeta(promptsDir);
    const byChapter = new Map(metas.map((m) => [m.chapter, m]));

    function fakeBody(meta: ChapterMeta) {
      const sections = meta.subsections
        .map((title, i) => `### ${i + 1}. ${title}\n내용 ${meta.chapter}-${i + 1}`)
        .join("\n\n");
      return `## 제${meta.chapter}장. ${meta.title}\n\n${sections}`;
    }

    const result = await generateSajuReport({
      saju: FIXTURE_SAJU,
      user: { gender: "여", birth: "1990-05-15", age: "35" },
      chapters: [1, 2, 15],
      promptsDir,
      outDir: tmp,
      model: "mock",
      fetchChapter: async ({ user }) => {
        const m = user.match(/제(\d+)장/);
        const n = Number(m?.[1]);
        if (n === 1) {
          expect(user).toContain("렌즈:");
          expect(user).toContain("장별 렌즈");
        }
        const meta = byChapter.get(n)!;
        const text = `${fakeBody(meta)}

\`\`\`json
{
  "chapter": ${n},
  "key_claims": ["주장-장${n}"],
  "used_metaphors": [],
  "used_examples": [],
  "used_evidence": ["월지 巳 편관"],
  "referenced_to_other_chapters": []
}
\`\`\`
`;
        return { text, usage: { inputTokens: 10 * n, outputTokens: 20 * n } };
      },
    });
    expect(result.ledger).toHaveLength(2);
    const report = fs.readFileSync(result.reportFile, "utf8");
    expect(report).toContain("제1장");
    expect(report).toContain(REPORT_DISCLAIMER.trim().slice(0, 20));
    expect(report.indexOf("제1장")).toBeLessThan(report.indexOf("# 사주 용어 쉽게 보기"));
    expect(report.trimEnd().endsWith("보기") || report.includes("# 사주 용어 쉽게 보기")).toBe(true);
    const glossaryAt = report.lastIndexOf("# 사주 용어 쉽게 보기");
    expect(glossaryAt).toBeGreaterThan(report.indexOf(REPORT_DISCLAIMER.trim().slice(0, 20)));

    const tmp2 = fs.mkdtempSync(path.join(os.tmpdir(), "saju-report-retry-"));
    let attempts = 0;
    await generateSajuReport({
      saju: FIXTURE_SAJU,
      user: { gender: "남", birth: "1988-01-01", age: "37" },
      chapters: [1],
      promptsDir,
      outDir: tmp2,
      model: "mock",
      maxAttempts: 3,
      fetchChapter: async ({ user }) => {
        attempts += 1;
        const meta = byChapter.get(1)!;
        if (attempts === 2) expect(user).toContain("다음 표현 사용 금지");
        const body =
          attempts === 1
            ? `${fakeBody(meta)}\n이 값은 잡혀 있어 보입니다.`
            : fakeBody(meta);
        return {
          text: `${body}

\`\`\`json
{ "chapter": 1, "key_claims": [], "used_metaphors": [], "used_examples": [], "used_evidence": [], "referenced_to_other_chapters": [] }
\`\`\`
`,
          usage: { inputTokens: 1, outputTokens: 1 },
        };
      },
    });
    expect(attempts).toBe(2);

    // 최종 시도 금지어만 → 코드 치환 채택
    const tmpSoft = fs.mkdtempSync(path.join(os.tmpdir(), "saju-report-soft-"));
    const softResult = await generateSajuReport({
      saju: FIXTURE_SAJU,
      user: { gender: "여", birth: "1990-05-15", age: "35" },
      chapters: [1],
      promptsDir,
      outDir: tmpSoft,
      model: "mock",
      maxAttempts: 1,
      fetchChapter: async () => {
        const meta = byChapter.get(1)!;
        return {
          text: `${fakeBody(meta)}\n이 값은 잡혀 있어 보입니다.

\`\`\`json
{ "chapter": 1, "key_claims": [], "used_metaphors": [], "used_examples": [], "used_evidence": [], "referenced_to_other_chapters": [] }
\`\`\`
`,
          usage: { inputTokens: 1, outputTokens: 1 },
        };
      },
    });
    expect(fs.readFileSync(path.join(tmpSoft, "chapters", "1.md"), "utf8")).toContain("자리해 있어");
    expect(softResult.logs[0]?.violations ?? []).not.toContain("banned");

    // 14장 시계열 미인용 → 재시도 (영문 없는 본문)
    const tmp3 = fs.mkdtempSync(path.join(os.tmpdir(), "saju-report-ts-"));
    let attempts14 = 0;
    await generateSajuReport({
      saju: FIXTURE_SAJU,
      user: { gender: "여", birth: "1990-05-15", age: "35" },
      chapters: [14],
      promptsDir,
      outDir: tmp3,
      model: "mock",
      maxAttempts: 3,
      fetchChapter: async ({ user }) => {
        attempts14 += 1;
        const meta = byChapter.get(14)!;
        if (attempts14 === 2) {
          expect(user).toContain("시계열 근거");
        }
        const sections = meta.subsections
          .map((title, i) => {
            const w = FIXTURE_SAJU.wolun_2027[i]!;
            const body =
              attempts14 === 1
                ? "그냥 설명"
                : `${w.opening} 간지(${w.ganji}) ${w.month_ko} 월운 설명`;
            return `### ${i + 1}. ${title}\n${body}`;
          })
          .join("\n\n");
        return {
          text: `## 제14장. ${meta.title}\n\n${sections}

\`\`\`json
{ "chapter": 14, "key_claims": [], "used_metaphors": [], "used_examples": [], "used_evidence": [], "referenced_to_other_chapters": [] }
\`\`\`
`,
          usage: { inputTokens: 1, outputTokens: 1 },
        };
      },
    });
    expect(attempts14).toBe(2);
    expect(fs.readFileSync(path.join(tmp3, "chapters", "14.md"), "utf8")).toContain(
      "계절이 바뀌는 날(절기)",
    );

    // 재시도 초과 시 최소 위반본 채택
    const tmp4 = fs.mkdtempSync(path.join(os.tmpdir(), "saju-report-adopt-"));
    let attemptsAdopt = 0;
    const adoptResult = await generateSajuReport({
      saju: FIXTURE_SAJU,
      user: { gender: "여", birth: "1990-05-15", age: "35" },
      chapters: [2],
      promptsDir,
      outDir: tmp4,
      model: "mock",
      maxAttempts: 3,
      fetchChapter: async () => {
        attemptsAdopt += 1;
        const meta = byChapter.get(2)!;
        // 모두 괄호 밖 오행 한자 위반(코드로 못 고침)이지만 시도3은 위반 1개만. (면책·괄호 밖 간지 한자는 코드가 먼저 고친다)
        const extra = attemptsAdopt < 3 ? "木火土金水" : "木";
        return {
          text: `${fakeBody(meta)}\n${extra}

\`\`\`json
{ "chapter": 2, "key_claims": [], "used_metaphors": [], "used_examples": [], "used_evidence": [], "referenced_to_other_chapters": [] }
\`\`\`
`,
          usage: { inputTokens: 1, outputTokens: 1 },
        };
      },
    });
    expect(attemptsAdopt).toBe(3);
    expect(adoptResult.logs.some((l) => l.adoptedDespiteViolations)).toBe(true);
    expect(fs.readFileSync(path.join(tmp4, "chapters", "2.md"), "utf8")).toContain("木");

    // --parallel: 1·2장 동시 그룹, progress.json 기록
    const tmpP = fs.mkdtempSync(path.join(os.tmpdir(), "saju-report-par-"));
    const par = await generateSajuReport({
      saju: FIXTURE_SAJU,
      user: { gender: "여", birth: "1990-05-15", age: "35" },
      chapters: [1, 2],
      promptsDir,
      outDir: tmpP,
      model: "mock",
      parallel: true,
      fetchChapter: async ({ user }) => {
        const n = Number(user.match(/제(\d+)장/)?.[1]);
        const meta = byChapter.get(n)!;
        return {
          text: `${fakeBody(meta)}

\`\`\`json
{ "chapter": ${n}, "key_claims": [], "used_metaphors": [], "used_examples": [], "used_evidence": [], "referenced_to_other_chapters": [] }
\`\`\`
`,
          usage: { inputTokens: 1, outputTokens: 1 },
        };
      },
    });
    expect(par.logs.every((l) => l.model === "mock")).toBe(true);
    expect(fs.existsSync(path.join(tmpP, "progress.json"))).toBe(true);
    const progress = JSON.parse(fs.readFileSync(path.join(tmpP, "progress.json"), "utf8")) as {
      chapters: { chapter: number; status: string }[];
    };
    expect(progress.chapters.filter((c) => c.status === "ok").map((c) => c.chapter).sort()).toEqual([
      1, 2,
    ]);
  });
});
