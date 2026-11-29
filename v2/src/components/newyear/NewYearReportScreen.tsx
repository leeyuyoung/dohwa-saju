 "use client";

import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { NEWYEAR_RESULT_TITLE } from "@/lib/constants/newyear";
import type { NewYearReportView, NewYearSajuChapterView } from "@/lib/server/newyearView";
import { ReportPdfButton } from "./ReportPdfButton";
type Subsection = { index: number; title: string; paragraphs: string[] };
type ReportPart = { id: string; title: string; from: number; to: number };
type GlossaryEntry = { term: string; summary: string };
const ELEMENT_STYLE: Record<string, { emoji: string; fill: string; bg: string; fg: string; desc: string }> = {
  나무: { emoji: "🌿", fill: "linear-gradient(90deg, #5e9b64, #86ba78)", bg: "rgb(94 155 100 / 0.14)", fg: "#5e9b64", desc: "새 일을 시작하고 키우는 성향" },
  불: { emoji: "🔥", fill: "linear-gradient(90deg, #e06a4a, #f19963)", bg: "rgb(224 106 74 / 0.14)", fg: "#e06a4a", desc: "드러내고 밀어붙이는 성향" },
  흙: { emoji: "🪨", fill: "linear-gradient(90deg, #b5895f, #d0aa74)", bg: "rgb(181 137 95 / 0.16)", fg: "#a9774c", desc: "버티고 중심을 잡는 성향" },
  쇠: { emoji: "⚙️", fill: "linear-gradient(90deg, #7c7f90, #a8aab8)", bg: "rgb(124 127 144 / 0.14)", fg: "#6f7387", desc: "가르고 정리하는 성향" },
  물: { emoji: "💧", fill: "linear-gradient(90deg, #527aa8, #75a0ca)", bg: "rgb(82 122 168 / 0.14)", fg: "#527aa8", desc: "생각하고 흘려보내는 성향" },
};
const PILLAR_HELP: Record<string, string> = {
  년주: "태어난 해",
  월주: "태어난 달",
  일주: "태어난 날",
  시주: "태어난 시간",
};
const REPORT_PARTS: ReportPart[] = [
  { id: "life", title: "평생 종합사주", from: 1, to: 11 },
  { id: "year", title: "2027년 정미년 신년운세", from: 12, to: 14 },
  { id: "concern", title: "현재 고민 맞춤 해석", from: 15, to: 15 },
];
/** `### N. 제목` 기준으로 소제목을 나눈다. */
export function parseChapterBody(body: string): { heading: string | null; subsections: Subsection[] } {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  let heading: string | null = null;
  const subsections: Subsection[] = [];
  let current: Subsection | null = null;
  let preamble: string[] = [];
  const flushPreamble = () => {
    if (!current && preamble.length > 0) {
      const text = preamble.join("\n").trim();
      if (text) {
        subsections.push({
          index: 0,
          title: "안내",
          paragraphs: text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean),
        });
      }
      preamble = [];
    }
  };
  for (const line of lines) {
    const h2 = line.match(/^##\s+(.+?)\s*$/);
    if (h2) {
      heading = h2[1]!.trim();
      continue;
    }
    const h3 = line.match(/^###\s+(\d+)\.\s+(.+?)\s*$/);
    if (h3) {
      flushPreamble();
      if (current) subsections.push(current);
      current = { index: Number(h3[1]), title: h3[2]!.trim(), paragraphs: [] };
      continue;
    }
    if (!current) {
      preamble.push(line);
      continue;
    }
    current.paragraphs.push(line);
  }
  flushPreamble();
  if (current) subsections.push(current);
  for (const sec of subsections) {
    const joined = sec.paragraphs.join("\n").trim();
    sec.paragraphs = joined
      ? joined
          .split(/\n{2,}/)
          .map((p) => p.replace(/\n/g, " ").trim())
          .filter(Boolean)
      : [];
  }
  return { heading, subsections };
}
function summarizeDefinition(text: string) {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?다])\s+/)[0]
    ?.trim() ?? text.trim();
}
function expandGlossaryAliases(term: string) {
  return term
    .split("/")
    .map((part) => part.trim())
    .flatMap((part) => part.split("·").map((item) => item.trim()))
    .map((part) => part.split(":")[0]!.trim())
    .filter(Boolean);
}
function buildGlossaryEntries(glossary: string): GlossaryEntry[] {
  const lines = glossary.replace(/\r\n/g, "\n").split("\n");
  const map = new Map<string, string>();
  const cellsOf = (line: string) =>
    line
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((cell) => cell.trim());
  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i]?.trim() ?? "";
    const match = raw.match(/^\*\*(.+?)\*\*$/);
    if (!match) continue;
    const term = match[1]!.trim();
    const descLines: string[] = [];
    let j = i + 1;
    while (j < lines.length) {
      const next = (lines[j] ?? "").trim();
      if (!next || next === "---" || next.startsWith("## ") || next.startsWith("**") || next.startsWith("|")) break;
      descLines.push(next);
      j += 1;
    }
    const summary = summarizeDefinition(descLines.join(" "));
    if (!summary) continue;
    for (const alias of expandGlossaryAliases(term)) {
      if (!map.has(alias)) map.set(alias, summary);
    }
    continue;
  }
  for (let i = 0; i < lines.length; i += 1) {
    const line = (lines[i] ?? "").trim();
    const next = (lines[i + 1] ?? "").trim();
    if (!/^\|.+\|$/.test(line) || !/^\|[-\s|:]+\|$/.test(next)) continue;
    let j = i + 2;
    while (j < lines.length && /^\|.*\|$/.test((lines[j] ?? "").trim())) {
      const cells = cellsOf(lines[j] ?? "");
      const termCell = cells[0]?.trim();
      const summaryCell = cells.find((cell, index) => index > 0 && cell.trim())?.trim();
      const extraCell = cells.find((cell, index) => index > 1 && cell.trim())?.trim();
      if (termCell && !map.has(termCell)) {
        map.set(termCell, summarizeDefinition([summaryCell, extraCell].filter(Boolean).join(". ")));
      }
      j += 1;
    }
    i = j - 1;
  }
  return [...map.entries()]
    .map(([term, summary]) => ({ term, summary }))
    .sort((a, b) => b.term.length - a.term.length);
}
function ChapterBlock({ chapter }: { chapter: NewYearSajuChapterView }) {
  const { subsections } = parseChapterBody(chapter.body);
  const id = `chapter-${chapter.chapter}`;
  const num = String(chapter.chapter).padStart(2, "0");
  return (
    <section id={id} className="ny-report-chapter scroll-mt-8">
      <div className="ny-report-chapter-head">
        <p className="ny-report-chapter-num" aria-hidden>
          {num}
        </p>
        <h2 className="ny-report-chapter-title">
          <span className="ny-report-chapter-label">제{chapter.chapter}장</span>
          {chapter.title}
        </h2>
      </div>
      <div className="ny-report-chapter-body">
        {subsections.map((sec) => (
          <div key={`${chapter.chapter}-${sec.index}-${sec.title}`} className="ny-report-section">
            <h3 className="ny-report-section-title">
              {sec.index > 0 ? (
                <>
                  <span className="ny-report-section-num">{sec.index}</span>
                  {sec.title}
                </>
              ) : (
                sec.title
              )}
            </h3>
            {sec.paragraphs.map((paragraph) => (
              <p key={paragraph.slice(0, 32)} className="ny-report-p">
                {paragraph}
              </p>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
function ElementBars({ elements }: { elements: { label: string; count: number }[] }) {
  const max = Math.max(1, ...elements.map((e) => e.count));
  return (
    <section className="ny-report-elements-wrap" aria-label="오행 분포">
      <p className="ny-report-visual-kicker">오행 분포</p>
      <div className="ny-report-elements">
        {elements.map((el) => {
          const style = ELEMENT_STYLE[el.label] ?? ELEMENT_STYLE["흙"];
          return (
            <div key={el.label} className="ny-report-element">
              <div className="ny-report-element-meta">
                <span className="ny-report-element-name">
                  <span className="ny-report-element-icon" aria-hidden style={{ background: style.bg }}>
                    {style.emoji}
                  </span>
                  <span className="ny-report-element-copy">
                    <span className="ny-report-element-label">{el.label}</span>
                    <span className="ny-report-element-desc">{style.desc}</span>
                  </span>
                </span>
                <span className="ny-report-element-count">{el.count}</span>
              </div>
              <div className="ny-report-element-track">
                <div className="ny-report-element-fill" style={{ width: `${(el.count / max) * 100}%`, background: style.fill }} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
function PillarStrip({ pillars }: { pillars: NewYearReportView["pillars"] }) {
  if (pillars.length === 0) return null;
  return (
    <section className="ny-report-pillars-wrap" aria-label="사주 원국">
      <p className="ny-report-visual-kicker">사주 원국</p>
      <div className="ny-report-pillars">
        {pillars.map((p) => (
          <div key={p.label} className="ny-report-pillar">
            <p className="ny-report-pillar-label">{p.label}</p>
            <p className="ny-report-pillar-help">{PILLAR_HELP[p.label] ?? "태어난 자리"}</p>
            <p className="ny-report-pillar-glyph">
              <span>{p.stem}</span>
              <span>{p.branch}</span>
            </p>
            <p className="ny-report-pillar-god">
              <span>{p.stemTenGod}</span>
              <span className="ny-report-pillar-sep" aria-hidden />
              <span>{p.branchTenGod}</span>
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

function daewoonRatingTone(rating: string): "good" | "ok" | "warn" | "mixed" | "plain" {
  if (rating === "유리") return "good";
  if (rating === "보통") return "ok";
  if (rating === "주의") return "warn";
  if (rating === "혼재") return "mixed";
  return "plain";
}

function DaewoonTable({ rows }: { rows: NewYearReportView["daewoonTable"] }) {
  if (rows.length === 0) return null;
  return (
    <section className="ny-report-daewoon-wrap" aria-label="대운 한눈에 보기">
      <p className="ny-report-visual-kicker">대운 한눈에 보기</p>
      <div className="ny-report-daewoon-scroll">
        <table className="ny-report-daewoon-table">
          <thead>
            <tr>
              <th scope="col">나이</th>
              <th scope="col">간지</th>
              <th scope="col">십성</th>
              <th scope="col">등급</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.age}-${row.ganji}`}>
                <td>{row.age}</td>
                <td>{row.ganji}</td>
                <td>{row.tenGod}</td>
                <td>
                  <span className={`ny-report-daewoon-rating ny-report-daewoon-rating--${daewoonRatingTone(row.rating)}`}>
                    <span className="ny-report-daewoon-rating-dot" aria-hidden />
                    {row.rating}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
function renderInline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    return <span key={index}>{part}</span>;
  });
}
function parseGlossaryTable(lines: string[]): { headers: string[]; rows: string[][] } {
  const cellsOf = (line: string) =>
    line
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((cell) => cell.trim());
  const headers = cellsOf(lines[0] ?? "");
  const rows = lines.slice(2).map(cellsOf).filter((row) => row.length > 0);
  return { headers, rows };
}
function renderGlossary(glossary: string): ReactNode[] {
  const lines = glossary.replace(/^#\s+사주 용어 쉽게 보기\s*/m, "").split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  let key = 0;
  while (i < lines.length) {
    const line = lines[i]?.trim() ?? "";
    if (!line || line === "---") {
      i += 1;
      continue;
    }
    if (line.startsWith("## ")) {
      out.push(
        <h3 key={`h2-${key++}`} className="ny-report-glossary-h2">
          {line.slice(3)}
        </h3>,
      );
      i += 1;
      continue;
    }
    if (/^\|.+\|$/.test(line) && /^\|[-\s|:]+\|$/.test((lines[i + 1] ?? "").trim())) {
      const tableLines: string[] = [lines[i]!, lines[i + 1]!];
      i += 2;
      while (i < lines.length && /^\|.*\|$/.test((lines[i] ?? "").trim())) {
        tableLines.push(lines[i]!);
        i += 1;
      }
      const table = parseGlossaryTable(tableLines);
      out.push(
        <div key={`table-${key++}`} className="ny-report-glossary-table-wrap">
          <table className="ny-report-glossary-table">
            <thead>
              <tr>
                {table.headers.map((header, index) => (
                  <th key={index}>{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex}>{renderInline(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (line.startsWith("**") && line.endsWith("**")) {
      out.push(
        <h4 key={`h4-${key++}`} className="ny-report-glossary-h4">
          {line.slice(2, -2)}
        </h4>,
      );
      i += 1;
      continue;
    }
    const chunk: string[] = [line];
    i += 1;
    while (i < lines.length) {
      const next = (lines[i] ?? "").trim();
      if (!next || next === "---" || next.startsWith("## ") || next.startsWith("**") || /^\|.+\|$/.test(next)) break;
      chunk.push(next);
      i += 1;
    }
    out.push(
      <p key={`p-${key++}`} className="ny-report-glossary-p">
        {renderInline(chunk.join(" "))}
      </p>,
    );
  }
  return out;
}
function GlossaryBox({
  glossary,
  glossaryEntries,
  detailsRef,
  searchInputRef,
}: {
  glossary: string;
  glossaryEntries: GlossaryEntry[];
  detailsRef?: RefObject<HTMLDetailsElement | null>;
  searchInputRef?: RefObject<HTMLInputElement | null>;
}) {
  if (!glossary.trim()) return null;
  const [query, setQuery] = useState("");
  const body = glossary.replace(/^#\s+사주 용어 쉽게 보기\s*/m, "").trim();
  const normalizedQuery = query.trim().toLowerCase();
  const results = normalizedQuery
    ? glossaryEntries.filter(
        (entry) => entry.term.toLowerCase().includes(normalizedQuery) || entry.summary.toLowerCase().includes(normalizedQuery),
      )
    : [];
  return (
    <details className="ny-report-glossary" ref={detailsRef}>
      <summary>
        <span className="ny-report-glossary-summary-main">
          <span className="ny-report-glossary-summary-icon" aria-hidden>
            📘
          </span>
          <span>사주 용어 쉽게 보기</span>
        </span>
        <span className="ny-report-glossary-summary-sub">낯선 단어가 나오면 먼저 뜻을 확인해 보세요</span>
      </summary>
      <div className="ny-report-glossary-body">
        <p className="ny-report-glossary-note">낯선 말이 나오면 여기서 먼저 뜻을 확인해 보세요.</p>
        <label className="ny-report-glossary-search">
          <span className="ny-report-glossary-search-icon" aria-hidden>
            🔎
          </span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="용어를 검색해 보세요"
            className="ny-report-glossary-search-input"
            ref={searchInputRef}
          />
        </label>
        {normalizedQuery ? (
          <div className="ny-report-glossary-results" aria-live="polite">
            {results.length > 0 ? (
              results.map((entry) => (
                <button
                  key={`${entry.term}-${entry.summary}`}
                  type="button"
                  className="ny-report-glossary-result"
                  onClick={() => setQuery(entry.term)}
                >
                  <span className="ny-report-glossary-result-term">{entry.term}</span>
                  <span className="ny-report-glossary-result-summary">{entry.summary}</span>
                </button>
              ))
            ) : (
              <p className="ny-report-glossary-empty">검색된 용어가 없습니다.</p>
            )}
          </div>
        ) : (
          <div className="ny-report-glossary-text">{renderGlossary(body)}</div>
        )}
      </div>
    </details>
  );
}
function GlossarySearchModal({
  open,
  onClose,
  glossaryEntries,
}: {
  open: boolean;
  onClose: () => void;
  glossaryEntries: GlossaryEntry[];
}) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    window.setTimeout(() => inputRef.current?.focus(), 20);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, open]);
  if (!open) return null;
  const normalizedQuery = query.trim().toLowerCase();
  const results = normalizedQuery
    ? glossaryEntries.filter(
        (entry) => entry.term.toLowerCase().includes(normalizedQuery) || entry.summary.toLowerCase().includes(normalizedQuery),
      )
    : glossaryEntries.slice(0, 12);
  return (
    <div className="ny-report-glossary-modal" role="dialog" aria-modal="true" aria-label="사전 검색">
      <button type="button" className="ny-report-glossary-modal-backdrop" aria-label="사전 검색 닫기" onClick={onClose} />
      <div className="ny-report-glossary-modal-panel">
        <div className="ny-report-glossary-modal-head">
          <p className="ny-report-glossary-modal-title">사전 검색</p>
          <button type="button" className="ny-report-glossary-modal-close" onClick={onClose} aria-label="닫기">
            ×
          </button>
        </div>
        <label className="ny-report-glossary-search">
          <span className="ny-report-glossary-search-icon" aria-hidden>
            🔎
          </span>
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="용어를 검색해 보세요"
            className="ny-report-glossary-search-input"
          />
        </label>
        <div className="ny-report-glossary-results" aria-live="polite">
          {results.length > 0 ? (
            results.map((entry) => (
              <div key={`${entry.term}-${entry.summary}`} className="ny-report-glossary-result">
                <span className="ny-report-glossary-result-term">{entry.term}</span>
                <span className="ny-report-glossary-result-summary">{entry.summary}</span>
              </div>
            ))
          ) : (
            <p className="ny-report-glossary-empty">검색된 용어가 없습니다.</p>
          )}
        </div>
      </div>
    </div>
  );
}
export function NewYearReportScreen({ report }: { report: NewYearReportView }) {
  const glossaryEntries = useMemo(() => buildGlossaryEntries(report.glossary), [report.glossary]);
  const glossaryRef = useRef<HTMLDetailsElement>(null);
  const glossarySearchRef = useRef<HTMLInputElement>(null);
  const [isGlossaryModalOpen, setIsGlossaryModalOpen] = useState(false);
  const chaptersByPart = REPORT_PARTS.map((part) => ({
    part,
    chapters: report.chapters.filter((c) => c.chapter >= part.from && c.chapter <= part.to),
  })).filter((g) => g.chapters.length > 0);
  const openGlossarySearch = () => {
    setIsGlossaryModalOpen(true);
  };
  return (
    <article className="ny-report">
      <header className="ny-report-hero">
        <div className="ny-report-hero-top">
          <ReportPdfButton fileName={`${report.name}님_종합리포트`} />
        </div>
        <h1 className="ny-report-hero-title">{NEWYEAR_RESULT_TITLE(report.name)}</h1>
        <p className="ny-report-hero-meta">
          {report.dayPillarName}
          <span className="ny-report-dot" aria-hidden />
          {report.birthLabel}
        </p>
      </header>
      <GlossaryBox
        glossary={report.glossary}
        glossaryEntries={glossaryEntries}
        detailsRef={glossaryRef}
        searchInputRef={glossarySearchRef}
      />
      <div className="ny-report-visual">
        <PillarStrip pillars={report.pillars} />
        <ElementBars elements={report.elements} />
        <DaewoonTable rows={report.daewoonTable} />
      </div>
      <nav className="ny-report-toc" aria-label="목차">
        <p className="ny-report-toc-kicker">Contents</p>
        {chaptersByPart.map(({ part, chapters }) => (
          <div key={part.id} className="ny-report-toc-part">
            <p className="ny-report-toc-part-title">{part.title}</p>
            <ol className="ny-report-toc-list">
              {chapters.map((chapter) => (
                <li key={chapter.chapter}>
                  <a href={`#chapter-${chapter.chapter}`}>
                    <span className="ny-report-toc-num">{String(chapter.chapter).padStart(2, "0")}</span>
                    <span>{chapter.title}</span>
                  </a>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </nav>
      {chaptersByPart.map(({ part, chapters }, partIndex) => (
        <div key={part.id}>
          <div className="ny-report-part" id={`part-${part.id}`}>
            <p className="ny-report-part-kicker">Part {String(partIndex + 1).padStart(2, "0")}</p>
            <p className="ny-report-part-title">{part.title}</p>
          </div>
          {chapters.map((chapter) => (
            <ChapterBlock key={chapter.chapter} chapter={chapter} />
          ))}
        </div>
      ))}
      <footer className="ny-report-foot">
        <p className="ny-report-disclaimer">{report.disclaimer}</p>
      </footer>
      <button type="button" className="ny-report-glossary-fab" onClick={openGlossarySearch} aria-label="사전 검색 열기">
        <span aria-hidden>📘</span>
      </button>
      <GlossarySearchModal open={isGlossaryModalOpen} onClose={() => setIsGlossaryModalOpen(false)} glossaryEntries={glossaryEntries} />
    </article>
  );
}
