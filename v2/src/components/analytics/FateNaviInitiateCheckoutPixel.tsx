"use client";

import { useEffect } from "react";
import { trackMeta } from "@/lib/client/metaPixel";

type FateNaviInitiateCheckoutPixelProps = {
  token: string;
  /** 화면에 보이는 결제 예정 금액(원). */
  value: number;
  /** 1인=1, 2인=2 */
  numItems: number;
};

/**
 * FateNavi 체크아웃 마운트 시 InitiateCheckout 1회.
 * localStorage(`initiate_checkout_${token}`)로 새로고침·뒤로가기 중복을 막는다.
 */
export function FateNaviInitiateCheckoutPixel({
  token,
  value,
  numItems,
}: FateNaviInitiateCheckoutPixelProps) {
  useEffect(() => {
    if (!token || !Number.isFinite(value) || value <= 0) return;
    const key = `initiate_checkout_${token}`;
    try {
      if (localStorage.getItem(key)) return;
      trackMeta(
        "InitiateCheckout",
        {
          value,
          currency: "KRW",
          content_name: "FateNavi",
          content_ids: ["fatenavi_allinone"],
          content_type: "product",
          num_items: numItems,
        },
        `checkout_${token}`,
      );
      localStorage.setItem(key, "1");
    } catch {
      // 광고 픽셀·스토리지 실패가 결제를 막으면 안 된다.
    }
  }, [token, value, numItems]);

  return null;
}
