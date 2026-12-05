"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { StickyFormCta } from "@/components/newyear/StickyFormCta";
import { ButtonLink } from "@/components/ui/Button";
import { LogoMark } from "@/components/ui/LogoMark";
import { trackKarrotPurchase } from "@/lib/client/karrotPixel";
import { trackMetaPurchase } from "@/lib/client/metaPixel";
import { DETAILED_REPORT_PRICE } from "@/lib/constants/service";

const POLL_MS = 2000;
const GIVE_UP_MS = 3 * 60 * 1000;

/** 페이앱 returnurl 착지. 웹훅으로 결제가 반영될 때까지 기다린다. */
export function PaymentReturn({ token, orderId }: { token: string; orderId: string }) {
  const router = useRouter();
  const [timedOut, setTimedOut] = useState(false);
  const tracked = useRef(false);
  const newyear = orderId.startsWith("ny_");

  useEffect(() => {
    let active = true;
    const startedAt = Date.now();
    const poll = async () => {
      while (active) {
        if (Date.now() - startedAt > GIVE_UP_MS) {
          setTimedOut(true);
          return;
        }
        try {
          const response = await fetch(`/api/analysis/${token}`, { cache: "no-store" });
          const data = (await response.json().catch(() => ({}))) as { paid?: boolean; product?: string };
          if (data.paid) {
            // paid 퍼널은 결제 웹훅에서 서버가 찍는다. 여기선 픽셀만 보낸다.
            if (!tracked.current && data.product !== "newyear2027") {
              tracked.current = true;
              trackKarrotPurchase();
              trackMetaPurchase(DETAILED_REPORT_PRICE, orderId);
            }
            // FateNavi 직결제: 결제 확인 후 리포트 대기(AfterPay) 화면
            router.replace(
              data.product === "newyear2027"
                ? `/FateNavi/report/${token}`
                : `/report/${token}`,
            );
            return;
          }
        } catch {
          // 다음 폴링에서 다시 시도
        }
        await new Promise((resolve) => window.setTimeout(resolve, POLL_MS));
      }
    };
    void poll();
    return () => {
      active = false;
    };
  }, [token, orderId, router]);

  if (timedOut) {
    if (newyear) {
      return (
        <div className="ny-afterpay">
          <div className="ny-afterpay-panel">
            <div className="ny-afterpay-intro">
              <h1 className="ny-afterpay-title">결제 확인이 지연되고 있습니다</h1>
              <p className="ny-afterpay-lead">
                결제가 끝났다면 잠시 후 리포트 페이지에서 확인할 수 있어요.
                <br />
                이메일도 함께 확인해 주세요.
              </p>
            </div>
            <div className="ny-afterpay-divider" aria-hidden />
          </div>
          <StickyFormCta>
            <a href={`/FateNavi/report/${token}`} className="ny-cta">
              리포트 확인하기
            </a>
          </StickyFormCta>
        </div>
      );
    }
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-8 py-20 text-center">
        <div className="flex flex-col gap-3">
          <h1 className="font-serif text-2xl font-light">결제 확인이 지연되고 있습니다</h1>
          <p className="text-sm leading-relaxed text-mist">
            결제가 끝났다면 잠시 후 리포트 페이지에서 확인할 수 있어요.
            <br />
            이메일도 함께 확인해 주세요.
          </p>
        </div>
        <div className="flex w-full max-w-xs flex-col gap-3">
          <ButtonLink href={`/report/${token}`}>리포트 확인하기</ButtonLink>
          <ButtonLink href={`/result/${token}`} variant="ghost">
            결과로 돌아가기
          </ButtonLink>
        </div>
      </div>
    );
  }

  if (newyear) {
    return (
      <div className="ny-afterpay">
        <div className="ny-afterpay-panel">
          <div className="ny-afterpay-intro">
            <h1 className="ny-afterpay-title">결제를 확인하고 있습니다</h1>
            <p className="ny-afterpay-lead">
              확인이 끝나면 프리미엄 사주 풀이로 이어집니다.
              <br />
              이 화면을 닫지 말고 잠시만 기다려주세요.
            </p>
          </div>
          <div className="ny-afterpay-divider" aria-hidden />
          <section className="ny-afterpay-progress" aria-live="polite">
            <div className="ny-afterpay-progress-head">
              <span className="ny-afterpay-badge">진행 중</span>
              <h2 className="ny-afterpay-progress-title">결제 확인</h2>
            </div>
            <ol className="ny-afterpay-steps">
              <li className="ny-afterpay-step is-active">
                <span className="ny-afterpay-step-icon" aria-hidden>
                  <span className="ny-afterpay-step-icon-inner">
                    <svg className="ny-afterpay-spinner" viewBox="0 0 20 20" fill="none">
                      <circle cx="10" cy="10" r="8.25" stroke="currentColor" strokeWidth="1.25" opacity="0.28" />
                      <path
                        d="M10 1.75a8.25 8.25 0 0 1 8.25 8.25"
                        stroke="currentColor"
                        strokeWidth="1.25"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>
                </span>
                <span className="ny-afterpay-step-label">결제 및 정보 확인</span>
                <span className="ny-afterpay-step-state">확인 중</span>
              </li>
            </ol>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 py-20 text-center">
      <LogoMark size={64} className="animate-breathe" />
      <div className="flex flex-col gap-3">
        <h1 className="font-serif text-2xl font-light">결제를 확인하고 있습니다</h1>
        <p className="text-sm leading-relaxed text-mist">
          확인이 끝나면 당신의 도화력이 보여집니다.
          <br />
          이 화면을 닫지 말고 잠시만 기다려주세요.
        </p>
      </div>
    </div>
  );
}
