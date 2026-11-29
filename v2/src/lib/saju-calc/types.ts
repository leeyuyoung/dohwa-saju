/**
 * 순수 코드 사주 계산 입·출력.
 * dayBoundary: joja → manseryeok 'jasi', yaja → 'splitJasi'
 */

export type SajuCalcGender = "male" | "female";
export type SajuCalcCalendar = "solar" | "lunar";
/**
 * 조자시(joja): 23:00~23:59에 일주를 다음날로 넘김, 시주 천간도 다음날 일간
 * 야자시(yaja): 23:00~23:59에 일주는 당일 유지, 시주 천간만 다음날 일간
 */
export type SajuCalcDayBoundary = "yaja" | "joja";

export type SajuCalcInput = {
  gender: SajuCalcGender;
  calendarType: SajuCalcCalendar;
  isLeapMonth?: boolean;
  year: number;
  month: number;
  day: number;
  /** null = 시간 모름 */
  hour: number | null;
  minute: number | null;
  /** 동경. 기본 manseryeok DEFAULT_LONGITUDE(127.5) */
  longitude?: number;
  /**
   * 균시차(Equation of Time) 적용. 기본 false — 경도 보정(+과거 표준시·DST)만.
   * true면 균시차까지 더한다.
   */
  useEquationOfTime?: boolean;
  /** 기본 joja(jasi) */
  dayBoundary?: SajuCalcDayBoundary;
  /** 만 나이 기준일 (기본 오늘, YYYY-MM-DD 또는 Date) */
  asOf?: string | Date;
  /** true면 신강약 점수 분해 등을 result.debug·콘솔에 남긴다 */
  debug?: boolean;
};

export type StrengthLevel = "신강" | "신약" | "중화";

export type TenGodEntry = {
  position: "year" | "month" | "day" | "hour";
  stemOrBranch: "stem" | "branch";
  name: string;
};

export type DaewoonRating = "유리" | "주의" | "보통" | "혼재";

export type DaewoonItem = {
  /** 예: "3~12" */
  age: string;
  ganji: string;
  ten_god: string;
  /**
   * 천간·지지 각각 평가 후 합성.
   * 같으면 그대로, 한쪽만 보통이면 다른 쪽, 유리+주의면 혼재.
   */
  rating: DaewoonRating;
  /** 독자용 등급 문구 (규칙 25) */
  rating_ko: string;
  /** rating_basis 쉬운 한 문장 */
  rating_why_ko: string;
  rating_basis: string;
  /** 천간·지지 본기 십성 → 성별 영역 라벨 */
  activates_ko: string[];
  /** activates_ko를 풀어 쓴 문장 재료 */
  activates_text_ko: string[];
};

/** 십성 10종 개수 (일간 제외, 천간+지지 본기) */
export type TenGodCounts = {
  비견: number;
  겁재: number;
  식신: number;
  상관: number;
  편재: number;
  정재: number;
  편관: number;
  정관: number;
  편인: number;
  정인: number;
};

export type RelationListItem = {
  type: "합" | "충" | "형" | "파" | "해";
  key: string;
  text_ko: string;
};

export type LuckRelations = {
  hap: string[];
  chung: string[];
  hyeong: string[];
  pa: string[];
  hae: string[];
  list: RelationListItem[];
};

export type SeunItem = {
  year: number;
  ganji: string;
  ten_god_stem: string;
  ten_god_branch: string;
  relations: LuckRelations;
  rating: DaewoonRating;
  rating_ko: string;
  rating_basis: string;
  activates_ko: string[];
  activates_text_ko: string[];
};

/**
 * month 1~12 = 양력 월.
 * 각 항목은 그 양력 월에 절입이 있는 절기월 (1=신축/소한 … 12=임자/대설).
 */
export type WolunItem = {
  month: number;
  /** 절입 양력일 (KST YYYY-MM-DD) */
  solar_start: string;
  /** 절입 시각 (KST HH:mm) */
  solar_start_hm: string;
  /** 절기 이름 (소한·입춘 …) */
  solar_term: string;
  /** 한자 간지 (辛丑) */
  ganji: string;
  /** 한글 간지 (신축) */
  ganji_ko: string;
  /** 독자용 월 이름 (신축월) */
  month_ko: string;
  /** 본문 첫 문장 (코드 생성, AI가 그대로 사용) */
  opening: string;
  ten_god_stem: string;
  ten_god_branch: string;
  relations: LuckRelations;
  rating: DaewoonRating;
  rating_ko: string;
  rating_basis: string;
  activates_ko: string[];
  activates_text_ko: string[];
};

export type PalacePillar = {
  role: string;
  ganji: string;
  stem_ten_god: string;
  branch_ten_god: string;
};

export type PalaceSpouse = {
  role: string;
  ganji: string;
  ten_god: string;
};

export type PalaceHour =
  | PalacePillar
  | { role: string; ganji: null; stem_ten_god: null; branch_ten_god: null };

export type PalaceMap = {
  year: PalacePillar;
  month: PalacePillar;
  spouse: PalaceSpouse;
  hour: PalaceHour;
};

export type LiuqinBlock = {
  gods: string[];
  positions: string[];
  count: number;
  status?: "부재";
};

export type LiuqinMap = {
  배우자성: LiuqinBlock;
  자녀성: LiuqinBlock;
  부성: LiuqinBlock;
  모성: LiuqinBlock;
};

export type SpecialPattern = {
  name: string;
  /** 근거 간지·위치 문자열 */
  basis: string;
};

export type GanjiKoMap = {
  stems: Record<string, string>;
  branches: Record<string, string>;
};

export type SajuCalcResult = {
  /** hour는 시간 모름(no_hour)일 때 null */
  pillars: { year: string; month: string; day: string; hour: string | null };
  day_master: string;
  elements: { wood: number; fire: number; earth: number; metal: number; water: number };
  strength: { level: StrengthLevel; score: number; basis: string };
  gyeokguk: { name: string; basis: string };
  yongsin: { yongsin: string; huisin: string; gisin: string; basis: string };
  ten_gods: TenGodEntry[];
  /** 천간·지지 본기 기준 십성 개수 */
  ten_god_counts: TenGodCounts;
  /** 원국에 0개인 십성 */
  missing_ten_gods: string[];
  twelve_stages: Partial<Record<"year" | "month" | "day" | "hour", string>>;
  relations: {
    hap: string[];
    chung: string[];
    hyeong: string[];
    pa: string[];
    hae: string[];
    list: RelationListItem[];
  };
  sinsal: string[];
  palaces: PalaceMap;
  liuqin: LiuqinMap;
  special_patterns: SpecialPattern[];
  daewoon: {
    direction: "순행" | "역행";
    start_age: number;
    /** 대운 age/start_age 기준 설명 */
    age_basis: "대운수";
    list: DaewoonItem[];
  };
  /** 2027년부터 10년 */
  seun_10y: SeunItem[];
  /** 절기월 기준 2027년 12개월 */
  wolun_2027: WolunItem[];
  /** 만 나이 (as_of 기준) */
  current_age: number;
  current_age_basis: "만 나이";
  /** 나이 계산 기준일 YYYY-MM-DD */
  as_of: string;
  ganji_ko: GanjiKoMap;
  flags: { no_hour: boolean };
  /** debug: true 일 때만 */
  debug?: {
    strength: string;
    gyeokguk: string;
    yongsin: string;
  };
};
