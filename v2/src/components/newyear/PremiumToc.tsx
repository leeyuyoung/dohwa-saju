"use client";

import { useState } from "react";
import { PREMIUM_TOC_PARTS } from "@/lib/constants/newyear";

export function PremiumToc() {
  const [openKey, setOpenKey] = useState<string | null>(null);

  let chapterNo = 0;

  return (
    <div className="ny-premium-toc-parts">
      {PREMIUM_TOC_PARTS.map((part) => (
        <div key={part.part} className="ny-premium-toc-part">
          <h3 className="ny-premium-toc-part-title">
            <span className="ny-premium-toc-diamond" aria-hidden />
            <span>
              제{part.part}부. {part.title}
            </span>
          </h3>
          {part.part === 3 ? (
            <p className="ny-premium-toc-part-note">고민란에 입력한 분만 제공됩니다</p>
          ) : null}
          <ul className="ny-premium-toc-chapters">
            {part.chapters.map((chapter) => {
              chapterNo += 1;
              const key = `${part.part}-${chapter.title}`;
              const open = openKey === key;
              const num = String(chapterNo).padStart(2, "0");

              return (
                <li key={key} className={open ? "is-open" : undefined}>
                  <button
                    type="button"
                    className="ny-premium-toc-chapter-btn"
                    aria-expanded={open}
                    onClick={() => setOpenKey(open ? null : key)}
                  >
                    <span className="ny-premium-toc-num">{num}</span>
                    <span className="ny-premium-toc-chapter-title">{chapter.title}</span>
                    <span className="ny-premium-toc-chevron" aria-hidden>
                      {open ? "−" : "+"}
                    </span>
                  </button>
                  {open ? (
                    <ol className="ny-premium-toc-sections">
                      {chapter.sections.map((section, index) => (
                        <li key={section}>
                          <span className="ny-premium-toc-section-num">{index + 1}.</span>
                          <span>{section}</span>
                        </li>
                      ))}
                    </ol>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
