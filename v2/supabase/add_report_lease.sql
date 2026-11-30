-- 리포트 생성 잠금(lease). updated_at 꼼수 대신 명시적 만료 시각과 소유 토큰으로 중복 생성·덮어쓰기를 막는다.
alter table public.analyses
  add column if not exists report_lease_until timestamptz,
  add column if not exists report_lease_token text;

-- 워치독이 "결제됨 + 생성 중 + 오래 갱신 없음" 건을 빨리 찾도록.
create index if not exists analyses_generating_idx
  on public.analyses (updated_at)
  where status = 'generating' and paid_at is not null;
