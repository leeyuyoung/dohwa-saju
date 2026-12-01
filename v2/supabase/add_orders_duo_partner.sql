-- 2인 주문 시점의 상대 입력을 주문에 고정한다.
-- 이후 solo 체크아웃이 analysis duo 필드를 비워도, 이 주문이 결제되면 peer를 만들 수 있다.
alter table public.orders
  add column if not exists duo_partner jsonb;
