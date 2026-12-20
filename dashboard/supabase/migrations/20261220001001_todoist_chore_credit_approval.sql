-- Todoist definitions and existing private completion records remain authoritative.
-- Only the trusted server connector can submit freshly read source observations.
create table family_private.chore_bridge (
  singleton boolean primary key default true check(singleton),
  household_id uuid not null unique references public.fc_households,
  project_id text not null check(project_id ~ '^[a-zA-Z0-9]+$'),
  environment text not null check(environment in ('local','hosted')),
  version integer not null default 1 check(version>0),
  updated_at timestamptz not null default now()
);
create table family_private.chore_people (
  household_id uuid not null, member_id uuid primary key,
  person text not null check(person in ('harvey','frankie')),
  unique(household_id,person), unique(household_id,member_id),
  foreign key(household_id,member_id) references public.fc_members(household_id,id)
);
create table family_private.chore_requirements (
  household_id uuid not null, member_id uuid not null,
  task_id text not null check(task_id ~ '^[a-zA-Z0-9]+$'),
  slot text not null check(slot in ('morning','after','evening')),
  primary key(member_id,task_id,slot),
  foreign key(household_id,member_id) references family_private.chore_people(household_id,member_id) on delete cascade
);
create table family_private.chore_approvals (
  household_id uuid not null, member_id uuid not null, local_day date not null,
  approved_by uuid not null, source_project text not null, source_environment text not null,
  configuration_version integer not null, observations jsonb not null, exemptions jsonb not null,
  awarded integer not null check(awarded>=0), created_at timestamptz not null default now(),
  primary key(member_id,local_day),
  foreign key(household_id,member_id) references public.fc_members(household_id,id),
  foreign key(household_id,approved_by) references public.fc_members(household_id,id)
);
create index chore_requirements_household on family_private.chore_requirements(household_id);
create index chore_approvals_household on family_private.chore_approvals(household_id);
create index chore_approvals_parent on family_private.chore_approvals(approved_by);
alter table family_private.chore_bridge enable row level security;
alter table family_private.chore_people enable row level security;
alter table family_private.chore_requirements enable row level security;
alter table family_private.chore_approvals enable row level security;
revoke all on family_private.chore_bridge,family_private.chore_people,family_private.chore_requirements,family_private.chore_approvals from public,anon,authenticated;
create trigger fc_immutable_chore_approvals before update or delete or truncate on family_private.chore_approvals
for each statement execute function family_private.reject_ledger_change();

-- One resolver for authenticated clients and trusted-server calls. It does not
-- accept caller-selected roles or editable user metadata. No client EXECUTE grant.
create function family_private.member_for_user(uid uuid) returns public.fc_members
language plpgsql stable security definer set search_path='' as $$
declare m public.fc_members; d family_private.devices;
begin
  if uid is null then return null; end if;
  select * into m from public.fc_members where user_id=uid and active;
  if m.id is not null then return m; end if;
  select * into d from family_private.devices where user_id=uid and revoked_at is null;
  if d.user_id is null then return null; end if;
  if d.parent_until>statement_timestamp() then
    select * into m from public.fc_members where id=d.parent_id and household_id=d.household_id and role='parent' and active;
  else
    select * into m from public.fc_members where id=d.active_child and household_id=d.household_id and role='child' and active;
  end if;
  return m;
end;
$$;
revoke all on function family_private.member_for_user(uuid) from public,anon,authenticated;
create or replace function family_private.current_member() returns public.fc_members
language sql stable security definer set search_path='' as $$select family_private.member_for_user(auth.uid())$$;

create function family_private.chore_observations(hid uuid,kid uuid,source jsonb) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare r record; chore jsonb; person_key text; local_day text:=source->>'day'; weekday text;
  applicable boolean; done boolean; problem text; rows jsonb:='[]';
begin
  weekday:=(array['mon','tue','wed','thu','fri','sat','sun'])[extract(isodow from local_day::date)::integer];
  select person into strict person_key from family_private.chore_people where household_id=hid and member_id=kid;
  for r in select * from family_private.chore_requirements where household_id=hid and member_id=kid order by slot,task_id loop
    select value into chore from jsonb_array_elements(source->'chores') where value->>'id'=r.task_id;
    problem:=null;
    if chore is null then problem:='This chore is no longer available in Todoist. Review the required chores.';
    elsif not (chore->'people' ? person_key) then problem:='This chore is no longer assigned to this child. Review the required chores.';
    elsif not (chore->'slots' ? r.slot) then problem:='This chore has changed timeslot. Review the required chores.'; end if;
    applicable:=problem is not null or ((chore->'days' ? weekday) and coalesce(chore->>'trackingSince',local_day)<=local_day);
    done:=problem is null and applicable and (chore #>> array['completions',local_day,r.slot,person_key,'by'])=person_key;
    rows:=rows||jsonb_build_array(jsonb_build_object('task_id',r.task_id,'slot',r.slot,'title',coalesce(chore->>'title','Unavailable chore'),'applicable',applicable,'done',coalesce(done,false),'problem',problem));
  end loop;
  return rows;
end;
$$;
revoke all on function family_private.chore_observations(uuid,uuid,jsonb) from public,anon,authenticated;

create function family_private.chore_service(operation text,caller_id uuid,payload jsonb,source jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me public.fc_members; h public.fc_households; binding family_private.chore_bridge;
  kid public.fc_members; mapping record; entry jsonb; required_entry jsonb; chore jsonb; observation jsonb;
  rows jsonb; children jsonb:='[]'; exemptions jsonb; today date:=(statement_timestamp() at time zone 'Australia/Adelaide')::date;
  same_source boolean; is_configured boolean; approved boolean; target uuid; amount integer; already integer; earned bigint;
begin
  -- This function is callable only by service_role. caller_id comes from the
  -- connector's verified Supabase Auth getUser(), never the browser request body.
  if operation not in ('context','view','configure','approve') then raise exception 'Unknown chores action'; end if;
  select * into me from family_private.member_for_user(caller_id);
  if me.id is null then raise exception 'Choose a profile or unlock parent mode first'; end if;
  if operation in ('configure','approve') and me.role<>'parent' then raise exception 'Parent access required'; end if;
  if operation='configure' then perform pg_advisory_xact_lock(hashtextextended('family_credits_chore_binding',0)); end if;
  if operation in ('configure','approve') then perform 1 from public.fc_households where id=me.household_id for update; end if;
  -- Recheck after waiting for a lock: a device may have been revoked meanwhile.
  select * into me from family_private.member_for_user(caller_id);
  if me.id is null then raise exception 'This dashboard is no longer connected'; end if;
  if operation in ('configure','approve') and me.role<>'parent' then raise exception 'Parent access expired. Unlock parent mode again'; end if;
  select * into strict h from public.fc_households where id=me.household_id;
  select * into binding from family_private.chore_bridge where singleton;
  if binding.household_id is not null and binding.household_id<>h.id then raise exception 'Chores is connected to a different household'; end if;
  if operation='context' then
    return jsonb_build_object('member',jsonb_build_object('id',me.id,'role',me.role),'household_id',h.id,'version',coalesce(binding.version,0));
  end if;
  if coalesce(source->>'environment','') not in ('local','hosted') or coalesce(source->>'project_id','') !~ '^[a-zA-Z0-9]+$'
    or jsonb_typeof(source->'chores') is distinct from 'array' or jsonb_array_length(source->'chores')>2000
    or (source->>'day')::date is distinct from today then raise exception 'Chores source is not current. Refresh and try again'; end if;
  same_source:=coalesce(binding.project_id=source->>'project_id' and binding.environment=source->>'environment',false);
  if operation='configure' then
    if coalesce((payload->>'version')::integer,-1)<>coalesce(binding.version,0) then raise exception 'The chore settings changed. Refresh before saving'; end if;
    if jsonb_typeof(payload->'children') is distinct from 'array'
      or jsonb_array_length(payload->'children')<>(select count(*) from public.fc_members where household_id=h.id and role='child' and active) then raise exception 'Configure every active child profile'; end if;
    delete from family_private.chore_people where household_id=h.id;
    for entry in select value from jsonb_array_elements(payload->'children') loop
      select * into kid from public.fc_members where id=(entry->>'member_id')::uuid and household_id=h.id and role='child' and active;
      if kid.id is null then raise exception 'Invalid child profile'; end if;
      if jsonb_typeof(entry->'required') is distinct from 'array' or jsonb_array_length(entry->'required') not between 1 and 200 then raise exception 'Select at least one required chore for each child'; end if;
      insert into family_private.chore_people values(h.id,kid.id,entry->>'person');
      for required_entry in select value from jsonb_array_elements(entry->'required') loop
        select value into chore from jsonb_array_elements(source->'chores') where value->>'id'=required_entry->>'task_id';
        if chore is null or not (chore->'people' ? (entry->>'person')) or not (chore->'slots' ? (required_entry->>'slot')) then raise exception 'Select current chores assigned to this child'; end if;
        insert into family_private.chore_requirements values(h.id,kid.id,required_entry->>'task_id',required_entry->>'slot');
      end loop;
    end loop;
    insert into family_private.chore_bridge(singleton,household_id,project_id,environment,version)
      values(true,h.id,source->>'project_id',source->>'environment',1)
      on conflict(singleton) do update set project_id=excluded.project_id,environment=excluded.environment,version=family_private.chore_bridge.version+1,updated_at=statement_timestamp()
      returning * into binding;
    insert into public.fc_audit(household_id,actor_id,action) values(h.id,me.id,'required_chores_configured');
    same_source:=true;
  end if;
  is_configured:=same_source and exists(select 1 from family_private.chore_people where household_id=h.id);
  if operation='approve' then
    if not is_configured then raise exception 'Connect the required chores for this source first'; end if;
    if coalesce((payload->>'version')::integer,-1)<>binding.version then raise exception 'The required chores changed. Refresh before approving'; end if;
    target:=(payload->>'member_id')::uuid;
    select * into kid from public.fc_members where id=target and household_id=h.id and role='child' and active;
    if kid.id is null or not exists(select 1 from family_private.chore_people where member_id=target and household_id=h.id) then raise exception 'Invalid child profile'; end if;
    if exists(select 1 from public.fc_audit where household_id=h.id and subject_id=target and action='daily_approved' and (created_at at time zone 'Australia/Adelaide')::date=today) then
      select coalesce(sum(l.amount),0)::integer into already from public.fc_ledger l where l.member_id=target and l.local_day=today and l.kind='daily';
      return jsonb_build_object('approved',true,'already_approved',true,'awarded',already);
    end if;
    rows:=family_private.chore_observations(h.id,target,source);
    if jsonb_array_length(rows)=0 then raise exception 'Select required chores first'; end if;
    exemptions:=coalesce(payload->'exemptions','[]'::jsonb);
    if jsonb_typeof(exemptions)<>'array' or jsonb_array_length(exemptions)>200 then raise exception 'Invalid not-needed decisions'; end if;
    for entry in select value from jsonb_array_elements(exemptions) loop
      if length(trim(coalesce(entry->>'reason',''))) not between 3 and 300 or not exists(select 1 from jsonb_array_elements(rows) x where x->>'task_id'=entry->>'task_id' and x->>'slot'=entry->>'slot' and (x->>'applicable')::boolean and x->>'problem' is null) then raise exception 'Give a reason for each applicable chore marked not needed'; end if;
    end loop;
    for observation in select value from jsonb_array_elements(rows) loop
      if observation->>'problem' is not null then raise exception '%',observation->>'problem'; end if;
      if (observation->>'applicable')::boolean and not (observation->>'done')::boolean
        and not exists(select 1 from jsonb_array_elements(exemptions) x where x->>'task_id'=observation->>'task_id' and x->>'slot'=observation->>'slot') then raise exception 'Some required chores are not finished yet'; end if;
    end loop;
    select least(h.daily_reward,h.max_balance-a.balance,greatest(0,h.daily_earning_limit-coalesce((select sum(l.amount) from public.fc_ledger l where l.member_id=target and l.local_day=today and l.amount>0 and l.kind<>'introductory'),0)))::integer
      into amount from public.fc_accounts a where a.member_id=target for update;
    if amount is null then raise exception 'Child credit account is missing'; end if;
    if amount>0 then
      insert into public.fc_ledger(household_id,member_id,actor_id,amount,kind,reason,operation_key)
        values(h.id,target,me.id,amount,'daily','Required chores approved','daily:'||today);
    end if;
    insert into family_private.chore_approvals values(h.id,target,today,me.id,binding.project_id,binding.environment,binding.version,rows,exemptions,amount,statement_timestamp());
    insert into public.fc_audit(household_id,actor_id,action,subject_id) values(h.id,me.id,'daily_approved',target);
    return jsonb_build_object('approved',true,'already_approved',false,'awarded',amount);
  end if;
  for kid in select * from public.fc_members where household_id=h.id and role='child' and active and (me.role='parent' or id=me.id) order by display_name loop
    select * into mapping from family_private.chore_people where member_id=kid.id and household_id=h.id;
    rows:=case when mapping.member_id is not null then family_private.chore_observations(h.id,kid.id,source) else '[]'::jsonb end;
    approved:=exists(select 1 from public.fc_audit where household_id=h.id and subject_id=kid.id and action='daily_approved' and (created_at at time zone 'Australia/Adelaide')::date=today);
    children:=children||jsonb_build_array(jsonb_build_object('member_id',kid.id,'name',kid.display_name,'person',mapping.person,'requirements',rows,'approved',approved));
  end loop;
  return jsonb_build_object('configured',is_configured,'source_mismatch',binding.household_id is not null and not same_source,
    'environment',source->>'environment','today',today,'version',coalesce(binding.version,0),'parent',me.role='parent','children',children,
    'catalogue',case when me.role='parent' then (select coalesce(jsonb_agg(jsonb_build_object('id',x->>'id','title',x->>'title','people',x->'people','slots',x->'slots','days',x->'days')),'[]'::jsonb) from jsonb_array_elements(source->'chores') x) else '[]'::jsonb end);
end;
$$;
create function public.fc_chore_bridge(operation text,caller_id uuid,payload jsonb default '{}',source jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select family_private.chore_service(operation,caller_id,payload,source)$$;
revoke all on function family_private.chore_service(text,uuid,jsonb,jsonb),public.fc_chore_bridge(text,uuid,jsonb,jsonb) from public,anon,authenticated;
grant usage on schema family_private to service_role;
grant execute on function family_private.chore_service(text,uuid,jsonb,jsonb),public.fc_chore_bridge(text,uuid,jsonb,jsonb) to service_role;

-- Eligibility must not depend on the truncated recent-activity list.
create function family_private.approved_members_today() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me public.fc_members;
begin
 if auth.uid() is null then return '[]'; end if;
 select * into me from family_private.current_member();
 if me.id is null then return '[]'; end if;
 return (select coalesce(jsonb_agg(distinct subject_id),'[]') from public.fc_audit where household_id=me.household_id and action='daily_approved' and (created_at at time zone 'Australia/Adelaide')::date=(statement_timestamp() at time zone 'Australia/Adelaide')::date and (me.role='parent' or subject_id=me.id));
end;
$$;
revoke all on function family_private.approved_members_today() from public,anon,authenticated;
grant execute on function family_private.approved_members_today() to authenticated;
create or replace function public.fc_snapshot() returns jsonb language sql security invoker set search_path='' as $$
 select family_private.snapshot()||jsonb_build_object('daily_approvals',family_private.approved_members_today())
$$;
revoke all on function public.fc_snapshot() from public,anon;
grant execute on function public.fc_snapshot() to authenticated;
