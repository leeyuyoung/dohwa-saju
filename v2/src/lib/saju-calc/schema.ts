import { z } from "zod";

const tenGodEntry = z.object({
  position: z.enum(["year", "month", "day", "hour"]),
  stemOrBranch: z.enum(["stem", "branch"]),
  name: z.string(),
});

const daewoonItem = z.object({
  age: z.string(),
  ganji: z.string(),
  ten_god: z.string(),
  rating: z.enum(["유리", "주의", "보통", "혼재"]),
  rating_ko: z.string(),
  rating_why_ko: z.string(),
  rating_basis: z.string(),
  activates_ko: z.array(z.string()),
  activates_text_ko: z.array(z.string()),
});

const relationListItem = z.object({
  type: z.enum(["합", "충", "형", "파", "해"]),
  key: z.string(),
  text_ko: z.string(),
});

const tenGodCounts = z.object({
  비견: z.number(),
  겁재: z.number(),
  식신: z.number(),
  상관: z.number(),
  편재: z.number(),
  정재: z.number(),
  편관: z.number(),
  정관: z.number(),
  편인: z.number(),
  정인: z.number(),
});

const luckRelations = z.object({
  hap: z.array(z.string()),
  chung: z.array(z.string()),
  hyeong: z.array(z.string()),
  pa: z.array(z.string()),
  hae: z.array(z.string()),
  list: z.array(relationListItem),
});

const seunItem = z.object({
  year: z.number(),
  ganji: z.string(),
  ten_god_stem: z.string(),
  ten_god_branch: z.string(),
  relations: luckRelations,
  rating: z.enum(["유리", "주의", "보통", "혼재"]),
  rating_ko: z.string(),
  rating_basis: z.string(),
  activates_ko: z.array(z.string()),
  activates_text_ko: z.array(z.string()),
});

const wolunItem = z.object({
  month: z.number(),
  solar_start: z.string(),
  solar_start_hm: z.string(),
  solar_term: z.string(),
  ganji: z.string(),
  ganji_ko: z.string(),
  month_ko: z.string(),
  opening: z.string(),
  ten_god_stem: z.string(),
  ten_god_branch: z.string(),
  relations: luckRelations,
  rating: z.enum(["유리", "주의", "보통", "혼재"]),
  rating_ko: z.string(),
  rating_basis: z.string(),
  activates_ko: z.array(z.string()),
  activates_text_ko: z.array(z.string()),
});

const liuqinBlock = z.object({
  gods: z.array(z.string()),
  positions: z.array(z.string()),
  count: z.number(),
  status: z.literal("부재").optional(),
});

/** 출력 JSON 키 검증용 */
export const sajuCalcResultSchema = z.object({
  pillars: z.object({
    year: z.string(),
    month: z.string(),
    day: z.string(),
    hour: z.string().nullable(),
  }),
  day_master: z.string(),
  elements: z.object({
    wood: z.number(),
    fire: z.number(),
    earth: z.number(),
    metal: z.number(),
    water: z.number(),
  }),
  strength: z.object({
    level: z.enum(["신강", "신약", "중화"]),
    score: z.number(),
    basis: z.string(),
  }),
  gyeokguk: z.object({
    name: z.string(),
    basis: z.string(),
  }),
  yongsin: z.object({
    yongsin: z.string(),
    huisin: z.string(),
    gisin: z.string(),
    basis: z.string(),
  }),
  ten_gods: z.array(tenGodEntry),
  ten_god_counts: tenGodCounts,
  missing_ten_gods: z.array(z.string()),
  twelve_stages: z.record(z.string(), z.string()),
  relations: z.object({
    hap: z.array(z.string()),
    chung: z.array(z.string()),
    hyeong: z.array(z.string()),
    pa: z.array(z.string()),
    hae: z.array(z.string()),
    list: z.array(relationListItem),
  }),
  sinsal: z.array(z.string()),
  palaces: z.object({
    year: z.object({
      role: z.string(),
      ganji: z.string(),
      stem_ten_god: z.string(),
      branch_ten_god: z.string(),
    }),
    month: z.object({
      role: z.string(),
      ganji: z.string(),
      stem_ten_god: z.string(),
      branch_ten_god: z.string(),
    }),
    spouse: z.object({
      role: z.string(),
      ganji: z.string(),
      ten_god: z.string(),
    }),
    hour: z.object({
      role: z.string(),
      ganji: z.string().nullable(),
      stem_ten_god: z.string().nullable(),
      branch_ten_god: z.string().nullable(),
    }),
  }),
  liuqin: z.object({
    배우자성: liuqinBlock,
    자녀성: liuqinBlock,
    부성: liuqinBlock,
    모성: liuqinBlock,
  }),
  special_patterns: z.array(
    z.object({
      name: z.string(),
      basis: z.string(),
    }),
  ),
  daewoon: z.object({
    direction: z.enum(["순행", "역행"]),
    start_age: z.number(),
    age_basis: z.literal("대운수"),
    list: z.array(daewoonItem),
  }),
  seun_10y: z.array(seunItem),
  wolun_2027: z.array(wolunItem),
  current_age: z.number(),
  current_age_basis: z.literal("만 나이"),
  as_of: z.string(),
  ganji_ko: z.object({
    stems: z.record(z.string(), z.string()),
    branches: z.record(z.string(), z.string()),
  }),
  flags: z.object({
    no_hour: z.boolean(),
  }),
  debug: z
    .object({
      strength: z.string(),
      gyeokguk: z.string(),
      yongsin: z.string(),
    })
    .optional(),
});

export function assertSajuCalcSchema(value: unknown) {
  return sajuCalcResultSchema.parse(value);
}
