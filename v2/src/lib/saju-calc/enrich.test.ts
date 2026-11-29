import { describe, expect, it } from "vitest";
import { calculateSajuCalc } from "./calculateSajuCalc";
import { combinePartRatings, countTenGods, rateDaewoon, rateElement } from "./enrich";

describe("countTenGods", () => {
  it("천간+지지 본기만 세고 일간은 제외, missing 목록 산출", () => {
    const { ten_god_counts, missing_ten_gods } = countTenGods("경", [
      { position: "year", stem: "경", branch: "오" },
      { position: "month", stem: "신", branch: "사" },
      { position: "day", stem: "경", branch: "진" },
      { position: "hour", stem: "계", branch: "미" },
    ]);
    expect(ten_god_counts.비견).toBe(1);
    expect(ten_god_counts.겁재).toBe(1);
    const total = Object.values(ten_god_counts).reduce((a, b) => a + b, 0);
    expect(total).toBe(7);
    expect(missing_ten_gods).toEqual(expect.arrayContaining(["식신", "편재", "정재"]));
  });
});

describe("rateDaewoon combine", () => {
  it("합성 규칙: 동일 / 보통 무시 / 유리+주의=혼재", () => {
    expect(combinePartRatings("유리", "유리")).toBe("유리");
    expect(combinePartRatings("주의", "보통")).toBe("주의");
    expect(combinePartRatings("보통", "유리")).toBe("유리");
    expect(combinePartRatings("유리", "주의")).toBe("혼재");
    expect(rateElement("목", { yongsin: "목", huisin: "수", gisin: "금" })).toBe("유리");
    expect(rateElement("금", { yongsin: "목", huisin: "수", gisin: "금" })).toBe("주의");
    expect(rateElement("화", { yongsin: "목", huisin: "수", gisin: "금" })).toBe("보통");
  });
});

describe("庚午辛巳庚辰癸未 대운 rating", () => {
  it("庚辰=주의, 己卯=유리, 丁丑=보통, 癸酉·壬申=혼재", () => {
    const r = calculateSajuCalc({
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
    expect(r.pillars).toEqual({ year: "庚午", month: "辛巳", day: "庚辰", hour: "癸未" });
    expect(r.yongsin).toMatchObject({ yongsin: "목", huisin: "수", gisin: "금" });

    const byGanji = Object.fromEntries(r.daewoon.list.map((d) => [d.ganji, d]));
    expect(byGanji["庚辰"]?.rating).toBe("주의");
    expect(byGanji["己卯"]?.rating).toBe("유리");
    expect(byGanji["丁丑"]?.rating).toBe("보통");
    expect(byGanji["癸酉"]?.rating).toBe("혼재");
    expect(byGanji["壬申"]?.rating).toBe("혼재");

    expect(byGanji["庚辰"]?.rating_basis).toContain("천간");
    expect(byGanji["庚辰"]?.rating_basis).toContain("지지");
    expect(byGanji["己卯"]?.rating_why_ko).toContain("부족한 목");
    expect(byGanji["庚辰"]?.rating_why_ko).toContain("이미 강한 금");
    expect(byGanji["己卯"]?.activates_ko?.length).toBeGreaterThan(0);
    expect(byGanji["己卯"]?.activates_text_ko?.length).toBeGreaterThan(0);
    expect(r.current_age_basis).toBe("만 나이");
    expect(r.daewoon.age_basis).toBe("대운수");
    expect(typeof r.current_age).toBe("number");
  });
});

describe("rateDaewoon unit", () => {
  const yong = { yongsin: "목", huisin: "수", gisin: "금" };

  it("직접 호출: 庚辰 주의, 己卯 유리, 丁丑 보통, 癸酉·壬申 혼재", () => {
    expect(rateDaewoon("경", "진", yong).rating).toBe("주의");
    expect(rateDaewoon("기", "묘", yong).rating).toBe("유리");
    expect(rateDaewoon("정", "축", yong).rating).toBe("보통");
    expect(rateDaewoon("계", "유", yong).rating).toBe("혼재");
    expect(rateDaewoon("임", "신", yong).rating).toBe("혼재");
    expect(rateDaewoon("기", "묘", yong).rating_why_ko).toMatch(/부족한 목/);
    expect(rateDaewoon("계", "유", yong).rating_why_ko).toMatch(/부족한 수.*이미 강한 금/);
  });
});
