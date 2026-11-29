# saju-calc

LLM 없이 만세력·규칙 테이블로 사주 JSON을 계산한다. 진입점: `calculateSajuCalc`.

## 시각 보정

| 단계 | 내용 | 옵션 |
|------|------|------|
| 1 | 한국 벽시계 → UTC 절대 순간 | 과거 표준시·서머타임 항상 ON (`applyHistoricalDst`) |
| 2 | 지방 진태양시 (경도) | `longitude` (기본 127.5) |
| 3 | 균시차 (Equation of Time) | `useEquationOfTime` **기본 false** |

기본은 **경도 보정만** 한다. 균시차가 필요하면 `useEquationOfTime: true`.

## 절입 비교 기준 (연주·월주)

- 입춘·경칩·청명 등 **절(節)** 의 절입 시각은 천문 **절대 순간(UTC)** 이다.
- manseryeok은 벽시계를 보정한 뒤 나온 **`instantUTCms`(UTC)** 와 절입 UTC를 비교한다.
- 따라서 연주·월주 경계는 “입력 시각 숫자 그대로”가 아니라  
  **표준시/DST/경도/(옵션)균시차가 반영된 절대 순간** 기준이다.
- 일주·시주는 같은 보정 파이프라인의 **지방 진태양시(`apparentMs`)** 로 판정한다.

```
벽시계 ──(표준시·DST)──► instantUTCms ──► 연주·월주 (절입 비교)
                 └──(경도 ± 균시차)──► apparentMs ──► 일주·시주
```

## 자시 (dayBoundary)

보정 **후** 23:00~23:59:

| 값 | 일주 | 시주 천간 |
|----|------|-----------|
| `joja` (기본) | 다음날 | 다음날 일간 |
| `yaja` | 당일 | 다음날 일간 |

## 시간 모름

`hour`/`minute`가 null이면 `flags.no_hour: true`, `pillars.hour: null`.

## 과거 시계 (IANA Asia/Seoul)

- 1954-03-21 ~ 1961-08-09: UTC+8:30
- 1957 서머타임: 5/5 0시 ~ 9/22 0시 (표준 +8:30 위에 +1h)
- 1988-05-08 02:00 스프링 포워드(존재하지 않는 02시대) · 1988-10-09 03:00 폴 백(02시대 중복)  
  → manseryeok은 해당 벽시계 시각에 `koreaCivilOffsetMin`을 그대로 적용한다(갭=DST offset, 중복=DST 쪽).
