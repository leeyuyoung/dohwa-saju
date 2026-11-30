import "server-only";

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { generateSajuReport, resolvePromptsDir } from "@/lib/saju-report";
import type { ChapterLedger } from "@/lib/saju-report";
import type { SajuProfile } from "@/lib/saju";
import {
  SAJU_CHAPTERS_FORMAT,
  type AiSajuChaptersReport,
  isCompleteSajuChaptersReport,
} from "./reportSchema.sajuChapters";
import { sajuCalcFromProfile, userInfoFromRecord } from "./profileToSajuCalc";

/**
 * Vercel maxDuration(300s) 안에 끝나도록 한 번에 돌리는 장 묶음.
 * gpt-5.4는 장당 ~60–80초 + 검증 재시도가 있어 2장만 묶어도 5분을 넘긴다. 1장씩 저장한다.
 */
const BATCH_GROUPS: readonly (readonly number[])[] = [
  [1],
  [2],
  [3],
  [4],
  [5],
  [6],
  [7],
  [8],
  [9],
  [10],
  [11],
  [12],
  [13],
  [14],
  [15],
];

function missingChapters(report: AiSajuChaptersReport | null, hasConcern: boolean): number[] {
  const have = new Set(report?.chapters.map((c) => c.chapter) ?? []);
  const wanted = hasConcern ? 15 : 14;
  const missing: number[] = [];
  for (let n = 1; n <= wanted; n += 1) {
    if (!have.has(n)) missing.push(n);
  }
  return missing;
}

function nextBatch(missing: number[]): number[] {
  for (const group of BATCH_GROUPS) {
    const hit = group.filter((n) => missing.includes(n));
    if (hit.length > 0) return hit;
  }
  return missing.slice(0, 3);
}

function readGeneratedBodies(outDir: string, chapters: number[]): { chapter: number; title: string; body: string }[] {
  const dir = path.join(outDir, "chapters");
  const out: { chapter: number; title: string; body: string }[] = [];
  for (const n of chapters) {
    const file = path.join(dir, `${n}.md`);
    if (!fs.existsSync(file)) continue;
    const body = fs.readFileSync(file, "utf8").trim();
    if (!body) continue;
    const titleMatch = body.match(/^##\s+제\d+장\.\s*(.+)\s*$/m);
    out.push({
      chapter: n,
      title: titleMatch?.[1]?.trim() || `제${n}장`,
      body,
    });
  }
  return out;
}

function mergeReport(
  previous: AiSajuChaptersReport | null,
  generated: { chapter: number; title: string; body: string }[],
  ledger: ChapterLedger[],
): AiSajuChaptersReport {
  const byChapter = new Map<number, { chapter: number; title: string; body: string }>();
  for (const ch of previous?.chapters ?? []) byChapter.set(ch.chapter, ch);
  for (const ch of generated) byChapter.set(ch.chapter, ch);
  const ledgerByChapter = new Map<number, ChapterLedger>();
  for (const entry of previous?.ledger ?? []) ledgerByChapter.set(entry.chapter, entry);
  for (const entry of ledger) ledgerByChapter.set(entry.chapter, entry);
  return {
    format: SAJU_CHAPTERS_FORMAT,
    chapters: [...byChapter.values()].sort((a, b) => a.chapter - b.chapter),
    ledger: [...ledgerByChapter.values()].sort((a, b) => a.chapter - b.chapter),
  };
}

/**
 * 다음 배치만 생성해 기존 부분 리포트에 합친다.
 * 한 번의 서버리스 호출(약 5분) 안에 끝나도록 묶음 단위로 돈다.
 */
export async function generateNextSajuChaptersBatch(args: {
  profile: SajuProfile;
  concern: string | null;
  relationshipStatus?: string | null;
  previous: AiSajuChaptersReport | null;
  token: string;
  /** 이 시각(ms epoch)까지 이 호출을 끝내야 한다(함수 maxDuration에서 저장·다음 호출 여유를 뺀 값). */
  deadlineAt?: number;
}): Promise<{ report: AiSajuChaptersReport; complete: boolean; generated: number[] }> {
  const hasConcern = Boolean(args.concern?.trim());
  const missing = missingChapters(args.previous, hasConcern);
  if (missing.length === 0) {
    const report = args.previous ?? { format: SAJU_CHAPTERS_FORMAT, chapters: [] };
    return { report, complete: isCompleteSajuChaptersReport(report, hasConcern), generated: [] };
  }

  const batch = nextBatch(missing);
  const saju = sajuCalcFromProfile(args.profile);
  const user = userInfoFromRecord({
    profile: args.profile,
    concern: args.concern,
    relationshipStatus: args.relationshipStatus,
  });
  const outDir = path.join(os.tmpdir(), "saju-report", args.token, `batch-${batch.join("-")}-${Date.now()}`);
  fs.mkdirSync(outDir, { recursive: true });

  // 이전 배치 파일을 심어 seed와 함께 이어서 쓰게 한다.
  if (args.previous) {
    const chaptersDir = path.join(outDir, "chapters");
    fs.mkdirSync(chaptersDir, { recursive: true });
    for (const ch of args.previous.chapters) {
      fs.writeFileSync(path.join(chaptersDir, `${ch.chapter}.md`), `${ch.body.trim()}\n`, "utf8");
    }
  }

  const result = await generateSajuReport({
    saju,
    user,
    chapters: batch,
    promptsDir: resolvePromptsDir(),
    outDir,
    parallel: false,
    // 장당 ~80초. 시도 2회로 묶고 salvage/escalate 추가 호출을 막아 300s 안에 저장한다.
    maxAttempts: 2,
    serverlessSafe: true,
    deadlineAt: args.deadlineAt,
    seedLedger: args.previous?.ledger,
  });

  const generated = readGeneratedBodies(outDir, batch);
  const report = mergeReport(args.previous, generated, result.ledger);
  return {
    report,
    complete: isCompleteSajuChaptersReport(report, hasConcern),
    generated: generated.map((g) => g.chapter),
  };
}
