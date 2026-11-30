import type { Metadata } from "next";
import { Suspense } from "react";
import { NewYearAnalyzing } from "@/components/newyear/NewYearAnalyzing";
import { NewYearShell } from "@/components/newyear/NewYearShell";

export const metadata: Metadata = {
  title: "사주를 정리하는 중",
  robots: { index: false, follow: false },
};

export default function FateNaviAnalyzingPage() {
  return (
    <NewYearShell
      theme="premium"
      tone="ink"
      showFooter={false}
      headerBanner="/images/fatenavi4/checkout-hero.jpg"
    >
      <Suspense fallback={<div className="ny-form min-h-[40vh]" aria-hidden />}>
        <NewYearAnalyzing theme="premium" />
      </Suspense>
    </NewYearShell>
  );
}
