"use client";

import { useEffect } from "react";
import { trackMeta } from "@/lib/client/metaPixel";

type FateNaviPurchasePixelProps = {
  token: string;
  /** 할인 반영 후 실결제 금액(원). */
  value: number;
  orderId: string;
  /** 1인=1, 2인=2 */
  numItems: number;
};

/**
 * FateNavi 리포트 페이지 마운트 시 Purchase 1회.
 * localStorage(`purchased_${token}`)로 새로고침 중복을 막는다.
 */
export function FateNaviPurchasePixel({ token, value, orderId, numItems }: FateNaviPurchasePixelProps) {
  useEffect(() => {
    if (!token || !orderId || !Number.isFinite(value) || value <= 0) return;
    const key = `purchased_${token}`;
    try {
      if (localStorage.getItem(key)) return;
      trackMeta(
        "Purchase",
        {
          value,
          currency: "KRW",
          content_name: "FateNavi",
          content_ids: ["fatenavi_allinone"],
          content_type: "product",
          num_items: numItems,
        },
        `order_${orderId}`,
      );
      localStorage.setItem(key, "1");
    } catch {
      // 광고 픽셀·스토리지 실패가 리포트를 막으면 안 된다.
    }
  }, [token, value, orderId, numItems]);

  return null;
}
