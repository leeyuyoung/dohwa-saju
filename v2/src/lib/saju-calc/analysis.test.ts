import { describe, expect, it } from "vitest";
import {
  calcGyeokguk,
  calcStrength,
  calcYongsin,
  formatStrengthDebug,
  scoreElements,
  STRENGTH_POSITION_WEIGHT,
} from "./analysis";
import type { StrengthPillar } from "./analysis";

/** 1990-05-15 14:30 여 — 庚午 辛巳 庚辰 癸未 */
const PILLARS_1990: StrengthPillar[] = [
  { position: "year", stem: "경", branch: "오" },
  { position: "month", stem: "신", branch: "사" },
  { position: "day", stem: "경", branch: "진" },
  { position: "hour", stem: "계", branch: "미" },
];

describe("calcStrength (점수제)", () => {
  it("위치 가중 합이 100이다", () => {
    const w = STRENGTH_POSITION_WEIGHT;
    expect(
      w.monthBranch + w.dayBranch + w.yearBranch + w.hourBranch + w.yearStem + w.monthStem + w.hourStem,
    ).toBe(100);
  });

  it("庚午 辛巳 庚辰 癸未: 아군≈53 → 중화, basis·score 출력", () => {
    const r = calcStrength(PILLARS_1990, "경", { hasHour: true });
    expect(r.allyScore).toBe(53);
    expect(r.enemyScore).toBe(47);
    expect(r.level).toBe("중화");
    expect(r.basis).toContain("아군 53");
    expect(r.basis).toContain("중화");
    expect(r.debug.weightSum).toBe(100);
    expect(r.debug.lines.some((l) => l.label === "월지" && l.weight === 30)).toBe(true);
    expect(r.debug.lines.some((l) => l.label === "일지" && l.weight === 20)).toBe(true);
    // 일간은 라인에 없음
    expect(r.debug.lines.every((l) => l.label !== "일간")).toBe(true);
  });

  it("시주 없으면 시간·시지 제외 후 100 정규화", () => {
    const noHour = PILLARS_1990.filter((p) => p.position !== "hour");
    const r = calcStrength(noHour, "경", { hasHour: false });
    expect(r.debug.weightSum).toBe(80);
    // 원점수 아군: 53 - 시지 미 아군6 = 47, 스케일 100/80 → 58.75 → 58.8?
    // 시지 未: 정인 6만 아군. 시간 계는 적군.
    expect(r.allyScore).toBe(58.8);
    expect(r.level).toBe("신강");
    expect(r.basis).toContain("시주없음");
  });

  it("아군 55 이상 신강, 45 이하 신약", () => {
    // 월지·일지에 비겁·인성만 잔뜩: 갑인 갑인 갑인 (월인)
    const strong: StrengthPillar[] = [
      { position: "year", stem: "갑", branch: "인" },
      { position: "month", stem: "갑", branch: "인" },
      { position: "day", stem: "갑", branch: "인" },
      { position: "hour", stem: "갑", branch: "인" },
    ];
    const s = calcStrength(strong, "갑", { hasHour: true });
    expect(s.allyScore).toBeGreaterThanOrEqual(55);
    expect(s.level).toBe("신강");

    // 일간 갑, 사주가 관성·재 위주
    const weak: StrengthPillar[] = [
      { position: "year", stem: "경", branch: "신" },
      { position: "month", stem: "신", branch: "유" },
      { position: "day", stem: "갑", branch: "유" },
      { position: "hour", stem: "경", branch: "신" },
    ];
    const w = calcStrength(weak, "갑", { hasHour: true });
    expect(w.allyScore).toBeLessThanOrEqual(45);
    expect(w.level).toBe("신약");
  });

  it("formatStrengthDebug에 위치별 분해가 포함된다", () => {
    const r = calcStrength(PILLARS_1990, "경");
    const text = formatStrengthDebug(r.debug);
    expect(text).toContain("월지");
    expect(text).toContain("아군");
    expect(text).toContain("중화");
  });
});

describe("calcGyeokguk", () => {
  it("월지 본기 십성 → 격국, 비견=건록·겁재=양인", () => {
    // 庚 일간, 월지 사 본기 병 → 편관격
    const a = calcGyeokguk("경", "사");
    expect(a.name).toBe("편관격");
    expect(a.basis).toBe("월지 사, 본기 병, 편관");
    expect(a.bongi).toBe("병");
    expect(a.tenGod).toBe("편관");

    // 갑 일간, 월지 인 본기 갑 → 비견 → 건록격
    const b = calcGyeokguk("갑", "인");
    expect(b.name).toBe("건록격");
    expect(b.basis).toContain("비견");

    // 갑 일간, 월지 묘 본기 을 → 겁재 → 양인격
    const c = calcGyeokguk("갑", "묘");
    expect(c.name).toBe("양인격");
    expect(c.basis).toContain("겁재");
  });
});

describe("calcYongsin (억부)", () => {
  function assertYongHuiGiDistinct(r: { yongsin: string; huisin: string; gisin: string }) {
    expect(new Set([r.yongsin, r.huisin, r.gisin]).size).toBe(3);
  }

  it("신강: 식상·재·관 오행 중 점수 최약 (관성 우선 아님)", () => {
    // 경(금): 식상=수10, 재=목20, 관=화5 → 최약 화
    const elements = { wood: 20, fire: 5, earth: 30, metal: 40, water: 10 };
    const r = calcYongsin("경", "신강", elements);
    expect(r.yongsin).toBe("화");
    expect(r.huisin).toBe("목");
    expect(r.gisin).toBe("수");
    expect(r.basis).toContain("신강");
    expect(r.basis).toContain("화");
    assertYongHuiGiDistinct(r);
  });

  it("신약: 인성·비겁 오행 중 점수 최약", () => {
    // 경: 인성=토5, 비겁=금20 → 토
    const elements = { wood: 10, fire: 10, earth: 5, metal: 20, water: 10 };
    const r = calcYongsin("경", "신약", elements);
    expect(r.yongsin).toBe("토");
    expect(r.huisin).toBe("화");
    expect(r.gisin).toBe("목");
    expect(r.basis).toContain("신약");
    assertYongHuiGiDistinct(r);
  });

  it("중화: 오행 전체 중 점수 최약", () => {
    const elements = { wood: 8, fire: 12, earth: 15, metal: 20, water: 3 };
    const r = calcYongsin("경", "중화", elements);
    expect(r.yongsin).toBe("수");
    expect(r.huisin).toBe("금");
    expect(r.gisin).toBe("토");
    expect(r.basis).toContain("중화");
    assertYongHuiGiDistinct(r);
  });

  it("1990 샘플: 차트 오행 분포 → 중화 용신 목/희수/기금 (중복 없음)", () => {
    const stems = PILLARS_1990.map((p) => p.stem);
    const branches = PILLARS_1990.map((p) => p.branch);
    const elements = scoreElements(stems, branches);
    expect(elements).toEqual({ wood: 4, fire: 16, earth: 18, metal: 33, water: 13 });
    const strength = calcStrength(PILLARS_1990, "경");
    expect(strength.level).toBe("중화");
    const y = calcYongsin("경", strength.level, elements);
    expect(y.yongsin).toBe("목");
    expect(y.huisin).toBe("수");
    expect(y.gisin).toBe("금");
    assertYongHuiGiDistinct(y);
  });
});
