"use client";

import { useEffect, useRef, useState } from "react";

const DURATION_MS = 2 * 60 * 1000;

function formatRemain(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** 결제 CTA 위 빨간 할인 바. 페이지 진입 후 2분 동안 줄어든다. */
export function CheckoutDiscountProgress() {
  const startedAt = useRef<number | null>(null);
  const [remainMs, setRemainMs] = useState(DURATION_MS);

  useEffect(() => {
    startedAt.current = Date.now();
    const tick = () => {
      const start = startedAt.current ?? Date.now();
      const elapsed = Date.now() - start;
      // 2분이 끝나면 같은 구간을 다시 채운다.
      if (elapsed >= DURATION_MS) {
        startedAt.current = Date.now();
        setRemainMs(DURATION_MS);
        return;
      }
      setRemainMs(DURATION_MS - elapsed);
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, []);

  const ratio = Math.min(1, Math.max(0, remainMs / DURATION_MS));
  const label = formatRemain(remainMs);

  return (
    <div
      className="ny-checkout-discount-bar"
      role="status"
      aria-live="polite"
      aria-label={`할인 마감까지 ${label}`}
    >
      <div className="ny-checkout-discount-bar-meta">
        <span>할인 마감까지</span>
        <span className="ny-checkout-discount-bar-time">{label}</span>
      </div>
      <div className="ny-checkout-discount-bar-track" aria-hidden>
        <div className="ny-checkout-discount-bar-fill" style={{ width: `${ratio * 100}%` }} />
      </div>
    </div>
  );
}
