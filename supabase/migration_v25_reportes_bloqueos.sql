-- UNIKO-RD · v25 — Reportar contenido y bloquear usuarios (App Store Guideline 1.2)
-- Apple exige, en apps con contenido de usuarios: una forma de reportar contenido ofensivo,
-- una forma de bloquear a usuarios abusivos y que el admin pueda revisarlo.
--
-- content_reports: cualquier usuario con sesión reporta un producto, tienda, servicio,
--   propiedad, vehículo o conversación. Solo el admin las lee y las marca como revisadas.
-- conversation_blocks: bloquear a alguien = bloquear la conversación con esa persona o
--   tienda. Desaparece de mi bandeja y nadie puede escribir más en ella (lo impide un
--   trigger). Como cada par cliente-tienda o tienda-tienda tiene una sola conversación
--   (índices únicos de v13), la otra parte no puede abrir otra para saltarse el bloqueo.
begin;

create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid default auth.uid() references public.profiles (id) on delete set null,
  tipo text not null check (tipo in ('producto', 'tienda', 'servicio', 'propiedad', 'vehiculo', 'conversacion')),
  objetivo_id text not null check (char_length(objetivo_id) between 1 and 200),
  objetivo_nombre text check (char_length(objetivo_nombre) <= 300),
  motivo text not null check (motivo in ('fraude', 'ofensivo', 'prohibido', 'spam', 'acoso', 'otro')),
  detalle text check (char_length(detalle) <= 1000),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'retirado', 'descartado')),
  created_at timestamptz not null default now(),
  revisado_at timestamptz
);

create index if not exists content_reports_estado_idx on public.content_reports (estado, created_at desc);

alter table public.content_reports enable row level security;

drop policy if exists "reportes: crear el propio" on public.content_reports;
create policy "reportes: crear el propio" on public.content_reports
  for insert to authenticated
  with check (reporter_id = auth.uid() and estado = 'pendiente' and revisado_at is null);

drop policy if exists "reportes: admin lee" on public.content_reports;
create policy "reportes: admin lee" on public.content_reports
  for select to authenticated
  using (coalesce(public.is_admin(), false));

drop policy if exists "reportes: admin revisa" on public.content_reports;
create policy "reportes: admin revisa" on public.content_reports
  for update to authenticated
  using (coalesce(public.is_admin(), false))
  with check (coalesce(public.is_admin(), false));

grant select, insert, update on public.content_reports to authenticated;

create table if not exists public.conversation_blocks (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  blocker_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (conversation_id, blocker_id)
);

alter table public.conversation_blocks enable row level security;

-- Solo veo y gestiono mis bloqueos; para bloquear tengo que poder ver la conversación
-- (la política de select de `conversations` de v13 ya limita eso a sus participantes).
drop policy if exists "bloqueos: los propios" on public.conversation_blocks;
create policy "bloqueos: los propios" on public.conversation_blocks
  for all to authenticated
  using (blocker_id = auth.uid())
  with check (
    blocker_id = auth.uid()
    and exists (select 1 from public.conversations c where c.id = conversation_id)
  );

grant select, insert, delete on public.conversation_blocks to authenticated;

-- Nadie escribe en una conversación bloqueada por cualquiera de las dos partes.
create or replace function public.mensaje_no_bloqueado()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if exists (select 1 from public.conversation_blocks b where b.conversation_id = new.conversation_id) then
    raise exception 'conversacion_bloqueada';
  end if;
  return new;
end $$;

drop trigger if exists mensaje_no_bloqueado on public.conversation_messages;
create trigger mensaje_no_bloqueado
  before insert on public.conversation_messages
  for each row execute function public.mensaje_no_bloqueado();

commit;
