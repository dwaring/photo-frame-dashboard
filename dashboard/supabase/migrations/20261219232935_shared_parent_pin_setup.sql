-- The shared setup/recovery account can set either parent's own PIN.
-- A PIN-unlocked kiosk cannot change PINs: account authentication is required.
create function family_private.set_parent_pin(member_id uuid, pin text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare owner_parent public.fc_members; target_parent public.fc_members;
begin
  if auth.uid() is null then raise exception 'Sign in to the parent setup account'; end if;
  select * into owner_parent from public.fc_members where user_id=auth.uid() and role='parent' and active;
  if owner_parent.id is null then raise exception 'Sign in to the parent setup account to change PINs'; end if;
  perform 1 from public.fc_households where id=owner_parent.household_id for update;
  select * into target_parent from public.fc_members m where m.id=set_parent_pin.member_id and m.household_id=owner_parent.household_id and m.role='parent' and m.active;
  if target_parent.id is null then raise exception 'Choose a parent in your household'; end if;
  if pin is null or pin !~ '^[0-9]{6}$' then raise exception 'Choose a six-digit parent PIN'; end if;
  if exists(select 1 from family_private.parent_pins p join public.fc_members m on m.id=p.member_id where m.household_id=owner_parent.household_id and m.id<>target_parent.id and extensions.crypt(pin,p.pin_hash)=p.pin_hash) then raise exception 'Use a different PIN for each parent'; end if;
  insert into family_private.parent_pins as existing(member_id,pin_hash)
    values(target_parent.id,extensions.crypt(pin,extensions.gen_salt('bf',10)))
    on conflict on constraint parent_pins_pkey do update set pin_hash=excluded.pin_hash,failures=0,locked_until=null;
  update family_private.devices set parent_until=null,parent_id=null where household_id=owner_parent.household_id and parent_id=target_parent.id;
  insert into public.fc_audit(household_id,actor_id,action,subject_id) values(owner_parent.household_id,owner_parent.id,'parent_pin_set',target_parent.id);
  return '{}'::jsonb;
end;
$$;
create function public.fc_set_parent_pin(member_id uuid,pin text) returns jsonb
language sql security invoker set search_path='' as $$ select family_private.set_parent_pin(member_id,pin) $$;
revoke all on function family_private.set_parent_pin(uuid,text),public.fc_set_parent_pin(uuid,text) from public,anon,authenticated;
grant execute on function family_private.set_parent_pin(uuid,text),public.fc_set_parent_pin(uuid,text) to authenticated;
