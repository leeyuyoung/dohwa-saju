import fs from "node:fs";
import path from "node:path";
import { loadEvidenceMap, type EvidenceMap } from "./evidenceAssign";
import type { ChapterMeta } from "./types";

export function loadSystemPrompt(promptsDir: string): string {
  return fs.readFileSync(path.join(promptsDir, "system.md"), "utf8");
}

export function loadChapterTemplate(promptsDir: string): string {
  return fs.readFileSync(path.join(promptsDir, "chapter-template.md"), "utf8");
}

export function loadChaptersMeta(promptsDir: string): ChapterMeta[] {
  const raw = fs.readFileSync(path.join(promptsDir, "chapters.json"), "utf8");
  const parsed = JSON.parse(raw) as ChapterMeta[];
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error("chapters.json이 비어 있거나 배열이 아닙니다");
  }
  return parsed;
}

export function loadEvidenceMapFromPrompts(promptsDir: string): EvidenceMap {
  return loadEvidenceMap(promptsDir);
}

/** 독자용 용어 사전 — AI 프롬프트에는 넣지 않는다 */
export function loadGlossary(promptsDir: string): string {
  return fs.readFileSync(path.join(promptsDir, "glossary.md"), "utf8");
}
