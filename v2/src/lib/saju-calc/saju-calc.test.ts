import { describe, expect, it } from "vitest";
import { calculateFourPillars } from "manseryeok";
import { calculateSaju as calculateWithSsaju } from "ssaju";
import { calculateSajuCalc } from "./calculateSajuCalc";
import { assertSajuCalcSchema } from "./schema";
import type { SajuCalcInput } from "./types";

/**
 * 절입 경계: ssaju 근사식은 KASI 대비 최대 ±12분, 레거시 시계 구간은 더 벌어질 수 있다.
 * 연·월주 교차검증은 경계가 아닌 케이스만 엄격 비교한다.
 */
const SOLAR_TERM_EDGE_NOTE =
  "ssaju 절입 근사 ±15분 내외 / 1948–51·1954–61 레거시 시계는 연·월주 불일치 허용";

type Fixture = SajuCalcInput & {
  id: string;
  expectedPillars: { year: string; month: string; day: string; hour: string };
};

const FIXTURES: Fixture[] = [
  {
    id: "1990-05-15-female-joja",
    gender: "female",
    calendarType: "solar",
    year: 1990,
    month: 5,
    day: 15,
    hour: 14,
    minute: 30,
    longitude: 126.978,
    dayBoundary: "joja",
    expectedPillars: { year: "庚午", month: "辛巳", day: "庚辰", hour: "癸未" },
  },
  {
    id: "1988-08-08-male-joja",
    gender: "male",
    calendarType: "solar",
    year: 1988,
    month: 8,
    day: 8,
    hour: 8,
    minute: 0,
    longitude: 126.978,
    dayBoundary: "joja",
    expectedPillars: { year: "戊辰", month: "庚申", day: "乙未", hour: "己卯" },
  },
  {
    // 벽시계 00:00 → 진태양시 전날 23:25. 조자시면 일주·시주천간 모두 다음날(戊午·壬子)
    id: "2000-01-01-female-joja",
    gender: "female",
    calendarType: "solar",
    year: 2000,
    month: 1,
    day: 1,
    hour: 0,
    minute: 0,
    longitude: 126.978,
    dayBoundary: "joja",
    expectedPillars: { year: "己卯", month: "丙子", day: "戊午", hour: "壬子" },
  },
  {
    id: "1995-12-25-male-yaja",
    gender: "male",
    calendarType: "solar",
    year: 1995,
    month: 12,
    day: 25,
    hour: 23,
    minute: 30,
    longitude: 126.978,
    dayBoundary: "yaja",
    expectedPillars: { year: "乙亥", month: "戊子", day: "庚寅", hour: "丁亥" },
  },
  {
    id: "1975-03-21-female-joja",
    gender: "female",
    calendarType: "solar",
    year: 1975,
    month: 3,
    day: 21,
    hour: 10,
    minute: 15,
    longitude: 126.978,
    dayBoundary: "joja",
    expectedPillars: { year: "乙卯", month: "己卯", day: "丙寅", hour: "癸巳" },
  },
];

function manseryeokGolden(f: Fixture) {
  const r = calculateFourPillars({
    year: f.year,
    month: f.month,
    day: f.day,
    hour: f.hour!,
    minute: f.minute!,
    isLunar: false,
    gender: f.gender,
    dayBoundary: f.dayBoundary === "yaja" ? "splitJasi" : "jasi",
    trueSolarTime: {
      longitude: f.longitude ?? 126.978,
      applyEquationOfTime: f.useEquationOfTime ?? false,
      applyHistoricalDst: true,
    },
  });
  return {
    year: r.yearHanja,
    month: r.monthHanja,
    day: r.dayHanja,
    hour: r.hourHanja,
  };
}

/**
 * 자시(23:00~23:59) 관법 테스트.
 * 시각은 진태양시 보정 *후* 기준(경도만, useEquationOfTime=false).
 * - 보정 후 1999-12-31 23:28 ← 벽시계 2000-01-01 00:01
 * - 보정 후 1995-12-25 23:17 ← 벽시계 1995-12-25 23:50
 */
const JASI_FIXTURES: Fixture[] = [
  {
    id: "apparent-1999-12-31-23:28-joja",
    gender: "female",
    calendarType: "solar",
    year: 2000,
    month: 1,
    day: 1,
    hour: 0,
    minute: 1,
    longitude: 126.978,
    dayBoundary: "joja",
    expectedPillars: { year: "己卯", month: "丙子", day: "戊午", hour: "壬子" },
  },
  {
    id: "apparent-1999-12-31-23:28-yaja",
    gender: "female",
    calendarType: "solar",
    year: 2000,
    month: 1,
    day: 1,
    hour: 0,
    minute: 1,
    longitude: 126.978,
    dayBoundary: "yaja",
    expectedPillars: { year: "己卯", month: "丙子", day: "丁巳", hour: "壬子" },
  },
  {
    id: "apparent-1995-12-25-23:17-joja",
    gender: "male",
    calendarType: "solar",
    year: 1995,
    month: 12,
    day: 25,
    hour: 23,
    minute: 50,
    longitude: 126.978,
    dayBoundary: "joja",
    expectedPillars: { year: "乙亥", month: "戊子", day: "辛卯", hour: "戊子" },
  },
  {
    id: "apparent-1995-12-25-23:17-yaja",
    gender: "male",
    calendarType: "solar",
    year: 1995,
    month: 12,
    day: 25,
    hour: 23,
    minute: 50,
    longitude: 126.978,
    dayBoundary: "yaja",
    expectedPillars: { year: "乙亥", month: "戊子", day: "庚寅", hour: "戊子" },
  },
];

describe("calculateSajuCalc", () => {
  for (const fixture of FIXTURES) {
    it(`${fixture.id}: pillars match manseryeok golden`, () => {
      const result = calculateSajuCalc(fixture);
      const golden = manseryeokGolden(fixture);
      expect(golden).toEqual(fixture.expectedPillars);
      expect(result.pillars).toEqual(fixture.expectedPillars);
      expect(result.flags.no_hour).toBe(false);
      expect(result.day_master).toBe(fixture.expectedPillars.day[0]);
    });
  }

  for (const fixture of JASI_FIXTURES) {
    it(`${fixture.id}: late-zi day/hour per joja·yaja`, () => {
      const result = calculateSajuCalc(fixture);
      expect(result.pillars.day).toBe(fixture.expectedPillars.day);
      expect(result.pillars.hour).toBe(fixture.expectedPillars.hour);
      expect(result.pillars).toEqual(fixture.expectedPillars);
      expect(result.day_master).toBe(fixture.expectedPillars.day[0]);
    });
  }

  it("cross-check day/year pillars with ssaju where stable", () => {
    // 절입에서 멀리 떨어진 정오 출생 — 연·일주 안정 구간
    const stable: Fixture = {
      id: "stable-ssaju",
      gender: "female",
      calendarType: "solar",
      year: 1990,
      month: 5,
      day: 15,
      hour: 14,
      minute: 30,
      longitude: 126.978,
      dayBoundary: "joja",
      expectedPillars: { year: "庚午", month: "辛巳", day: "庚辰", hour: "癸未" },
    };
    const ours = calculateSajuCalc(stable);
    const other = calculateWithSsaju({
      year: 1990,
      month: 5,
      day: 15,
      hour: 14,
      minute: 30,
      gender: "여",
      calendar: "solar",
      timezone: "Asia/Seoul",
      applyLocalMeanTime: false,
    });
    // 진태양시 OFF인 ssaju와 연·일주는 이 케이스에서 일치. 월·시는 경도 보정으로 달라질 수 있음.
    expect(ours.pillars.year).toBe(other.pillars.year);
    expect(ours.pillars.day).toBe(other.pillars.day);
    void SOLAR_TERM_EDGE_NOTE;
  });

  it("no_hour: pillars.hour is null (not empty string); hour fields omitted", () => {
    const result = calculateSajuCalc({
      gender: "female",
      calendarType: "solar",
      year: 1990,
      month: 5,
      day: 15,
      hour: null,
      minute: null,
      longitude: 126.978,
      dayBoundary: "joja",
    });
    expect(result.flags.no_hour).toBe(true);
    expect(result.pillars.hour).toBeNull();
    expect(result.pillars.hour).not.toBe("");
    expect(result.pillars.year).toBeTruthy();
    expect(result.pillars.day).toBeTruthy();
    expect(result.twelve_stages.hour).toBeUndefined();
    expect(result.ten_gods.every((t) => t.position !== "hour")).toBe(true);
    expect(Array.isArray(result.sinsal)).toBe(true);
    assertSajuCalcSchema(result);
  });

  it("useEquationOfTime 기본 false — 경도만 보정", () => {
    const base = {
      gender: "female" as const,
      calendarType: "solar" as const,
      year: 1990,
      month: 5,
      day: 15,
      hour: 14,
      minute: 30,
      longitude: 126.978,
      dayBoundary: "joja" as const,
    };
    const off = calculateSajuCalc(base);
    const on = calculateSajuCalc({ ...base, useEquationOfTime: true });
    // 이 시각대는 시진이 같아 사주는 같고, 옵션만 분기되는지 확인
    expect(off.pillars).toEqual(on.pillars);
    expect(off.pillars).toEqual({ year: "庚午", month: "辛巳", day: "庚辰", hour: "癸未" });
  });

  it("schema keys present (zod)", () => {
    const result = calculateSajuCalc(FIXTURES[0]);
    const parsed = assertSajuCalcSchema(result);
    expect(parsed.wolun_2027).toHaveLength(12);
    expect(parsed.wolun_2027[0]).toMatchObject({
      month: 1,
      ganji: "辛丑",
      ganji_ko: "신축",
      month_ko: "신축월",
      solar_term: "소한",
    });
    expect(parsed.wolun_2027[0].solar_start).toMatch(/^2027-01-05/);
    expect(parsed.wolun_2027[11]).toMatchObject({ month: 12, ganji: "壬子", month_ko: "임자월" });
    expect(parsed.seun_10y).toHaveLength(10);
    expect(parsed.seun_10y[0]?.year).toBe(2027);
    expect(parsed.seun_10y[0]?.rating).toBeTruthy();
    expect(parsed.palaces.year.role).toContain("조상");
    expect(parsed.palaces.spouse.role).toBe("배우자궁");
    expect(parsed.liuqin.배우자성.gods.length).toBeGreaterThan(0);
    expect(parsed.ganji_ko.stems["庚"]).toBe("경");
    expect(parsed.ganji_ko.branches["巳"]).toBe("사");
    expect(parsed.daewoon.list.length).toBeGreaterThanOrEqual(1);
    expect(["순행", "역행"]).toContain(parsed.daewoon.direction);
    expect(["신강", "신약", "중화"]).toContain(parsed.strength.level);
    expect(typeof parsed.strength.score).toBe("number");
    expect(parsed.strength.basis.length).toBeGreaterThan(0);
    expect(parsed.gyeokguk.name.length).toBeGreaterThan(0);
    expect(parsed.gyeokguk.basis.length).toBeGreaterThan(0);
    expect(parsed.yongsin.yongsin.length).toBeGreaterThan(0);
    expect(parsed.yongsin.basis.length).toBeGreaterThan(0);
  });

  it("debug: true면 신강약 점수 분해를 result.debug에 담는다", () => {
    const result = calculateSajuCalc({ ...FIXTURES[0], debug: true });
    expect(result.debug?.strength).toContain("월지");
    expect(result.debug?.gyeokguk).toContain("격국");
    expect(result.debug?.yongsin).toContain("용신");
    expect(result.strength.score).toBe(53);
    expect(result.gyeokguk.name).toBe("편관격");
  });

  it("lunar input converts before pillars", () => {
    // 음력 1992-09-29 = 양력 1992-10-24 (manseryeok README)
    const lunar = calculateSajuCalc({
      gender: "male",
      calendarType: "lunar",
      isLeapMonth: false,
      year: 1992,
      month: 9,
      day: 29,
      hour: 5,
      minute: 30,
      dayBoundary: "joja",
    });
    const solar = calculateSajuCalc({
      gender: "male",
      calendarType: "solar",
      year: 1992,
      month: 10,
      day: 24,
      hour: 5,
      minute: 30,
      dayBoundary: "joja",
    });
    expect(lunar.pillars).toEqual(solar.pillars);
  });
});

const LON = 126.978;

function calcAt(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
) {
  return calculateSajuCalc({
    gender: "male",
    calendarType: "solar",
    year,
    month,
    day,
    hour,
    minute,
    longitude: LON,
    dayBoundary: "joja",
  });
}

describe("한국 과거 표준시·서머타임", () => {
  it("1954-03-21 전후 UTC+8:30 전환 — 동일 벽시계 12:00라도 시주가 갈림", () => {
    // 3/20: +9 → apparent ~11:27 午 / 3/21: +8:30 → apparent ~11:57 午(천간 다름)
    const before = calcAt(1954, 3, 20, 12, 0);
    const on = calcAt(1954, 3, 21, 12, 0);
    const after = calcAt(1954, 3, 22, 12, 0);
    expect(before.pillars).toEqual({ year: "甲午", month: "丁卯", day: "乙亥", hour: "壬午" });
    expect(on.pillars).toEqual({ year: "甲午", month: "丁卯", day: "丙子", hour: "甲午" });
    expect(after.pillars).toEqual({ year: "甲午", month: "丁卯", day: "丁丑", hour: "丙午" });
    expect(before.pillars.hour).not.toEqual(on.pillars.hour);
  });

  it("1961-08-10 전후 UTC+9 복귀 — 12:00 시주가 갈림", () => {
    const before = calcAt(1961, 8, 9, 12, 0);
    const on = calcAt(1961, 8, 10, 12, 0);
    const after = calcAt(1961, 8, 11, 12, 0);
    expect(before.pillars).toEqual({ year: "辛丑", month: "丙申", day: "甲戌", hour: "庚午" });
    expect(on.pillars).toEqual({ year: "辛丑", month: "丙申", day: "乙亥", hour: "壬午" });
    expect(after.pillars).toEqual({ year: "辛丑", month: "丙申", day: "丙子", hour: "甲午" });
    expect(before.pillars.hour).not.toEqual(on.pillars.hour);
  });

  it("1957 서머타임 구간 샘플 2개 (5/5~9/22)", () => {
    // DST 중: +8:30+1h / DST 후: +8:30
    const inDst = calcAt(1957, 6, 15, 12, 0);
    const postDst = calcAt(1957, 9, 22, 12, 0);
    expect(inDst.pillars).toEqual({ year: "丁酉", month: "丙午", day: "戊午", hour: "丁巳" });
    expect(postDst.pillars).toEqual({ year: "丁酉", month: "己酉", day: "丁酉", hour: "丙午" });
  });

  it("1988-05-08 02:30 존재하지 않는 시간 — DST offset으로 해석, 01:30과 동일 사주", () => {
    /**
     * 스프링 포워드 02:00: 02시대는 벽시계에 없음.
     * manseryeok koreaCivilOffsetMin(…, h≥2) = 600(DST) → 02:30을 DST로 환산.
     * 결과적으로 01:30(+9)과 같은 UTC·진태양시 → 사주 동일.
     */
    const gap = calcAt(1988, 5, 8, 2, 30);
    const before = calcAt(1988, 5, 8, 1, 30);
    const after = calcAt(1988, 5, 8, 3, 30);
    expect(gap.pillars).toEqual({ year: "戊辰", month: "丁巳", day: "癸亥", hour: "壬子" });
    expect(gap.pillars).toEqual(before.pillars);
    expect(after.pillars).toEqual({ year: "戊辰", month: "丁巳", day: "癸亥", hour: "癸丑" });
    expect(gap.pillars.hour).not.toEqual(after.pillars.hour);
  });

  it("1988-10-09 02:30 겹치는 시간 — DST(첫 번째) offset으로 고정", () => {
    /**
     * 폴 백 03:00: 02시대가 두 번. manseryeok은 h<3이면 DST(600) 유지.
     * 02:30 → DST 쪽(첫 번째 02:30)으로 해석.
     */
    const overlap = calcAt(1988, 10, 9, 2, 30);
    const stillDst = calcAt(1988, 10, 9, 1, 30);
    const standard = calcAt(1988, 10, 9, 3, 30);
    expect(overlap.pillars).toEqual({ year: "戊辰", month: "壬戌", day: "丁酉", hour: "庚子" });
    // 01:30도 아직 DST — 시진은 자시 경계 근처로 다를 수 있음
    expect(stillDst.pillars.day).toBe("丁酉");
    expect(standard.pillars).toEqual({ year: "戊辰", month: "壬戌", day: "丁酉", hour: "辛丑" });
    expect(overlap.pillars.hour).not.toEqual(standard.pillars.hour);
  });

  it("1948·1950 서머타임 구간 샘플 (DST 중 vs 종료 후)", () => {
    // 1948: 6/1~9/13 / 1950: 4/1~9/10
    const aIn = calcAt(1948, 7, 15, 12, 0);
    const aOut = calcAt(1948, 10, 1, 12, 0);
    const bIn = calcAt(1950, 6, 15, 12, 0);
    const bOut = calcAt(1950, 10, 1, 12, 0);
    expect(aIn.pillars).toEqual({ year: "戊子", month: "己未", day: "辛丑", hour: "癸巳" });
    expect(aOut.pillars).toEqual({ year: "戊子", month: "辛酉", day: "己未", hour: "庚午" });
    expect(bIn.pillars).toEqual({ year: "庚寅", month: "壬午", day: "辛巳", hour: "癸巳" });
    expect(bOut.pillars).toEqual({ year: "庚寅", month: "乙酉", day: "己巳", hour: "庚午" });
  });
});

describe("윤달 입력", () => {
  it("1993 윤3월 플래그 on/off → 다른 양력·다른 사주", () => {
    const leap = calculateSajuCalc({
      gender: "female",
      calendarType: "lunar",
      isLeapMonth: true,
      year: 1993,
      month: 3,
      day: 15,
      hour: 12,
      minute: 0,
      longitude: LON,
      dayBoundary: "joja",
    });
    const normal = calculateSajuCalc({
      gender: "female",
      calendarType: "lunar",
      isLeapMonth: false,
      year: 1993,
      month: 3,
      day: 15,
      hour: 12,
      minute: 0,
      longitude: LON,
      dayBoundary: "joja",
    });
    // 평3/15 → 1993-04-06, 윤3/15 → 1993-05-06
    expect(leap.pillars).not.toEqual(normal.pillars);
    expect(normal.pillars).toEqual({ year: "癸酉", month: "丙辰", day: "丁巳", hour: "丙午" });
    expect(leap.pillars).toEqual({ year: "癸酉", month: "丁巳", day: "丁亥", hour: "丙午" });
  });
});
