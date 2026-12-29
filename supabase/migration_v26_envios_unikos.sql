-- UNIKO-RD · v26 — «Envíos Unikos» (delivery propio; sustituye a Sacha Pack)
-- drivers        mensajeros con moto: se registran solos y el admin los aprueba.
-- delivery_rates precio del envío y comisión por provincia ('*' = por defecto).
-- deliveries     un envío por orden. Flujo:
--   solicitado → ofrecido (admin elige mensajero y comisión) → aceptado → recogido → entregado
--   Si el mensajero rechaza, vuelve a «solicitado».
-- El mensajero ve la comisión ANTES de aceptar; los datos del cliente, solo DESPUÉS
-- (contacto_envio). Todos los cambios de estado pasan por RPC: no hay UPDATE directo.
begin;

create table if not exists public.drivers (
  id uuid primary key references public.profiles(id) on delete cascade,
  nombre text not null check (char_length(trim(nombre)) between 2 and 80),
  apellido text not null check (char_length(trim(apellido)) between 2 and 80),
  telefono text not null check (char_length(regexp_replace(telefono, '\D', '', 'g')) between 10 and 15),
  cedula text not null check (char_length(regexp_replace(cedula, '\D', '', 'g')) = 11),
  provincia text not null,
  moto text not null check (char_length(trim(moto)) between 2 and 80),
  placa text not null check (char_length(trim(placa)) between 4 and 12),
  metodo_pago text check (char_length(metodo_pago) <= 200),
  status text not null default 'pendiente' check (status in ('pendiente', 'aprobado', 'pausado', 'rechazado')),
  nota_admin text check (char_length(nota_admin) <= 300),
  disponible boolean not null default true,
  terms_accepted_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create unique index if not exists drivers_cedula_idx on public.drivers (regexp_replace(cedula, '\D', '', 'g'));

create table if not exists public.delivery_rates (
  provincia text primary key,
  tarifa numeric not null default 0 check (tarifa >= 0),
  comision numeric not null default 0 check (comision >= 0)
);
-- En 0 a propósito: los montos los decide el admin (no se puede ofrecer un envío con comisión 0).
insert into public.delivery_rates (provincia) values ('*') on conflict do nothing;

create table if not exists public.deliveries (
  id uuid primary key default gen_random_uuid(),
  purchase_request_id uuid not null unique references public.purchase_requests(id) on delete cascade,
  driver_id uuid references public.drivers(id) on delete set null,
  status text not null default 'solicitado'
    check (status in ('solicitado', 'ofrecido', 'aceptado', 'recogido', 'entregado', 'cancelado')),
  provincia text,
  recogida text,
  contenido text,
  cobrar numeric not null default 0 check (cobrar >= 0),
  tarifa numeric not null default 0 check (tarifa >= 0),
  comision numeric not null default 0 check (comision >= 0),
  nota text check (char_length(nota) <= 500),
  rechazos uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  offered_at timestamptz,
  accepted_at timestamptz,
  picked_at timestamptz,
  delivered_at timestamptz,
  comision_pagada_at timestamptz
);
create index if not exists deliveries_driver_idx on public.deliveries (driver_id, created_at desc);
create index if not exists deliveries_status_idx on public.deliveries (status, created_at desc);

alter table public.drivers enable row level security;
alter table public.delivery_rates enable row level security;
alter table public.deliveries enable row level security;

drop policy if exists "drv_select" on public.drivers;
create policy "drv_select" on public.drivers for select to authenticated
  using (id = auth.uid() or coalesce(public.is_admin(), false));
drop policy if exists "drv_insert" on public.drivers;
create policy "drv_insert" on public.drivers for insert to authenticated with check (id = auth.uid());
drop policy if exists "drv_update" on public.drivers;
create policy "drv_update" on public.drivers for update to authenticated
  using (id = auth.uid() or coalesce(public.is_admin(), false))
  with check (id = auth.uid() or coalesce(public.is_admin(), false));

drop policy if exists "rates_admin" on public.delivery_rates;
create policy "rates_admin" on public.delivery_rates for all to authenticated
  using (coalesce(public.is_admin(), false)) with check (coalesce(public.is_admin(), false));

drop policy if exists "dlv_select" on public.deliveries;
create policy "dlv_select" on public.deliveries for select to authenticated
  using (driver_id = auth.uid() or coalesce(public.is_admin(), false));

revoke all on public.drivers, public.delivery_rates, public.deliveries from anon, authenticated;
grant select, insert, update on public.drivers to authenticated;
grant select, insert, update, delete on public.delivery_rates to authenticated;
grant select on public.deliveries to authenticated;

-- El mensajero no se aprueba a sí mismo ni cambia su identidad ya revisada.
create or replace function public.guardar_mensajero()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if coalesce(public.is_admin(), false) then return new; end if;
  if tg_op = 'INSERT' then
    new.status := 'pendiente';
    new.nota_admin := null;
    new.terms_accepted_at := now();
    return new;
  end if;
  new.id := old.id;
  new.nota_admin := old.nota_admin;
  new.terms_accepted_at := old.terms_accepted_at;
  if old.status in ('aprobado', 'pausado') then
    new.status := old.status;
    new.nombre := old.nombre;
    new.apellido := old.apellido;
    new.cedula := old.cedula;
    new.moto := old.moto;
    new.placa := old.placa;
  else
    new.status := 'pendiente'; -- corregir una solicitud rechazada la vuelve a poner en revisión
  end if;
  return new;
end $$;
drop trigger if exists drivers_guarda on public.drivers;
create trigger drivers_guarda before insert or update on public.drivers
  for each row execute function public.guardar_mensajero();

-- Tienda o admin pide un mensajero para la orden.
create or replace function public.solicitar_envio(p_orden uuid, p_provincia text default null)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare o public.purchase_requests; prov text; r public.delivery_rates; v_id uuid; v_recogida text; v_contenido text;
begin
  if not coalesce(public.puede_despachar(p_orden), false) then raise exception 'sin_permiso'; end if;
  select * into o from public.purchase_requests where id = p_orden for update;
  if o.status in ('cancelada', 'completada') then raise exception 'orden_cerrada'; end if;
  prov := coalesce(nullif(trim(p_provincia), ''), o.province);
  if prov is null then raise exception 'falta_provincia'; end if;
  update public.purchase_requests set province = prov where id = p_orden and province is distinct from prov;

  select * into r from public.delivery_rates where provincia in (prov, '*') order by (provincia = '*') limit 1;
  select string_agg(s.name || coalesce(' (' || s.location || ')', ''), ' · ') into v_recogida
    from public.stores s where s.id = any (o.store_ids);
  select left(string_agg(coalesce(it->>'cantidad', '1') || '× ' || coalesce(it->>'titulo', 'Producto'), ', '), 500)
    into v_contenido from jsonb_array_elements(coalesce(to_jsonb(o.items), '[]'::jsonb)) it;

  insert into public.deliveries as d (purchase_request_id, provincia, recogida, contenido, cobrar, tarifa, comision)
  values (p_orden, prov, v_recogida, v_contenido, greatest(coalesce(o.total, 0), 0), coalesce(r.tarifa, 0), coalesce(r.comision, 0))
  on conflict (purchase_request_id) do update
    set status = 'solicitado', driver_id = null, provincia = excluded.provincia, recogida = excluded.recogida,
        contenido = excluded.contenido, cobrar = excluded.cobrar, tarifa = excluded.tarifa,
        comision = excluded.comision, nota = null, rechazos = '{}', created_at = now(),
        offered_at = null, accepted_at = null, picked_at = null
    where d.status = 'cancelado'
  returning d.id into v_id;
  if v_id is null then raise exception 'ya_solicitado'; end if;
  return v_id;
end $$;

-- Admin: elige mensajero y comisión. El mensajero recibe la oferta y decide.
create or replace function public.ofrecer_envio(
  p_id uuid, p_driver uuid, p_comision numeric, p_tarifa numeric, p_cobrar numeric, p_nota text default null)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'sin_permiso'; end if;
  if coalesce(p_comision, 0) <= 0 then raise exception 'falta_comision'; end if;
  if not exists (select 1 from public.drivers where id = p_driver and status = 'aprobado') then
    raise exception 'mensajero_no_aprobado';
  end if;
  update public.deliveries
     set driver_id = p_driver, status = 'ofrecido', comision = p_comision, tarifa = coalesce(p_tarifa, 0),
         cobrar = coalesce(p_cobrar, 0), nota = nullif(trim(p_nota), ''), offered_at = now(), accepted_at = null
   where id = p_id and status in ('solicitado', 'ofrecido', 'aceptado');
  if not found then raise exception 'estado_invalido'; end if;
end $$;

-- Mensajero: acepta o rechaza. Manda la comisión que vio: si el admin la cambió, no se acepta a ciegas.
create or replace function public.responder_envio(p_id uuid, p_acepta boolean, p_comision numeric)
returns void language plpgsql security definer set search_path to 'public' as $$
declare d public.deliveries;
begin
  select * into d from public.deliveries where id = p_id and driver_id = auth.uid() for update;
  if d.id is null or d.status <> 'ofrecido' then raise exception 'oferta_no_disponible'; end if;
  if not p_acepta then
    update public.deliveries set status = 'solicitado', driver_id = null, offered_at = null,
      rechazos = array_append(rechazos, auth.uid()) where id = p_id;
    return;
  end if;
  if not exists (select 1 from public.drivers where id = auth.uid() and status = 'aprobado') then
    raise exception 'mensajero_no_aprobado';
  end if;
  if d.comision is distinct from p_comision then raise exception 'comision_cambio'; end if;
  update public.deliveries set status = 'aceptado', accepted_at = now() where id = p_id;
end $$;

-- Mensajero (o admin): aceptado → recogido → entregado. Al recoger, la orden pasa a «enviada».
create or replace function public.avanzar_envio(p_id uuid)
returns text language plpgsql security definer set search_path to 'public' as $$
declare d public.deliveries;
begin
  select * into d from public.deliveries
   where id = p_id and (driver_id = auth.uid() or coalesce(public.is_admin(), false)) for update;
  if d.status = 'aceptado' then
    update public.deliveries set status = 'recogido', picked_at = now() where id = p_id;
    update public.purchase_requests set status = 'enviada'
     where id = d.purchase_request_id and status in ('pendiente', 'confirmada');
    return 'recogido';
  elsif d.status = 'recogido' then
    update public.deliveries set status = 'entregado', delivered_at = now() where id = p_id;
    return 'entregado';
  end if;
  raise exception 'estado_invalido';
end $$;

-- Admin siempre (salvo entregado); la tienda solo mientras nadie lo haya aceptado.
create or replace function public.cancelar_envio(p_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare d public.deliveries;
begin
  select * into d from public.deliveries where id = p_id for update;
  if d.id is null or not (coalesce(public.is_admin(), false)
     or (d.status in ('solicitado', 'ofrecido') and coalesce(public.puede_despachar(d.purchase_request_id), false))) then
    raise exception 'sin_permiso';
  end if;
  if d.status in ('entregado', 'cancelado') then raise exception 'estado_invalido'; end if;
  update public.deliveries set status = 'cancelado' where id = p_id;
end $$;

create or replace function public.pagar_comision_envio(p_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'sin_permiso'; end if;
  update public.deliveries set comision_pagada_at = now()
   where id = p_id and status = 'entregado' and comision_pagada_at is null;
  if not found then raise exception 'estado_invalido'; end if;
end $$;

-- Contacto del cliente y de la tienda: admin, o el mensajero mientras hace el envío.
create or replace function public.contacto_envio(p_id uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'cliente', o.full_name, 'telefono', o.phone, 'direccion', o.address, 'nota', o.note,
    'tiendas', coalesce((select jsonb_agg(jsonb_build_object(
        'nombre', s.name, 'ubicacion', s.location, 'lat', s.lat, 'lng', s.lng, 'telefono', p.phone))
      from public.stores s left join public.profiles p on p.id = s.owner_id
      where s.id = any (o.store_ids)), '[]'::jsonb))
  from public.deliveries d join public.purchase_requests o on o.id = d.purchase_request_id
  where d.id = p_id and (coalesce(public.is_admin(), false)
    or (d.driver_id = auth.uid() and d.status in ('aceptado', 'recogido')));
$$;

-- Lo que ve la tienda en su orden: estado y mensajero, sin montos internos.
create or replace function public.envio_de_orden(p_orden uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('id', d.id, 'status', d.status,
    'mensajero', case when d.status in ('aceptado', 'recogido', 'entregado') and m.id is not null then
      jsonb_build_object('nombre', m.nombre || ' ' || m.apellido, 'telefono', m.telefono, 'moto', m.moto, 'placa', m.placa) end)
  from public.deliveries d left join public.drivers m on m.id = d.driver_id
  where d.purchase_request_id = p_orden and coalesce(public.puede_despachar(p_orden), false);
$$;

-- Si la orden se cancela, el envío también.
create or replace function public.cancelar_envio_de_orden()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  update public.deliveries set status = 'cancelado'
   where purchase_request_id = new.id and status not in ('entregado', 'cancelado');
  return null;
end $$;
drop trigger if exists purchase_requests_envio on public.purchase_requests;
create trigger purchase_requests_envio after update of status on public.purchase_requests
  for each row when (new.status = 'cancelada' and old.status is distinct from new.status)
  execute function public.cancelar_envio_de_orden();

do $$
declare f text;
begin
  foreach f in array array[
    'solicitar_envio(uuid, text)', 'ofrecer_envio(uuid, uuid, numeric, numeric, numeric, text)',
    'responder_envio(uuid, boolean, numeric)', 'avanzar_envio(uuid)', 'cancelar_envio(uuid)',
    'pagar_comision_envio(uuid)', 'contacto_envio(uuid)', 'envio_de_orden(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['deliveries', 'drivers'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = f) then
      execute format('alter publication supabase_realtime add table public.%I', f);
    end if;
  end loop;
end $$;

-- Cédula y licencia: bucket PRIVADO, carpeta <uid>/. Solo su dueño y el admin.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mensajeros', 'mensajeros', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists "mensajeros_select" on storage.objects;
create policy "mensajeros_select" on storage.objects for select to authenticated
  using (bucket_id = 'mensajeros' and ((storage.foldername(name))[1] = auth.uid()::text or coalesce(public.is_admin(), false)));
drop policy if exists "mensajeros_insert" on storage.objects;
create policy "mensajeros_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'mensajeros' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "mensajeros_update" on storage.objects;
create policy "mensajeros_update" on storage.objects for update to authenticated
  using (bucket_id = 'mensajeros' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'mensajeros' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "mensajeros_delete" on storage.objects;
create policy "mensajeros_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'mensajeros' and (storage.foldername(name))[1] = auth.uid()::text);

-- Fin de Sacha Pack (ninguna orden llegó a tener guía; `province` y `puede_despachar` se siguen usando).
drop function if exists public.registrar_envio_sacha(uuid, text, text);
alter table public.purchase_requests
  drop column if exists sacha_tracking,
  drop column if exists sacha_status,
  drop column if exists sacha_sent_at;

commit;
notify pgrst, 'reload schema';
