-- 2인 팩: 본인·상대 분석을 연결하고, 결제 전 상대 입력을 보관한다.
alter table public.analyses
  add column if not exists duo_pack boolean not null default false,
  add column if not exists duo_peer_token text,
  add column if not exists duo_role text,
  add column if not exists duo_partner jsonb;

alter table public.analyses
  drop constraint if exists analyses_duo_role_check;
alter table public.analyses
  add constraint analyses_duo_role_check
  check (duo_role is null or duo_role in ('primary', 'partner'));

create index if not exists analyses_duo_peer_token_idx
  on public.analyses (duo_peer_token)
  where duo_peer_token is not null;
