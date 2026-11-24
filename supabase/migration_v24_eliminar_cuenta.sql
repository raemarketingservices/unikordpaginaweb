-- UNIKO-RD · v24 — Eliminar mi cuenta (requisito de App Store 5.1.1(v) y Google Play)
-- El usuario borra su cuenta desde «Mi cuenta». Se eliminan su usuario y sus datos:
-- perfil, tiendas (y sus productos), servicios, perfil de agente/inmobiliaria y sus
-- propiedades, Rent-A-Car y sus vehículos, afiliado (vitrina, clics, comisiones) y
-- conversaciones. Los pedidos quedan, sin el usuario (user_id → null), porque el
-- vendedor los necesita para su contabilidad. El admin no puede borrarse a sí mismo.
begin;

create or replace function public.eliminar_mi_cuenta()
returns void
language plpgsql
security definer
set search_path to 'public', 'auth'
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'sesion_requerida';
  end if;
  if coalesce(public.is_admin(), false) then
    raise exception 'admin_no_se_elimina';
  end if;
  -- Datos de negocio que de otro modo quedarían huérfanos (owner_id → null).
  delete from public.stores where owner_id = uid;      -- productos en cascada
  delete from public.services where owner_id = uid;
  -- El resto cuelga de profiles/auth.users con on delete cascade / set null.
  delete from auth.users where id = uid;
end $$;

revoke all on function public.eliminar_mi_cuenta() from public;
grant execute on function public.eliminar_mi_cuenta() to authenticated;

commit;
