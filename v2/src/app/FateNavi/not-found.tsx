import Link from "next/link";
import { NewYearShell } from "@/components/newyear/NewYearShell";
import { StickyFormCta } from "@/components/newyear/StickyFormCta";

export default function FateNaviNotFound() {
  return (
    <NewYearShell theme="premium" showFooter={false}>
      <div className="ny-afterpay">
        <div className="ny-afterpay-panel">
          <div className="ny-afterpay-intro">
            <p className="ny-en">Page not found</p>
            <h1 className="ny-afterpay-title">
              찾으시는 페이지가
              <br />
              없습니다
            </h1>
            <p className="ny-afterpay-lead">
              주소가 잘못되었거나, 열람할 수 없는 리포트일 수 있습니다.
            </p>
          </div>
          <div className="ny-afterpay-divider" aria-hidden />
        </div>
        <StickyFormCta>
          <Link href="/FateNavi" className="ny-cta">
            처음으로
          </Link>
        </StickyFormCta>
      </div>
    </NewYearShell>
  );
}
