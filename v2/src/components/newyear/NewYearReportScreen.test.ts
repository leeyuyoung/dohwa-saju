import { describe, expect, it } from "vitest";
import { parseChapterBody } from "./NewYearReportScreen";

describe("parseChapterBody", () => {
  it("장 제목과 소제목·문단을 나눈다", () => {
    const body = `## 제1장. 나의 타고난 사주

### 1. 사주팔자와 원국 구성
첫 문단입니다.

둘째 문단입니다.

### 2. 일간과 일주의 특성
일간 설명입니다.`;
    const parsed = parseChapterBody(body);
    expect(parsed.heading).toBe("제1장. 나의 타고난 사주");
    expect(parsed.subsections).toHaveLength(2);
    expect(parsed.subsections[0]).toMatchObject({
      index: 1,
      title: "사주팔자와 원국 구성",
      paragraphs: ["첫 문단입니다.", "둘째 문단입니다."],
    });
    expect(parsed.subsections[1]?.title).toBe("일간과 일주의 특성");
  });

  it("소제목 앞 안내 문단(14장 절기)을 안내 섹션으로 둔다", () => {
    const body = `## 제14장. 2027년 월별 운세
사주에서는 달이 바뀌는 날이 절기입니다.

### 1. 1월 월운 (신축월)
1월 본문입니다.`;
    const parsed = parseChapterBody(body);
    expect(parsed.subsections[0]).toMatchObject({ index: 0, title: "안내" });
    expect(parsed.subsections[1]?.index).toBe(1);
  });
});
