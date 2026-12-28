-- Hablar con Baffy por voz (Retell). Solo la función baffy-voz lee y escribe estas tablas.
alter table public.members add column if not exists voice_ok boolean not null default false;
comment on column public.members.voice_ok is 'Baffy: puede conversar por voz (prueba; hoy solo el socio 1).';
update public.members set voice_ok = true where number = 1;

-- El agente de Retell que usa la app (una sola fila). hook: secreto que Retell manda en cada aviso.
create table public.voice_config (
  id int primary key default 1 check (id = 1),
  llm_id text, agent_id text, hash text,
  hook text not null default encode(extensions.gen_random_bytes(24), 'hex')
);
insert into public.voice_config (id) values (1);

create table public.voice_calls (
  call_id text primary key,
  member_id uuid not null references public.members (id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  duration_ms int, reason text, transcript text, stats jsonb, device jsonb
);
create index voice_calls_member on public.voice_calls (member_id, started_at desc);

-- Lo que Baffy apunta hablando (bola, metros, palo, buena). El móvil lo recoge y lo aplica.
create table public.voice_events (
  id bigint generated always as identity primary key,
  call_id text not null references public.voice_calls (call_id) on delete cascade,
  at timestamptz not null default now(),
  data jsonb not null
);
create index voice_events_call on public.voice_events (call_id, id);

alter table public.voice_config enable row level security;
alter table public.voice_calls enable row level security;
alter table public.voice_events enable row level security;
