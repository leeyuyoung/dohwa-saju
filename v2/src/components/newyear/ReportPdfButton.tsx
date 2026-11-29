"use client";

import { useState } from "react";

/** 브라우저 인쇄 대화상자로 PDF 저장. 한글·세리프 스타일을 그대로 살린다. */
export function ReportPdfButton({ fileName }: { fileName: string }) {
  const [busy, setBusy] = useState(false);

  return (
    <button
      type="button"
      className="ny-report-pdf-btn"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        const previous = document.title;
        document.title = fileName;
        const done = () => {
          document.title = previous;
          setBusy(false);
          window.removeEventListener("afterprint", done);
        };
        window.addEventListener("afterprint", done);
        // 일부 브라우저는 afterprint를 안 보내므로 타임아웃 백업
        window.setTimeout(done, 60_000);
        window.print();
      }}
    >
      {busy ? "준비 중…" : "PDF로 저장"}
    </button>
  );
}
