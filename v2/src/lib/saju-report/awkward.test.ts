import { describe, expect, it } from "vitest";
import { ganjiKoSetFromSaju, insertFirstMentionHanja } from "./hanja";
import { findMissingTimeseriesCitations } from "./evidenceAssign";
import {
  findAwkwardPhrases,
  findDisclaimerPhrases,
  findInventedRelations,
  findLabelEcho,
  findRatingNameLeaks,
} from "./parseResponse";
import type { ChapterMeta } from "./types";

describe("첫 등장 한자 병기 보정 (규칙 20)", () => {
  const ganji = new Set(["기묘", "무인", "정축", "신사"]);

  it("한자 없는 첫 등장에만 붙이고 이후는 그대로 둔다", () => {
    const body = "기묘 대운의 묘목은 힘이 붙습니다. 인목과 묘목이 만납니다.";
    const out = insertFirstMentionHanja(body, ganji);
    expect(out).toContain("기묘(己卯) 대운");
    expect(out).toContain("묘목(卯)은");
    expect(out).toContain("인목(寅)과 묘목이");
  });

  it("이미 병기된 용어는 건드리지 않는다", () => {
    const body = "정축(丁丑) 대운, 사화(巳)와 오화가 있습니다. 정축이 이어집니다.";
    const out = insertFirstMentionHanja(body, ganji);
    expect(out).toContain("정축(丁丑) 대운");
    expect(out).toContain("사화(巳)와");
    expect(out).toContain("오화(午)가");
    expect(out).toContain("정축이 이어집니다");
  });

  it("소제목(###) 줄은 바꾸지 않고, 본문 첫 등장에 붙인다", () => {
    const out = insertFirstMentionHanja("### 3.4. 무인 대운\n무인 대운에는 해수가 보입니다.", ganji);
    expect(out.split("\n")[0]).toBe("### 3.4. 무인 대운");
    expect(out.split("\n")[1]).toContain("무인(戊寅) 대운");
    expect(out).toContain("해수(亥)");
  });

  it("일상어(갑자기·임신)는 간지로 보지 않는다", () => {
    const out = insertFirstMentionHanja("갑자기 임신 소식이 있습니다.", new Set(["갑자", "임신"]));
    expect(out).toBe("갑자기 임신 소식이 있습니다.");
  });

  it("사주 JSON에 있는 간지만 모은다", () => {
    const set = ganjiKoSetFromSaju({ pillars: { year: "庚午" }, daewoon: { list: [{ ganji: "己卯" }] } });
    expect(set.has("경오")).toBe(true);
    expect(set.has("기묘")).toBe(true);
    expect(set.has("정축")).toBe(false);
  });
});

describe("검증기 오탐 수정", () => {
  const saju = {
    relations: { list: [{ type: "합", key: "year-hour:午未" }], hap: ["year-hour:午未"] },
  };

  it("'경계 해소', '충돌', '합류' 같은 일반 단어는 합충해로 보지 않는다", () => {
    expect(findInventedRelations("관계의 경계 해소가 필요합니다", saju)).toEqual([]);
    expect(findInventedRelations("오미 충돌이 아니라 오미 합류입니다", saju)).toEqual([]);
  });

  it("진짜 없는 관계는 여전히 잡는다", () => {
    expect(findInventedRelations("일지 술진 충이 있습니다", saju)).toEqual(["술진 충"]);
    expect(findInventedRelations("자오 충을 이룹니다", saju)).toEqual(["자오 충"]);
    expect(findInventedRelations("오미 합이 있습니다", saju)).toEqual([]);
  });

  it("'전문가'는 상담 맥락일 때만 면책으로 센다", () => {
    expect(findDisclaimerPhrases("실무형 전문가와 자격이 분명한 전문가")).toEqual([]);
    expect(findDisclaimerPhrases("참고용이며 전문가 상담을 권합니다")).toHaveLength(2);
    expect(findDisclaimerPhrases("전문가와 상담하세요")).toHaveLength(1);
  });
});

describe("12장 조심 달 누락 검사", () => {
  const saju = {
    seun_10y: [{ year: 2027, ganji: "丁未" }],
    wolun_2027: [
      { month: 1, ganji_ko: "신축", month_ko: "신축월", rating: "주의", rating_ko: "조심해서 다뤄야 하는 시기" },
      { month: 2, ganji_ko: "임인", month_ko: "임인월", rating: "유리", rating_ko: "힘이 붙는 시기" },
      { month: 11, ganji_ko: "신해", month_ko: "신해월", rating: "혼재", rating_ko: "도움과 부담이 함께 오는 시기" },
    ],
  };
  const meta = {
    chapter: 12,
    title: "t",
    subsections: ["a", "b", "c", "d", "e", "f", "g"],
  } as ChapterMeta;
  const map = { "12": { mode: "seun_2027", require_timeseries: true } } as never;
  const body = (s5: string, s7: string) =>
    ["a", "b", "c", "d", "e", "f", "g"]
      .map((t, i) => `### ${i + 1}. ${t}\n2027 ${i === 4 ? s5 : i === 6 ? s7 : "내용"}`)
      .join("\n");

  it("조심 달(1월)이 5·7번에 없으면 잡는다", () => {
    const res = findMissingTimeseriesCitations(body("11월 신해월은 부담", "11월만"), meta, saju, map);
    expect(res.map((r) => r.index)).toEqual([5, 7]);
    expect(res[0]!.expected).toContain("1월");
  });

  it("11월을 1월로 오인하지 않고, 1월 또는 신축월 언급이면 통과한다", () => {
    const res = findMissingTimeseriesCitations(body("1월 신축월은 조심", "신축월 조심"), meta, saju, map);
    expect(res).toEqual([]);
  });
});

describe("어색한 표현 검사", () => {
  it("'이미 강한 추진력' 같은 기신 문구 오용을 잡고, 기신 오행 표현은 허용", () => {
    expect(findAwkwardPhrases("이미 강한 추진력으로 밀어붙이기보다")).toHaveLength(1);
    expect(findAwkwardPhrases("이미 강한 금 기운이 더해져서 조심합니다")).toEqual([]);
  });

  it("같은 동사를 되풀이하는 구절을 잡는다", () => {
    expect(findAwkwardPhrases("남는 결과를 남기는 방식")).toHaveLength(1);
    expect(findAwkwardPhrases("꾸준히 쌓아 결과를 남기는 방식")).toEqual([]);
  });

  it("등급·분류 설명 메타 표현을 잡는다", () => {
    expect(findRatingNameLeaks("조심해서 다뤄야 하는 시기로 분류되지는 않지만")).not.toEqual([]);
    expect(findRatingNameLeaks("해 전체 등급도 무난한 시기이므로")).not.toEqual([]);
    expect(findRatingNameLeaks("해 전체로는 무난한 시기이므로")).toEqual([]);
  });

  it("활성 영역 문구를 3번 이상 그대로 읽으면 잡는다", () => {
    const saju = { daewoon: { list: [{ activates_text_ko: ["표현하고 가르치는 일", "돈과 실속을 챙기는 일"] }] } };
    const body = "표현하고 가르치는 일. 표현하고 가르치는 일. 돈과 실속을 챙기는 일. 표현하고 가르치는 일.";
    expect(findLabelEcho(body, saju)).toEqual(["표현하고 가르치는 일×3"]);
    expect(findLabelEcho("표현하고 가르치는 일. 표현하고 가르치는 일.", saju)).toEqual([]);
  });
});
