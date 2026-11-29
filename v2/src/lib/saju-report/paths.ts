import fs from "node:fs";
import path from "node:path";

/**
 * prompts/ 위치: 저장소 루트. cwd가 v2이거나 루트여도 찾는다.
 */
export function resolvePromptsDir(explicit?: string): string {
  if (explicit) {
    const abs = path.resolve(explicit);
    if (!fs.existsSync(abs)) throw new Error(`prompts dir not found: ${abs}`);
    return abs;
  }
  const candidates = [
    path.resolve(process.cwd(), "prompts"),
    path.resolve(process.cwd(), "../prompts"),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "system.md")) && fs.existsSync(path.join(dir, "chapters.json"))) {
      return dir;
    }
  }
  throw new Error("prompts/ 디렉토리를 찾을 수 없습니다 (system.md, chapters.json 필요)");
}
