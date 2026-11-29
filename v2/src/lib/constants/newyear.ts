/** 운명내비 종합사주. 도화 연애 리포트와 상품만 다르고 결제·저장 인프라는 공유한다. */
export const PRODUCT_DOHWA = "dohwa" as const;
export const PRODUCT_NEWYEAR = "newyear2027" as const;

export type ProductId = typeof PRODUCT_DOHWA | typeof PRODUCT_NEWYEAR;

/** 저장 행에 product가 없으면 기존 도화 리포트다. */
export function productOf(record: { product?: ProductId | null }): ProductId {
  return record.product === PRODUCT_NEWYEAR ? PRODUCT_NEWYEAR : PRODUCT_DOHWA;
}

export const NEWYEAR_BRAND = "운명내비";
export const NEWYEAR_ORDER_NAME = "운명내비 종합사주";
export const NEWYEAR_RESULT_TITLE = (name: string) => `${name}님의 종합 리포트`;
export const NEWYEAR_SLOGAN = "좋은 말만 하지 않습니다. 길을 알려드립니다.";
export const NEWYEAR_PROMISES = [
  "나쁜 구간도 말한다",
  "명리학 근거를 댄다",
  "해결책까지 준다",
] as const;

/** 결제·표시에 쓰는 런칭가. */
export const NEWYEAR_REPORT_PRICE = 19900;
/** 2인 팩 결제·표시가. */
export const NEWYEAR_REPORT_PRICE_DUO = 34900;
/** 화면 비교용 정가. */
export const NEWYEAR_LIST_PRICE = 89900;
/** 2인 팩 화면 비교용 정가. */
export const NEWYEAR_LIST_PRICE_DUO = 179800;
export const NEWYEAR_ORDER_NAME_DUO = "프리미엄 종합사주 2인";
export type NewyearCheckoutPack = "solo" | "duo";
export const NEWYEAR_ALLOWED_AMOUNTS = [NEWYEAR_REPORT_PRICE, NEWYEAR_REPORT_PRICE_DUO] as const;

/**
 * CTA 위 “N명 풀이 중” 표시.
 * 런칭 전 고정값. 서비스 오픈 후 실제 수치로 교체한다.
 */
export const NEWYEAR_READING_COUNT_DISPLAY = 2314;

/** 배포 직전에 true로 켠다. false면 무료결과 결제 CTA·공통 checkout을 열지 않는다. */
export const NEWYEAR_CHECKOUT_OPEN = false;

/**
 * FateNavi 직결제(정보입력→결제→리포트)용 주문 허용.
 * true여도 FateNavi2/3 무료결과 결제 CTA는 NEWYEAR_CHECKOUT_OPEN이 연다.
 */
export const NEWYEAR_DIRECT_PAY_OPEN = true;

/** 세운 계산 범위. AI 스키마 years 길이와 맞춘다. */
export const NEWYEAR_YEAR_FROM = 2027;
export const NEWYEAR_YEAR_TO = 2037;

/** 경로 타임라인에 보이는 앞으로 10년. */
export const NEWYEAR_ROUTE_FROM = 2027;
export const NEWYEAR_ROUTE_TO = 2036;

export const NEWYEAR_CHAPTERS = [
  { key: "summary", title: "경로 요약", blurb: "강점·주의 구간·핵심 갈림길 한 장", en: "Route Summary" },
  { key: "origin", title: "출발지 점검", blurb: "타고난 기질과 사주 구조", en: "Starting Point" },
  { key: "now", title: "현재 위치", blurb: "지금 대운과 올해 결산", en: "Where I Stand" },
  { key: "arc", title: "전체 경로", blurb: "대운 흐름과 인생 3대 전환점", en: "Life Arc" },
  { key: "years", title: "구간별 안내", blurb: "2027~2036 매년 운세", en: "Year by Year" },
  { key: "destinations", title: "목적지별 분석", blurb: "돈·직업, 결혼·인연, 자식, 건강", en: "Destinations" },
  { key: "detours", title: "정체 구간과 우회로", blurb: "나쁜 운과 해결책", en: "Detours" },
  { key: "manual", title: "운전 수칙", blurb: "성공법칙·행동 원칙·체크리스트", en: "Driver Manual" },
] as const;

/** FateNavi(프리미엄) 랜딩·미리보기용 목차. 실제 AI 생성 장은 NEWYEAR_CHAPTERS. */
export const PREMIUM_TOC_PARTS = [
  {
    part: 1,
    title: "평생 종합사주",
    chapters: [
      {
        title: "나의 타고난 사주",
        sections: [
          "사주팔자와 원국 구성",
          "일간과 일주의 특성",
          "음양오행 분석",
          "신강·신약 분석",
          "격국 분석",
          "용신·희신·기신 분석",
          "십성 구성과 배치",
          "십이운성 분석",
          "천간·지지의 합충형파해 및 신살 분석",
          "사주 원국 종합 해석",
        ],
      },
      {
        title: "타고난 성격과 기질",
        sections: [
          "겉으로 보이는 모습과 실제 내면",
          "타고난 성격과 본성",
          "나의 강점과 선천적인 재능",
          "내가 가진 약점과 취약한 부분",
          "감정 표현과 스트레스 반응",
          "사고방식과 의사결정 성향",
          "인간관계에서 나타나는 행동 패턴",
          "타고난 매력과 사람을 끄는 요소",
          "나의 기질을 가장 잘 활용하는 방법",
        ],
      },
      {
        title: "나의 평생 운명과 100년 인생",
        sections: [
          "나의 평생 운세 총평",
          "타고난 인생의 큰 방향과 흐름",
          "초년운: 유년기와 성장 환경",
          "청소년운: 학업과 재능의 발현",
          "청년운: 진로와 사회 진출",
          "30대 운세: 사회적 기반과 인생의 변화",
          "40대 운세: 사회적 성취와 중년의 흐름",
          "50대 운세: 중년의 전성기와 인생의 변화",
          "60대 운세: 노후 기반과 생활의 변화",
          "70대 운세: 말년의 생활과 가족운",
          "80~90대 운세: 인생 후반의 흐름",
          "평생 운세의 상승기·정체기·변화기",
          "인생에서 중요한 운명의 전환점",
        ],
      },
      {
        title: "대운 정밀 분석",
        sections: [
          "나의 대운 시작 시점과 순서",
          "평생 대운의 전체 구성",
          "각 대운의 오행과 십성 변화",
          "대운별 원국과의 상호작용",
          "대운이 교체되는 시기의 특징",
          "나에게 유리하게 작용하는 대운과 그 이유",
          "주의가 필요한 대운과 그 이유",
          "대운별 핵심 과제와 대응 방향",
        ],
      },
      {
        title: "재물운 정밀 분석",
        sections: [
          "타고난 재물복과 재물 그릇",
          "정재·편재로 보는 재물 성향",
          "돈을 버는 능력과 소득 창출 방식",
          "돈을 모으는 능력과 소비 성향",
          "사업과 투자에 대한 타고난 성향",
          "재물 축적과 자산 형성의 특징",
          "돈이 새어나가는 원인과 반복되는 습관",
          "부동산·자산 형성과 관련된 재물운",
          "평생 재물운 종합 분석",
        ],
      },
      {
        title: "직업운과 사회적 성공",
        sections: [
          "타고난 직업적 기질과 적성",
          "사주로 보는 재능과 업무 능력",
          "나에게 잘 맞는 직업과 분야",
          "조직생활과 독립적인 일 중 유리한 방향",
          "직장생활과 조직 내 역할의 특징",
          "승진과 사회적 지위에 관한 운",
          "사업운과 창업 적성",
          "전문직·기술직·기획직 등 직업적 성향",
          "사회적 명예와 인정의 운",
          "평생 직업운 종합 분석",
        ],
      },
      {
        title: "연애운과 결혼운",
        sections: [
          "타고난 연애 성향과 이성관",
          "이성에게 비치는 나의 매력",
          "내가 선호하는 이성의 특징",
          "반복되는 연애 패턴과 관계의 문제",
          "연애에서 나타나는 장점과 약점",
          "배우자궁으로 보는 결혼생활의 특징",
          "배우자성으로 보는 인연의 특징",
          "나와 잘 맞는 배우자의 성향",
          "결혼생활에서 주의해야 할 부분",
          "연애 관계의 변화와 인연의 지속성",
          "평생 연애운과 배우자운 종합 분석",
        ],
      },
      {
        title: "가족운과 자녀운",
        sections: [
          "부모와의 인연 및 부모운",
          "성장 환경이 나에게 미친 영향",
          "형제자매와의 관계",
          "가족 안에서 나의 역할과 책임",
          "자녀궁으로 보는 자녀와의 인연",
          "자녀와의 관계 및 자녀운",
          "자녀 양육과 관련된 성향",
          "가족을 통해 들어오는 도움과 부담",
          "평생 가족운 종합 분석",
        ],
      },
      {
        title: "인간관계와 귀인운",
        sections: [
          "타고난 대인관계 성향",
          "천을귀인·천덕귀인 등 주요 귀인성 분석",
          "나를 도와주는 귀인과 조력자의 특징",
          "인간관계에서 주의해야 할 유형",
          "구설수와 대인 갈등의 원인",
          "동업과 사업 파트너 운",
          "평생 인간관계와 귀인운 종합 분석",
        ],
      },
      {
        title: "건강운과 신체적 취약점",
        sections: [
          "오행으로 보는 신체적 특성",
          "오행의 과다와 부족에 따른 관리 포인트",
          "장부와 신체 부위별 전통적 해석",
          "타고난 체력과 에너지의 특징",
          "스트레스와 건강의 관계",
          "건강관리에 유의해야 할 부분",
          "평생 건강운 종합 분석",
        ],
      },
      {
        title: "앞으로의 10년과 미래 운세",
        sections: [
          "앞으로 10년의 연도별 운세 총평",
          "해마다 달라지는 세운과 원국의 상호작용",
          "연도별 운세의 상승·정체·하락 흐름",
          "인생의 주요 전환점이 찾아오는 해",
          "새로운 기회와 도전을 고려할 시기",
          "신중한 판단이 필요한 시기",
          "앞으로 10년의 핵심 변화와 방향",
        ],
      },
    ],
  },
  {
    part: 2,
    title: "2027년 정미년 신년운세",
    chapters: [
      {
        title: "2027년 정미년 종합운",
        sections: [
          "정미년의 간지와 오행적 특징",
          "나의 원국과 정미년의 상호작용",
          "2027년 전체 운세 총평",
          "2027년 나에게 가장 강하게 작용하는 기운",
          "2027년 운세의 상승과 하락 흐름",
          "2027년 주요 기회와 변화",
          "2027년 주의해야 할 일과 시기",
        ],
      },
      {
        title: "2027년 분야별 정밀 운세",
        sections: [
          "2027년 재물운과 금전 흐름",
          "2027년 직업운과 사업운",
          "2027년 이직·취업·승진운",
          "2027년 연애운과 새로운 인연",
          "2027년 결혼운과 배우자운",
          "2027년 가족운과 자녀운",
          "2027년 인간관계와 귀인운",
          "2027년 건강운과 주의사항",
          "2027년 학업·시험·자격증운",
        ],
      },
      {
        title: "2027년 월별 운세",
        sections: [
          "1월 월운",
          "2월 월운",
          "3월 월운",
          "4월 월운",
          "5월 월운",
          "6월 월운",
          "7월 월운",
          "8월 월운",
          "9월 월운",
          "10월 월운",
          "11월 월운",
          "12월 월운",
        ],
      },
    ],
  },
  {
    part: 3,
    title: "현재 고민 맞춤 해석",
    chapters: [
      {
        title: "지금 나에게 필요한 사주 해답",
        sections: [
          "지금 고민이 발생한 사주적 배경",
          "현재 선택할 수 있는 방향별 특징과 흐름",
          "지금 시작하면 유리한 일",
          "신중하게 접근해야 할 일",
          "고민과 관련된 기회가 찾아오는 시기",
          "나에게 전하는 맞춤형 최종 조언",
        ],
      },
    ],
  },
] as const;
