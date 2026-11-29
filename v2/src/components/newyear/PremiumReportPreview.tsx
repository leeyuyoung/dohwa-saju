"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";

const PREVIEW_VERSION = "blur13";

const PREVIEW_PAGES = [
  { src: "/images/fatenavi4/report-preview/01-cover.png", alt: "리포트 표지" },
  { src: "/images/fatenavi4/report-preview/02-pillars.png", alt: "사주 원국과 오행 분포" },
  { src: "/images/fatenavi4/report-preview/03-daewoon.png", alt: "대운 한눈에 보기" },
  { src: "/images/fatenavi4/report-preview/04-ch01.png", alt: "제1장 나의 타고난 사주" },
  { src: "/images/fatenavi4/report-preview/05-ch02.png", alt: "제2장 타고난 성격과 기질" },
  { src: "/images/fatenavi4/report-preview/06-ch03.png", alt: "제3장 나의 평생 운명과 100년 인생" },
  { src: "/images/fatenavi4/report-preview/07-ch04.png", alt: "제4장 대운 정밀 분석" },
  { src: "/images/fatenavi4/report-preview/08-ch05.png", alt: "제5장 재물운 정밀 분석" },
  { src: "/images/fatenavi4/report-preview/09-ch06.png", alt: "제6장 직업운과 사회적 성공" },
  { src: "/images/fatenavi4/report-preview/10-ch07.png", alt: "제7장 연애운과 결혼운" },
  { src: "/images/fatenavi4/report-preview/11-ch12.png", alt: "제12장 2027년 정미년 종합운" },
  { src: "/images/fatenavi4/report-preview/12-ch14.png", alt: "제14장 2027년 월별 운세" },
  { src: "/images/fatenavi4/report-preview/13-ch15.png", alt: "제15장 지금 나에게 필요한 사주 해답" },
].map((page) => ({ ...page, src: `${page.src}?v=${PREVIEW_VERSION}` }));

export function PremiumReportPreview() {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [mounted, setMounted] = useState(false);
  const active = activeIndex === null ? null : PREVIEW_PAGES[activeIndex];

  const close = useCallback(() => setActiveIndex(null), []);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (activeIndex === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "ArrowLeft") {
        setActiveIndex((i) => (i === null ? i : (i + PREVIEW_PAGES.length - 1) % PREVIEW_PAGES.length));
      }
      if (event.key === "ArrowRight") {
        setActiveIndex((i) => (i === null ? i : (i + 1) % PREVIEW_PAGES.length));
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [activeIndex, close]);

  const lightbox =
    mounted && active && activeIndex !== null
      ? createPortal(
          <div className="ny-premium-preview-lightbox" role="dialog" aria-modal="true" aria-label={active.alt}>
            <button type="button" className="ny-premium-preview-lightbox-backdrop" aria-label="닫기" onClick={close} />
            <div className="ny-premium-preview-lightbox-stage">
              <button type="button" className="ny-premium-preview-lightbox-close" aria-label="닫기" onClick={close}>
                ×
              </button>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={active.src} alt={active.alt} className="ny-premium-preview-lightbox-img" />
              <div className="ny-premium-preview-lightbox-nav">
                <button
                  type="button"
                  className="ny-premium-preview-lightbox-arrow"
                  aria-label="이전"
                  onClick={() =>
                    setActiveIndex((i) => (i === null ? i : (i + PREVIEW_PAGES.length - 1) % PREVIEW_PAGES.length))
                  }
                >
                  ‹
                </button>
                <span className="ny-premium-preview-lightbox-count">
                  {activeIndex + 1} / {PREVIEW_PAGES.length}
                </span>
                <button
                  type="button"
                  className="ny-premium-preview-lightbox-arrow"
                  aria-label="다음"
                  onClick={() => setActiveIndex((i) => (i === null ? i : (i + 1) % PREVIEW_PAGES.length))}
                >
                  ›
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <section className="ny-premium-preview" aria-label="리포트 미리보기">
      <div className="ny-premium-preview-head">
        <h2 className="ny-premium-preview-title">미리보기</h2>
        <p className="ny-premium-preview-lead">좌우로 넘겨 실제 리포트 구성을 확인하세요</p>
      </div>
      <div className="ny-premium-preview-scroll" tabIndex={0}>
        {PREVIEW_PAGES.map((page, index) => (
          <button
            key={page.src}
            type="button"
            className="ny-premium-preview-card"
            aria-label={`${page.alt} 크게 보기`}
            onClick={() => setActiveIndex(index)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={page.src} alt={page.alt} loading={index < 2 ? "eager" : "lazy"} decoding="async" />
          </button>
        ))}
      </div>
      {lightbox}
    </section>
  );
}
