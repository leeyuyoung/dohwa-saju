import { describe, expect, it } from "vitest";
import { autoFixChapterBody, replaceGanjiHanjaOutsideParens, stripDisclaimerSentences } from "./autoFix";
import { findDisclaimerPhrases, findHanjaOutsideParens } from "./parseResponse";

describe("replaceGanjiHanjaOutsideParens", () => {
  it("괄호 밖 간지 한자는 한글로, 괄호 안 병기는 그대로 둔다", () => {
    const out = replaceGanjiHanjaOutsideParens("丁未 일주는 정미(丁未)로 적습니다. 申金과 辛金.");
    expect(out).toBe("정미 일주는 정미(丁未)로 적습니다. 신金과 신金.".replace("金", "金"));
    expect(findHanjaOutsideParens("정미 일주는 정미(丁未)")).toEqual([]);
  });

  it("천간·지지가 아닌 한자는 남겨 검증이 잡게 한다", () => {
    expect(replaceGanjiHanjaOutsideParens("木火 기운")).toBe("木火 기운");
  });
});

describe("stripDisclaimerSentences", () => {
  const body = [
    "## 제3장. 재물",
    "",
    "수입 흐름이 좋습니다. 이 내용은 참고용입니다. 올해는 저축이 중요합니다.",
    "투자는 전문가와 상담하세요.",
  ].join("\n");

  it("일반 장은 면책 문장을 전부 지운다", () => {
    const out = stripDisclaimerSentences(body, 3);
    expect(findDisclaimerPhrases(out)).toEqual([]);
    expect(out).toContain("수입 흐름이 좋습니다.");
    expect(out).toContain("올해는 저축이 중요합니다.");
    expect(out).toContain("## 제3장. 재물");
  });

  it("5·10장은 2회까지 남긴다", () => {
    const three = "건강은 참고용입니다. 투자는 참고용입니다. 법률도 참고용입니다. 끝.";
    const out = stripDisclaimerSentences(three, 5);
    expect(findDisclaimerPhrases(out).length).toBe(2);
  });
});

describe("autoFixChapterBody", () => {
  it("두 교정을 함께 적용한다", () => {
    const out = autoFixChapterBody("丁未년입니다. 참고용입니다.", 7);
    expect(out).toBe("정미년입니다.");
  });
});
