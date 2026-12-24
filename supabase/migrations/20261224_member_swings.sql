-- Las medidas de cada swing, una fila por sesión. data: { v, camara, mano, altura_cm, img_s, swings: [{ n, t, vista, palo, bola, metros, buena, bloque, fallos, medidas }] }
create table public.member_swings (
  member_id uuid not null references public.members (id) on delete cascade,
  session_id bigint not null,
  taken_at timestamptz not null default now(),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (member_id, session_id)
);
alter table public.member_swings enable row level security;
comment on table public.member_swings is 'Baffy: medidas de cada swing por sesión. Solo la función baffy-member la escribe.';
