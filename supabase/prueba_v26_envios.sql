-- Prueba de v26 (Envíos Unikos). Se ejecuta DENTRO de una transacción que se revierte:
--   (echo 'begin;'; cat prueba_v26_envios.sql; echo 'rollback;') | psql …
create function pg_temp.como(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true) $$;
create function pg_temp.falla(q text, esperado text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlerrm not like '%' || esperado || '%' then raise exception 'FALLO: esperaba %, dio %', esperado, sqlerrm; end if;
    return;
  end;
  raise exception 'FALLO: debia fallar con %: %', esperado, q;
end $$;
create function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$
begin if c is not true then raise exception 'FALLO: %', m; end if; end $$;

insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at,raw_app_meta_data,raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000026a'||n)::uuid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','v26-'||n||'@uniko.test','',now(),now(),now(),'{}','{}' from generate_series(1,5) n;
insert into public.profiles(id,email) select ('00000000-0000-0000-0000-0000000026a'||n)::uuid,'v26-'||n||'@uniko.test' from generate_series(1,5) n on conflict do nothing;
-- 1 admin · 2 tienda · 3 mensajero · 4 otro mensajero · 5 curioso
alter table public.profiles disable trigger user;
update public.profiles set role='admin' where id='00000000-0000-0000-0000-0000000026a1';
alter table public.profiles enable trigger user;
insert into public.stores(id,name,owner_id,location) values('v26-t','Tienda V26','00000000-0000-0000-0000-0000000026a2','Santiago');
insert into public.purchase_requests(id,full_name,address,phone,email,items,total,status,store_ids,province)
values('00000000-0000-0000-0000-00000000026f','Cliente V26','Calle Secreta 1','8095551234','c@uniko.test','[{"titulo":"Aceite","cantidad":2}]',3000,'pendiente',array['v26-t'],'Santiago');
insert into public.delivery_rates values('Santiago',250,150) on conflict (provincia) do update set tarifa=250, comision=150;

set local role authenticated;
-- Registro: intenta aprobarse solo
select pg_temp.como('00000000-0000-0000-0000-0000000026a3');
insert into public.drivers(id,nombre,apellido,telefono,cedula,provincia,moto,placa,status)
values('00000000-0000-0000-0000-0000000026a3','Juan','Moto','809-555-0001','001-0000001-1','Santiago','Honda','K123456','aprobado');
select pg_temp.ok((select status from public.drivers)='pendiente','se aprobo solo');
update public.drivers set status='aprobado';
select pg_temp.ok((select status from public.drivers)='pendiente','se aprobo solo por update');
select pg_temp.falla($q$insert into public.drivers(id,nombre,apellido,telefono,cedula,provincia,moto,placa) values('00000000-0000-0000-0000-0000000026a4','X1','Y1','8095550002','00100000022','S','M1','K1234')$q$,'row-level');
select pg_temp.como('00000000-0000-0000-0000-0000000026a4');
insert into public.drivers(id,nombre,apellido,telefono,cedula,provincia,moto,placa)
values('00000000-0000-0000-0000-0000000026a4','Ana','Rueda','809-555-0002','001-0000002-2','Santiago','Yamaha','K654321');

-- Pedir envio
select pg_temp.como('00000000-0000-0000-0000-0000000026a5');
select pg_temp.falla($q$select public.solicitar_envio('00000000-0000-0000-0000-00000000026f')$q$,'sin_permiso');
select pg_temp.como('00000000-0000-0000-0000-0000000026a2');
select public.solicitar_envio('00000000-0000-0000-0000-00000000026f');
select pg_temp.falla($q$select public.solicitar_envio('00000000-0000-0000-0000-00000000026f')$q$,'ya_solicitado');
select pg_temp.ok((select count(*) from public.deliveries)=0,'la tienda ve montos internos');
select pg_temp.ok(public.envio_de_orden('00000000-0000-0000-0000-00000000026f')->>'status'='solicitado','la tienda no ve el estado');

-- Oferta
select pg_temp.como('00000000-0000-0000-0000-0000000026a1');
select pg_temp.ok((select comision=150 and tarifa=250 and cobrar=3000 and contenido='2× Aceite' from public.deliveries where purchase_request_id='00000000-0000-0000-0000-00000000026f'),'tarifa o datos mal copiados');
select set_config('v26.d',(select id::text from public.deliveries where purchase_request_id='00000000-0000-0000-0000-00000000026f'),true);
select pg_temp.falla(format($q$select public.ofrecer_envio(%L,'00000000-0000-0000-0000-0000000026a3',150,250,3000)$q$,current_setting('v26.d')),'mensajero_no_aprobado');
update public.drivers set status='aprobado' where nombre in ('Juan','Ana');
select pg_temp.falla(format($q$select public.ofrecer_envio(%L,'00000000-0000-0000-0000-0000000026a3',0,250,3000)$q$,current_setting('v26.d')),'falta_comision');
select public.ofrecer_envio(current_setting('v26.d')::uuid,'00000000-0000-0000-0000-0000000026a4',150,250,3000);
select pg_temp.como('00000000-0000-0000-0000-0000000026a3');
select pg_temp.falla(format($q$select public.ofrecer_envio(%L,'00000000-0000-0000-0000-0000000026a3',9999,0,0)$q$,current_setting('v26.d')),'sin_permiso');
select pg_temp.falla(format($q$select public.responder_envio(%L,true,150)$q$,current_setting('v26.d')),'oferta_no_disponible');
-- Ana rechaza → vuelve a la cola; Juan recibe la oferta
select pg_temp.como('00000000-0000-0000-0000-0000000026a4');
select public.responder_envio(current_setting('v26.d')::uuid,false,150);
select pg_temp.ok((select count(*) from public.deliveries)=0,'sigue viendo lo que rechazo');
select pg_temp.como('00000000-0000-0000-0000-0000000026a1');
select pg_temp.ok((select status='solicitado' and cardinality(rechazos)=1 from public.deliveries where id=current_setting('v26.d')::uuid),'rechazo no vuelve a la cola');
select public.ofrecer_envio(current_setting('v26.d')::uuid,'00000000-0000-0000-0000-0000000026a3',175,250,3000,'Fragil');
select pg_temp.como('00000000-0000-0000-0000-0000000026a3');
select pg_temp.ok((select comision from public.deliveries)=175,'no ve la comision antes de aceptar');
select pg_temp.ok(public.contacto_envio(current_setting('v26.d')::uuid) is null,'ve al cliente antes de aceptar');
select pg_temp.falla(format($q$select public.responder_envio(%L,true,150)$q$,current_setting('v26.d')),'comision_cambio');
select pg_temp.falla(format($q$select public.avanzar_envio(%L)$q$,current_setting('v26.d')),'estado_invalido');
select public.responder_envio(current_setting('v26.d')::uuid,true,175);
select pg_temp.ok(public.contacto_envio(current_setting('v26.d')::uuid)->>'direccion'='Calle Secreta 1','no ve la direccion tras aceptar');
select pg_temp.falla('update public.deliveries set comision=99999','permission denied');
select pg_temp.falla(format($q$select public.pagar_comision_envio(%L)$q$,current_setting('v26.d')),'sin_permiso');
update public.drivers set placa='ZZ9999', disponible=false;
select pg_temp.ok((select placa='K123456' and not disponible from public.drivers),'cambio la placa ya aprobada');
-- La tienda ya no puede cancelar; ve al mensajero
select pg_temp.como('00000000-0000-0000-0000-0000000026a2');
select pg_temp.falla(format($q$select public.cancelar_envio(%L)$q$,current_setting('v26.d')),'sin_permiso');
select pg_temp.ok(public.envio_de_orden('00000000-0000-0000-0000-00000000026f')->'mensajero'->>'placa'='K123456','la tienda no ve al mensajero');
-- Recoger y entregar
select pg_temp.como('00000000-0000-0000-0000-0000000026a3');
select public.avanzar_envio(current_setting('v26.d')::uuid);
select public.avanzar_envio(current_setting('v26.d')::uuid);
select pg_temp.ok(public.contacto_envio(current_setting('v26.d')::uuid) is null,'sigue viendo al cliente tras entregar');
select pg_temp.como('00000000-0000-0000-0000-0000000026a1');
select pg_temp.ok((select status from public.purchase_requests where id='00000000-0000-0000-0000-00000000026f')='enviada','la orden no paso a enviada');
select public.pagar_comision_envio(current_setting('v26.d')::uuid);
select pg_temp.falla(format($q$select public.pagar_comision_envio(%L)$q$,current_setting('v26.d')),'estado_invalido');
-- Fotos privadas: cada quien su carpeta; el admin las ve; nadie mas
select pg_temp.como('00000000-0000-0000-0000-0000000026a3');
insert into storage.objects(bucket_id,name) values('mensajeros','00000000-0000-0000-0000-0000000026a3/cedula');
select pg_temp.falla($q$insert into storage.objects(bucket_id,name) values('mensajeros','00000000-0000-0000-0000-0000000026a4/cedula')$q$,'row-level');
select pg_temp.ok((select count(*) from storage.objects where bucket_id='mensajeros')=1,'no ve su propia foto');
select pg_temp.como('00000000-0000-0000-0000-0000000026a1');
select pg_temp.ok((select count(*) from storage.objects where bucket_id='mensajeros' and name like '%26a3/%')=1,'el admin no ve la foto');
select pg_temp.como('00000000-0000-0000-0000-0000000026a4');
select pg_temp.ok((select count(*) from storage.objects where bucket_id='mensajeros')=0,'otro mensajero ve fotos ajenas');
select pg_temp.ok((select not public from storage.buckets where id='mensajeros') is not false,'el bucket es publico');
-- Curioso y anonimo no ven nada
select pg_temp.como('00000000-0000-0000-0000-0000000026a5');
select pg_temp.ok((select count(*) from public.drivers)=0 and (select count(*) from public.deliveries)=0 and (select count(*) from public.delivery_rates)=0,'un curioso ve datos');
reset role;
set local role anon;
select pg_temp.falla('select * from public.drivers','permission denied');
select pg_temp.falla($q$select public.contacto_envio('00000000-0000-0000-0000-00000000026f')$q$,'permission denied');
reset role;
-- Cancelar la orden cancela el envio
update public.deliveries set status='solicitado' where id=current_setting('v26.d')::uuid;
update public.purchase_requests set status='cancelada' where id='00000000-0000-0000-0000-00000000026f';
select pg_temp.ok((select status from public.deliveries where id=current_setting('v26.d')::uuid)='cancelado','no se cancelo con la orden');
select 'V26 TODO OK';
