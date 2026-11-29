import "server-only";

import fs from "node:fs";
import path from "node:path";
import { ELEMENT_LABELS, ganjiKorean } from "@/lib/constants/sajuLabels";
import { PRODUCT_NEWYEAR, productOf } from "@/lib/constants/newyear";
import { buildSajuProfile, calculateSaju, readDohwa, type SajuProfile } from "@/lib/saju";
import { buildNewYearCalendar } from "@/lib/saju/newyearCalendar";
import type { TenGodGroup } from "@/lib/saju/profileTypes";
import type { AnalysisRecord } from "./store";

const PILLAR_ORDER = ["hour", "day", "month", "year"] as const;
const PILLAR_LABEL = { year: "년주", month: "월주", day: "일주", hour: "시주" } as const;
const GROUP_LABEL: Record<TenGodGroup, string> = {
  비겁: "비겁",
  식상: "식상",
  재성: "재성",
  관성: "관성",
  인성: "인성",
};

/** 종합사주 1~14장 제목 (prompts/chapters.json과 동일) */
export const SAJU_REPORT_CHAPTER_TITLES: readonly string[] = [
  "나의 타고난 사주",
  "타고난 성격과 기질",
  "나의 평생 운명과 100년 인생",
  "대운 정밀 분석",
  "재물운 정밀 분석",
  "직업운과 사회적 성공",
  "연애운과 결혼운",
  "가족운과 자녀운",
  "인간관계와 귀인운",
  "건강운과 신체적 취약점",
  "앞으로의 10년과 미래 운세",
  "2027년 정미년 종합운",
  "2027년 분야별 정밀 운세",
  "2027년 월별 운세",
] as const;

export const SAJU_REPORT_DISCLAIMER =
  "이 리포트의 건강·투자·법률 관련 내용은 참고용이며, 의학적 진단이나 투자·법률 자문을 대체하지 않습니다. 중요한 결정은 해당 분야 전문가와 상담하시기 바랍니다.";

export type NewYearPillar = {
  label: string;
  stem: string;
  branch: string;
  stemTenGod: string;
  branchTenGod: string;
};

export type NewYearFreeView = {
  name: string;
  birthLabel: string;
  dayPillarName: string;
  birthTimeKnown: boolean;
  dayMaster: string;
  pillars: NewYearPillar[];
  elements: { label: string; count: number }[];
  dominant: string;
  missing: string;
  tenGods: { label: string; count: number }[];
  stars: { name: string; where: string }[];
  years: { label: string; ganji: string }[];
  months: { label: string; ganji: string }[];
};

export type NewYearSajuChapterView = {
  chapter: number;
  title: string;
  /** `## 제N장` + `###` 소제목 마크다운 본문 */
  body: string;
};

export type NewYearReportView = Omit<NewYearFreeView, "years" | "months"> & {
  chapters: NewYearSajuChapterView[];
  glossary: string;
  disclaimer: string;
};

function birthLabel(profile: SajuProfile): string {
  const { solarDate, birthTime } = profile.calculation;
  const pad = (value: number) => String(value).padStart(2, "0");
  const date = `${solarDate.year}.${pad(solarDate.month)}.${pad(solarDate.day)} (양력)`;
  return birthTime ? `${date} ${pad(birthTime.hour)}:${pad(birthTime.minute)}` : `${date} · 시간 모름`;
}

export function toNewYearFreeView(record: AnalysisRecord): NewYearFreeView {
  const { profile } = record;
  const day = profile.pillars.find((pillar) => pillar.position === "day")!;
  const reading = readDohwa(profile);
  const calendar = buildNewYearCalendar(profile);
  const elementLabel = (key: keyof typeof ELEMENT_LABELS) => ELEMENT_LABELS[key].name;
  return {
    name: record.name,
    birthLabel: birthLabel(profile),
    dayPillarName: `${ganjiKorean(day.stem.korean, day.branch.korean)} 일주`,
    birthTimeKnown: profile.calculation.hourPillar !== null,
    dayMaster: `${profile.dayMaster.korean} · ${ELEMENT_LABELS[profile.dayMaster.element].name}`,
    pillars: PILLAR_ORDER.flatMap((position) => {
      const pillar = profile.pillars.find((item) => item.position === position);
      if (!pillar) return [];
      return [
        {
          label: PILLAR_LABEL[position],
          stem: pillar.stem.korean,
          branch: pillar.branch.korean,
          stemTenGod: pillar.stem.tenGod,
          branchTenGod: pillar.branch.tenGod,
        },
      ];
    }),
    elements: (Object.keys(profile.fiveElements.counts) as (keyof typeof profile.fiveElements.counts)[]).map((key) => ({
      label: elementLabel(key),
      count: profile.fiveElements.counts[key],
    })),
    dominant: profile.fiveElements.dominant.map(elementLabel).join(", ") || "없음",
    missing: profile.fiveElements.missing.map(elementLabel).join(", ") || "없음",
    tenGods: (Object.keys(GROUP_LABEL) as TenGodGroup[]).map((key) => ({
      label: GROUP_LABEL[key],
      count: profile.tenGodGroups[key],
    })),
    stars: reading.stars.map((star) => ({
      name: star.name,
      where: star.positions.length > 0 ? star.positions.map((position) => PILLAR_LABEL[position]).join(", ") : "원국에는 없음",
    })),
    years: calendar.years.map((year) => ({ label: `${year.year}`, ganji: year.korean })),
    months: calendar.months.map((month) => ({ label: `${month.month}월`, ganji: month.korean })),
  };
}

/**
 * 결제된 종합사주 리포트.
 * 새 1~14장 포맷이 DB에 들어오기 전(구형 JSON)에는 null → 대기 화면.
 */
export function toNewYearReportView(record: AnalysisRecord): NewYearReportView | null {
  if (productOf(record) !== PRODUCT_NEWYEAR || record.paidAt === null) return null;
  // 생성 파이프라인 연동 전: 구형 AiNewYearReport는 새 UI로 변환하지 않음
  return null;
}

function sampleRecord(paidAt: number | null): AnalysisRecord {
  const now = Date.now();
  const profile = buildSajuProfile(
    calculateSaju({
      birth: {
        calendarType: "solar",
        isLeapMonth: false,
        year: 1990,
        month: 5,
        day: 15,
        hour: 14,
        minute: 30,
      },
      gender: "female",
    }),
  );
  return {
    token: "samplenewyearreport01",
    product: PRODUCT_NEWYEAR,
    status: "ready",
    createdAt: now,
    updatedAt: now,
    name: "홍길동",
    email: null,
    phone: null,
    marketingOptIn: null,
    relationshipStatus: "single",
    concern: null,
    attribution: null,
    profile,
    report: null,
    reportVersion: null,
    paidAt,
    emailSentAt: null,
    emailError: null,
    reportError: null,
    reportRetryCount: 0,
    reportAlertSentAt: null,
  };
}

function chapterDirCandidates(): string[] {
  const cwd = process.cwd();
  return [
    path.join(cwd, "tmp", "report-out", "chapters"),
    path.join(cwd, "v2", "tmp", "report-out", "chapters"),
  ];
}

function readChapterMarkdown(chapter: number, title: string): string {
  for (const dir of chapterDirCandidates()) {
    const file = path.join(dir, `${chapter}.md`);
    try {
      if (fs.existsSync(file)) {
        const text = fs.readFileSync(file, "utf8").trim();
        if (text) return text;
      }
    } catch {
      // ignore and fall through
    }
  }
  return [
    `## 제${chapter}장. ${title}`,
    "",
    `### 1. ${title}`,
    "이 글은 화면을 보기 위한 예시입니다. 실제 리포트는 결제 뒤에 이 사주를 읽고 다시 씁니다.",
  ].join("\n");
}


function readGlossary(): string {
  const cwd = process.cwd();
  const candidates = [
    path.join(cwd, "prompts", "glossary.md"),
    path.join(cwd, "..", "prompts", "glossary.md"),
  ];
  for (const file of candidates) {
    try {
      if (fs.existsSync(file)) {
        const text = fs.readFileSync(file, "utf8").trim();
        if (text) return text;
      }
    } catch {
      // ignore
    }
  }
  return "";
}

function loadSajuChapters(): NewYearSajuChapterView[] {
  return SAJU_REPORT_CHAPTER_TITLES.map((title, index) => {
    const chapter = index + 1;
    return { chapter, title, body: readChapterMarkdown(chapter, title) };
  });
}

function buildReportView(record: AnalysisRecord): NewYearReportView {
  const free = toNewYearFreeView(record);
  const { years: _y, months: _m, ...header } = free;
  return {
    ...header,
    chapters: loadSajuChapters(),
    glossary: readGlossary(),
    disclaimer: SAJU_REPORT_DISCLAIMER,
  };
}

export function sampleNewYearFreeView(): NewYearFreeView {
  return toNewYearFreeView(sampleRecord(null));
}

/** 결제 없이 유료 화면 레이아웃만 본다. 본문은 tmp/report-out 또는 플레이스홀더. */
export function sampleNewYearReportView(): NewYearReportView {
  return buildReportView(sampleRecord(Date.now()));
}

/** 결제 없이 그 사람의 사주로 유료 화면을 연다. 본문은 예시(샘플과 동일 소스). */
export function previewNewYearReportView(record: AnalysisRecord): NewYearReportView {
  return buildReportView({ ...record, paidAt: record.paidAt ?? Date.now() });
}
