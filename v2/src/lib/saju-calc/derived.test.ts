import { describe, expect, it } from "vitest";
import { calculateSajuCalc } from "./calculateSajuCalc";
import {
  buildGanjiKo,
  buildLiuqin,
  buildSpecialPatterns,
  buildWolun2027,
  wolunAtDate,
} from "./derived";
import { buildRelations, type RelationPillar } from "./relations";

const fixture = () =>
  calculateSajuCalc({
    gender: "female",
    calendarType: "solar",
    year: 1990,
    month: 5,
    day: 15,
    hour: 14,
    minute: 30,
    longitude: 126.978,
    dayBoundary: "joja",
  });

describe("ganji_ko / palaces / liuqin / patterns", () => {
  it("ganji_ko 갑~해 매핑", () => {
    const m = buildGanjiKo();
    expect(m.stems["甲"]).toBe("갑");
    expect(m.stems["癸"]).toBe("계");
    expect(m.branches["子"]).toBe("자");
    expect(m.branches["亥"]).toBe("해");
  });

  it("庚午辛巳庚辰癸未 여명: 궁위·육친·특수구조", () => {
    const r = fixture();
    expect(r.pillars).toEqual({ year: "庚午", month: "辛巳", day: "庚辰", hour: "癸未" });

    expect(r.palaces.year).toMatchObject({
      role: "조상·초년·바깥 환경",
      ganji: "庚午",
      stem_ten_god: "비견",
      branch_ten_god: "정관",
    });
    expect(r.palaces.month.ganji).toBe("辛巳");
    expect(r.palaces.spouse).toMatchObject({ role: "배우자궁", ganji: "辰", ten_god: "편인" });
    expect(r.palaces.hour).toMatchObject({ ganji: "癸未" });

    // 여성: 배우자성=관, 자녀성=식상
    expect(r.liuqin.배우자성.gods).toEqual(["정관", "편관"]);
    expect(r.liuqin.배우자성.count).toBeGreaterThan(0);
    expect(r.liuqin.배우자성.status).toBeUndefined();
    expect(r.liuqin.자녀성.gods).toEqual(["식신", "상관"]);
    expect(r.liuqin.부성.gods).toEqual(["편재"]);
    expect(r.liuqin.모성.gods).toEqual(["정인"]);

    // 정관+편관 → 관살혼잡, 상관+관 → 상관견관, 재성 0 → 무재, 식신 0
    const names = r.special_patterns.map((p) => p.name);
    expect(names).toEqual(expect.arrayContaining(["관살혼잡", "상관견관", "무재", "식신 부재"]));
    expect(r.special_patterns.find((p) => p.name === "방합")?.basis).toMatch(/巳午未.*화/);
  });

  it("남성 육친 배우자성=재", () => {
    const natal: RelationPillar[] = [
      { position: "year", stem: "경", branch: "오" },
      { position: "month", stem: "신", branch: "사" },
      { position: "day", stem: "경", branch: "진" },
      { position: "hour", stem: "계", branch: "미" },
    ];
    const l = buildLiuqin("male", natal, "경");
    expect(l.배우자성.gods).toEqual(["정재", "편재"]);
    expect(l.자녀성.gods).toEqual(["정관", "편관"]);
  });
});

describe("삼형 text_ko", () => {
  it("세 글자=삼형, 두 글자=형(삼형의 일부), 자묘·자형=형만", () => {
    const full = buildRelations([
      { position: "year", stem: "갑", branch: "인" },
      { position: "month", stem: "을", branch: "사" },
      { position: "day", stem: "병", branch: "신" },
      { position: "hour", stem: "정", branch: "자" },
    ]);
    const three = full.list.find((x) => x.key.startsWith("삼형:"));
    expect(three?.text_ko).toContain("삼형을 이룹니다");
    expect(three?.text_ko).not.toContain("형(삼형의 일부)");

    const partial = buildRelations([
      { position: "year", stem: "갑", branch: "인" },
      { position: "month", stem: "을", branch: "사" },
      { position: "day", stem: "병", branch: "자" },
      { position: "hour", stem: "정", branch: "오" },
    ]);
    const part = partial.list.find((x) => x.key.startsWith("삼형:"));
    expect(part?.text_ko).toContain("형(삼형의 일부)을 이룹니다");
    expect(part?.text_ko).not.toMatch(/삼형을 이룹니다/);

    const jamo = buildRelations([
      { position: "year", stem: "갑", branch: "자" },
      { position: "month", stem: "을", branch: "묘" },
      { position: "day", stem: "병", branch: "인" },
      { position: "hour", stem: "정", branch: "사" },
    ]);
    const jm = jamo.list.filter((x) => x.type === "형" && x.key.includes("子卯"));
    expect(jm.length).toBeGreaterThan(0);
    expect(jm.every((x) => x.text_ko.includes("형을 이룹니다") && !x.text_ko.includes("삼형"))).toBe(
      true,
    );

    const self = buildRelations([
      { position: "year", stem: "갑", branch: "진" },
      { position: "month", stem: "을", branch: "진" },
      { position: "day", stem: "병", branch: "인" },
      { position: "hour", stem: "정", branch: "사" },
    ]);
    const selfHy = self.list.filter((x) => x.type === "형" && !x.key.startsWith("삼형:"));
    expect(selfHy.some((x) => x.text_ko.includes("형을 이룹니다") && !x.text_ko.includes("삼형"))).toBe(
      true,
    );
  });
});

describe("seun / wolun", () => {
  it("세운 2027~2036 + rating_ko, 월운 text_ko", () => {
    const r = fixture();
    expect(r.seun_10y.map((s) => s.year)).toEqual([
      2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034, 2035, 2036,
    ]);
    expect(r.seun_10y[0]?.ganji).toBe("丁未");
    expect(r.seun_10y[0]?.ten_god_stem).toBeTruthy();
    expect(r.seun_10y[0]?.rating_basis).toContain("천간");
    expect(r.seun_10y[0]?.rating_ko).toMatch(/시기$/);
    expect(r.daewoon.list[0]?.rating_ko).toMatch(/시기$/);

    expect(r.wolun_2027[0]).toMatchObject({
      month: 1,
      ganji: "辛丑",
      ganji_ko: "신축",
      month_ko: "신축월",
      solar_term: "소한",
      solar_start: "2027-01-05",
    });
    expect(r.wolun_2027[0]?.solar_start_hm).toMatch(/^\d{2}:\d{2}$/);
    expect(r.wolun_2027[0]?.opening).toBe("1월 5일 밤 소한부터 신축월이 시작됩니다.");
    expect(Array.isArray(r.wolun_2027[0]?.activates_text_ko)).toBe(true);
    expect(r.wolun_2027[0]!.activates_text_ko.length).toBeGreaterThan(0);
    expect(r.daewoon.list[0]?.rating_why_ko).toBeTruthy();
    expect(Array.isArray(r.daewoon.list[0]?.activates_text_ko)).toBe(true);
    expect(r.seun_10y[0]?.activates_text_ko?.length).toBeGreaterThan(0);
    expect(r.wolun_2027[1]).toMatchObject({
      month: 2,
      ganji: "壬寅",
      month_ko: "임인월",
      solar_term: "입춘",
      solar_start: "2027-02-04",
    });
    expect(r.wolun_2027[1]?.opening).toBe("이 달은 2월 4일 입춘부터 임인월이 시작됩니다.");
    expect(r.wolun_2027[11]?.ganji).toBe("壬子");
    expect(r.wolun_2027.map((w) => w.ganji)).not.toContain("癸丑");
    expect(["유리", "주의", "보통", "혼재"]).toContain(r.wolun_2027[0]!.rating);
    expect(r.wolun_2027[0]?.rating_ko).toMatch(/시기$/);
    expect(Array.isArray(r.wolun_2027[0]?.relations.list)).toBe(true);

    // 술월(10=庚戌) vs 일지 辰 → 충 text_ko
    const xu = r.wolun_2027.find((w) => w.ganji.endsWith("戌"));
    const chung = xu?.relations.list.find((x) => x.type === "충" && x.text_ko.includes("일지"));
    expect(chung?.text_ko).toMatch(/^이 달의 술토\(戌\)와 내 일지 진토\(辰\)가 충을 이룹니다$/);

    // 원국 午未 합
    const hap = r.relations.list.find((x) => x.type === "합" && x.key.includes("午未"));
    expect(hap?.text_ko).toMatch(/^내 년지 오화\(午\)와 내 시지 미토\(未\)가 합을 이룹니다$/);

    expect(wolunAtDate(r.wolun_2027, "2027-01-20")?.ganji_ko).toBe("신축");
    expect(wolunAtDate(r.wolun_2027, "2027-02-20")?.ganji_ko).toBe("임인");
    expect(wolunAtDate(r.wolun_2027, "2027-12-20")?.ganji_ko).toBe("임자");
  });

  it("buildWolun2027 직접: 양력 1~12·신축~임자", () => {
    const natal: RelationPillar[] = [
      { position: "year", stem: "경", branch: "오" },
      { position: "month", stem: "신", branch: "사" },
      { position: "day", stem: "경", branch: "진" },
      { position: "hour", stem: "계", branch: "미" },
    ];
    const yong = { yongsin: "목", huisin: "수", gisin: "금" };
    const w = buildWolun2027("경", natal, yong, "female");
    expect(w).toHaveLength(12);
    expect(w[0]?.ganji).toBe("辛丑");
    expect(w.map((x) => x.ganji)).toEqual([
      "辛丑",
      "壬寅",
      "癸卯",
      "甲辰",
      "乙巳",
      "丙午",
      "丁未",
      "戊申",
      "己酉",
      "庚戌",
      "辛亥",
      "壬子",
    ]);
    expect(w.map((x) => x.month_ko)).toEqual([
      "신축월",
      "임인월",
      "계묘월",
      "갑진월",
      "을사월",
      "병오월",
      "정미월",
      "무신월",
      "기유월",
      "경술월",
      "신해월",
      "임자월",
    ]);
  });

  it("방합·삼합 판정 문자열", () => {
    const natal: RelationPillar[] = [
      { position: "year", stem: "갑", branch: "사" },
      { position: "month", stem: "을", branch: "오" },
      { position: "day", stem: "병", branch: "미" },
    ];
    const counts = {
      비견: 0,
      겁재: 0,
      식신: 0,
      상관: 0,
      편재: 0,
      정재: 0,
      편관: 0,
      정관: 0,
      편인: 0,
      정인: 0,
    };
    const p = buildSpecialPatterns(natal, counts);
    expect(p.some((x) => x.name === "방합" && x.basis.includes("巳午未"))).toBe(true);
  });
});
