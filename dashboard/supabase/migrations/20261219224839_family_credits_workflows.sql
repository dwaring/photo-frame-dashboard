-- Prepared locally. Apply only after owner approval.
alter table public.fc_households
  add column credit_minutes integer not null default 15 check (credit_minutes = 15),
  add column daily_reward integer not null default 1 check (daily_reward between 0 and 3),
  add column school_limit integer not null default 30 check (school_limit between 0 and 180 and school_limit % 15 = 0),
  add column weekend_limit integer not null default 60 check (weekend_limit between 0 and 180 and weekend_limit % 15 = 0),
  add column holiday_limit integer not null default 60 check (holiday_limit between 0 and 180 and holiday_limit % 15 = 0),
  add column session_limit integer not null default 30 check (session_limit in (15,30)),
  add column break_minutes integer not null default 60 check (break_minutes between 15 and 240),
  add column free_days integer[] not null default '{1,4}' check (free_days <@ array[1,2,3,4,5,6,7] and cardinality(free_days) >= 2),
  add column window_start time not null default '16:00',
  add column window_end time not null default '19:00',
  add constraint fc_window_order check (window_start < window_end),
  add constraint fc_reward_cap check (daily_reward <= daily_earning_limit and daily_reward <= max_balance);
alter table public.fc_accounts add column reserved integer not null default 0 check (reserved >= 0 and reserved <= balance);

create table public.fc_responsibilities (
  id uuid primary key default gen_random_uuid(), household_id uuid not null references public.fc_households,
  title text not null check(length(trim(title)) between 1 and 120), category text not null default 'Every day',
  sort_order integer not null default 0, active boolean not null default true,
  days integer[] not null default '{1,2,3,4,5,6,7}' check(days <@ array[1,2,3,4,5,6,7]),
  unique(household_id,id)
);
create table public.fc_completions (
  household_id uuid not null, member_id uuid not null, responsibility_id uuid not null,
  local_day date not null, status text not null check(status in ('submitted','approved','not_applicable')),
  actor_id uuid not null, updated_at timestamptz not null default now(),
  primary key(member_id,responsibility_id,local_day),
  foreign key(household_id,member_id) references public.fc_members(household_id,id),
  foreign key(household_id,responsibility_id) references public.fc_responsibilities(household_id,id),
  foreign key(household_id,actor_id) references public.fc_members(household_id,id)
);
create table public.fc_jobs (
  id uuid primary key default gen_random_uuid(), household_id uuid not null references public.fc_households,
  title text not null check(length(trim(title)) between 1 and 120), description text not null default '',
  credits integer not null check(credits between 1 and 3), duration integer not null default 10 check(duration between 1 and 120),
  category text not null default 'Helping at home', supervision boolean not null default true,
  preapproval boolean not null default false, frequency_days integer not null default 7 check(frequency_days between 1 and 365),
  active boolean not null default true, unique(household_id,id)
);
create table public.fc_job_runs (
  id uuid primary key default gen_random_uuid(), household_id uuid not null, member_id uuid not null, job_id uuid not null,
  status text not null check(status in ('requested','in_progress','submitted','approved','declined','cancelled')),
  credits integer not null check(credits between 1 and 3), title text not null,
  local_day date not null, created_at timestamptz not null default now(), decision_note text not null default '',
  unique(member_id,job_id,local_day),
  foreign key(household_id,member_id) references public.fc_members(household_id,id),
  foreign key(household_id,job_id) references public.fc_jobs(household_id,id)
);
create table public.fc_rewards (
  id uuid primary key default gen_random_uuid(), household_id uuid not null references public.fc_households,
  title text not null check(length(trim(title)) between 1 and 120), cost integer not null check(cost between 1 and 8),
  active boolean not null default true, unique(household_id,id)
);
create table public.fc_redemptions (
  id uuid primary key default gen_random_uuid(), household_id uuid not null, member_id uuid not null, reward_id uuid not null,
  title text not null, cost integer not null check(cost between 1 and 8),
  status text not null default 'requested' check(status in ('requested','approved','declined')),
  created_at timestamptz not null default now(),
  foreign key(household_id,member_id) references public.fc_members(household_id,id),
  foreign key(household_id,reward_id) references public.fc_rewards(household_id,id)
);
create unique index fc_one_reward_request on public.fc_redemptions(member_id,reward_id) where status='requested';
create table public.fc_platforms (
  id uuid primary key default gen_random_uuid(), household_id uuid not null references public.fc_households,
  title text not null check(length(trim(title)) between 1 and 80), shared_console boolean not null default false,
  active boolean not null default true, unique(household_id,id)
);
create table public.fc_sessions (
  id uuid primary key default gen_random_uuid(), household_id uuid not null, platform_id uuid not null,
  duration integer not null check(duration in (15,30)),
  status text not null default 'requested' check(status in ('requested','approved','running','completed','cancelled','declined')),
  local_day date not null, requested_by uuid not null, created_at timestamptz not null default now(),
  started_at timestamptz, ends_at timestamptz,
  unique(household_id,id),
  foreign key(household_id,platform_id) references public.fc_platforms(household_id,id),
  foreign key(household_id,requested_by) references public.fc_members(household_id,id),
  check((started_at is null and ends_at is null and status <> 'running') or (started_at is not null and ends_at > started_at))
);
create table public.fc_session_members (
  household_id uuid not null, session_id uuid not null, member_id uuid not null,
  primary key(session_id,member_id),
  foreign key(household_id,session_id) references public.fc_sessions(household_id,id),
  foreign key(household_id,member_id) references public.fc_members(household_id,id)
);
create table public.fc_restrictions (
  id uuid primary key default gen_random_uuid(), household_id uuid not null, member_id uuid not null,
  explanation text not null check(length(trim(explanation)) between 1 and 300),
  created_at timestamptz not null default now(), ends_at timestamptz, removed_at timestamptz,
  foreign key(household_id,member_id) references public.fc_members(household_id,id),
  check(ends_at is null or ends_at > created_at)
);
create table public.fc_exceptions (
  household_id uuid not null references public.fc_households, local_day date not null,
  day_type text not null check(day_type in ('school','weekend','holiday','no_gaming')),
  primary key(household_id,local_day)
);
create table public.fc_audit (
  id bigint generated always as identity primary key, household_id uuid not null, actor_id uuid not null,
  action text not null, subject_id uuid, created_at timestamptz not null default now(),
  foreign key(household_id,actor_id) references public.fc_members(household_id,id)
);
create table family_private.invitations (
  code uuid primary key default gen_random_uuid(), household_id uuid not null, member_id uuid not null,
  expires_at timestamptz not null default now()+interval '24 hours', used_at timestamptz,
  foreign key(household_id,member_id) references public.fc_members(household_id,id)
);
alter table family_private.invitations enable row level security;
revoke all on family_private.invitations from public,anon,authenticated;

-- Shared dashboard identities have no parent privileges until a PIN is verified.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create table family_private.parent_pins (
  member_id uuid primary key references public.fc_members,
  pin_hash text not null, failures integer not null default 0,
  locked_until timestamptz
);
create table family_private.device_codes (
  code uuid primary key default gen_random_uuid(), household_id uuid not null references public.fc_households,
  parent_id uuid not null references public.fc_members,
  expires_at timestamptz not null default now()+interval '10 minutes', used_at timestamptz
);
create table family_private.devices (
  user_id uuid primary key references auth.users, household_id uuid not null references public.fc_households,
  active_child uuid references public.fc_members, parent_id uuid references public.fc_members,
  parent_until timestamptz, revoked_at timestamptz, created_at timestamptz not null default now()
);
alter table family_private.parent_pins enable row level security;
alter table family_private.device_codes enable row level security;
alter table family_private.devices enable row level security;
revoke all on family_private.parent_pins,family_private.device_codes,family_private.devices from public,anon,authenticated;
create function family_private.current_member() returns public.fc_members
language plpgsql stable security definer set search_path='' as $$
declare m public.fc_members; d family_private.devices;
begin
  if auth.uid() is null then return null; end if;
  select * into m from public.fc_members where user_id=auth.uid() and active;
  if m.id is not null then return m; end if;
  select * into d from family_private.devices where user_id=auth.uid() and revoked_at is null;
  if d.user_id is null then return null; end if;
  if d.parent_until>statement_timestamp() then
    select * into m from public.fc_members where id=d.parent_id and household_id=d.household_id and role='parent' and active;
  else
    select * into m from public.fc_members where id=d.active_child and household_id=d.household_id and role='child' and active;
  end if;
  return m;
end;
$$;
revoke all on function family_private.current_member() from public,anon,authenticated;
-- The read-policy helpers use the same server-authorised device identity as RPCs.
create or replace function family_private.is_parent(h uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from family_private.current_member() m where m.household_id=h and m.role='parent' and m.active)
$$;
create or replace function family_private.can_read_member(h uuid, member uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from family_private.current_member() m where m.household_id=h and m.active and (m.role='parent' or m.id=member))
$$;

-- Every household mutation serialises on the household row. This intentionally
-- favours simple correctness over throughput for a single small household.
create function family_private.require_parent(h uuid) returns uuid
language plpgsql stable security invoker set search_path='' as $$
declare actor uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  select id into actor from family_private.current_member() m where m.household_id=h and m.role='parent' and m.active;
  if actor is null then raise exception 'Parent access required'; end if;
  return actor;
end;
$$;

create function family_private.validate_session(sid uuid) returns void
language plpgsql security invoker set search_path='' as $$
declare s public.fc_sessions; h public.fc_households; kid uuid; today date;
  local_now timestamp; day_type text; daily_limit integer; used integer; last_end timestamptz; reserved_for_this integer;
begin
  select * into strict s from public.fc_sessions where id=sid;
  select * into strict h from public.fc_households where id=s.household_id;
  local_now:=statement_timestamp() at time zone 'Australia/Adelaide'; today:=local_now::date;
  select e.day_type into day_type from public.fc_exceptions e where e.household_id=h.id and e.local_day=today;
  day_type:=coalesce(day_type,case when extract(isodow from today) in (6,7) then 'weekend' else 'school' end);
  if s.local_day<>today then raise exception 'This request is from another day. Please request again'; end if;
  if day_type='no_gaming' or extract(isodow from today)::integer=any(h.free_days) then raise exception 'Today is a gaming-free day'; end if;
  if local_now::time < h.window_start or (local_now+make_interval(mins=>s.duration))::time>h.window_end
     or local_now::time>=h.window_end then raise exception 'Outside the allowed gaming window'; end if;
  if s.duration>h.session_limit then raise exception 'Session is longer than the household limit'; end if;
  if not exists(select 1 from public.fc_platforms where id=s.platform_id and active) then raise exception 'Platform unavailable'; end if;
  daily_limit:=case day_type when 'school' then h.school_limit when 'holiday' then h.holiday_limit else h.weekend_limit end;
  for kid in select member_id from public.fc_session_members where session_id=sid order by member_id loop
    if not exists(select 1 from public.fc_members where id=kid and household_id=h.id and role='child' and active) then raise exception 'Invalid participant'; end if;
    if exists(select 1 from public.fc_restrictions where member_id=kid and removed_at is null and (ends_at is null or ends_at>statement_timestamp())) then raise exception 'Gaming is paused for a participant'; end if;
    if not exists(select 1 from public.fc_audit where household_id=h.id and subject_id=kid and action='daily_approved' and (created_at at time zone 'Australia/Adelaide')::date=today) then
      raise exception 'Finish today''s responsibilities and ask a parent to approve them first';
    end if;
    reserved_for_this:=case when s.status='approved' then s.duration/h.credit_minutes else 0 end;
    if not exists(select 1 from public.fc_accounts where member_id=kid and balance-reserved+reserved_for_this>=s.duration/h.credit_minutes) then raise exception 'Not enough available credits'; end if;
    if exists(select 1 from public.fc_sessions other join public.fc_session_members sm on sm.session_id=other.id
      where other.id<>sid and other.status in ('requested','approved','running') and (sm.member_id=kid or other.platform_id=s.platform_id)) then raise exception 'Another session already needs to finish or be cancelled'; end if;
    select coalesce(sum(other.duration),0),max(other.ends_at) into used,last_end
      from public.fc_sessions other join public.fc_session_members sm on sm.session_id=other.id
      where sm.member_id=kid and other.id<>sid and other.local_day=today and other.started_at is not null;
    if used+s.duration>daily_limit then raise exception 'Daily gaming time limit reached'; end if;
    -- Break follows actual persisted allocation end, across local midnight too.
    select max(other.ends_at) into last_end from public.fc_sessions other join public.fc_session_members sm on sm.session_id=other.id where sm.member_id=kid and other.id<>sid and other.started_at is not null;
    if last_end is not null and statement_timestamp()<last_end+make_interval(mins=>h.break_minutes) then raise exception 'Time for a break before the next game'; end if;
  end loop;
end;
$$;

create function family_private.act(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me public.fc_members; h public.fc_households; kid public.fc_members; r record;
  hid uuid; target uuid; obj uuid; other uuid; sid uuid; actor uuid; today date;
  job public.fc_jobs; run public.fc_job_runs; reward public.fc_rewards; redemption public.fc_redemptions;
  session_row public.fc_sessions; device family_private.devices; code_row family_private.device_codes; pin_row family_private.parent_pins; n integer; granted integer; v_kind text; result jsonb:='{}';
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  -- One account cannot race to create two households.
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  select * into device from family_private.devices where user_id=auth.uid() and revoked_at is null;
  if op='pair_device' then
    if exists(select 1 from public.fc_members where user_id=auth.uid()) or device.user_id is not null then raise exception 'Sign out of the parent account before connecting a shared dashboard'; end if;
    select * into strict code_row from family_private.device_codes where code=(p->>'code')::uuid for update;
    if code_row.used_at is not null or code_row.expires_at<=statement_timestamp() then raise exception 'This dashboard code has expired or was used'; end if;
    perform 1 from public.fc_households where id=code_row.household_id for update;
    if not exists(select 1 from public.fc_members where id=code_row.parent_id and role='parent' and active) then raise exception 'Parent access is no longer available'; end if;
    insert into family_private.devices(user_id,household_id) values(auth.uid(),code_row.household_id);
    update family_private.device_codes set used_at=statement_timestamp() where code=code_row.code;
    insert into public.fc_audit(household_id,actor_id,action) values(code_row.household_id,code_row.parent_id,'dashboard_paired');
    return result;
  end if;
  if op in ('select_child','unlock_parent','lock_parent') then
    if device.user_id is null then raise exception 'Connect this dashboard first'; end if;
    perform 1 from public.fc_households where id=device.household_id for update;
    if op='select_child' then
      if not exists(select 1 from public.fc_members where id=(p->>'member_id')::uuid and household_id=device.household_id and role='child' and active) then raise exception 'Unknown child profile'; end if;
      update family_private.devices set active_child=(p->>'member_id')::uuid,parent_id=null,parent_until=null where user_id=auth.uid();
      return result;
    elsif op='lock_parent' then
      update family_private.devices set parent_id=null,parent_until=null where user_id=auth.uid();
      return result;
    else
      select * into kid from public.fc_members where id=(p->>'member_id')::uuid and household_id=device.household_id and role='parent' and active;
      if kid.id is null then raise exception 'Unknown parent'; end if;
      select * into pin_row from family_private.parent_pins where member_id=kid.id for update;
      if pin_row.member_id is null then return jsonb_build_object('error','This parent needs to set their PIN first'); end if;
      if pin_row.locked_until>statement_timestamp() then return jsonb_build_object('error','Too many attempts. Please wait five minutes before trying again'); end if;
      -- Return failures rather than raising: raised errors would roll back the attempt counter.
      if p->>'pin' is null or length(p->>'pin')<>6 or extensions.crypt(p->>'pin',pin_row.pin_hash)<>pin_row.pin_hash then
        update family_private.parent_pins set failures=case when locked_until is not null and locked_until<=statement_timestamp() then 1 else failures+1 end,
          locked_until=case when failures>=4 and (locked_until is null or locked_until>statement_timestamp()) then statement_timestamp()+interval '5 minutes' else null end
          where member_id=kid.id;
        return jsonb_build_object('error','That PIN did not match. Please try again');
      end if;
      update family_private.parent_pins set failures=0,locked_until=null where member_id=kid.id;
      update family_private.devices set parent_id=kid.id,parent_until=statement_timestamp()+interval '5 minutes' where user_id=auth.uid();
      insert into public.fc_audit(household_id,actor_id,action) values(device.household_id,kid.id,'parent_unlocked');
      return result;
    end if;
  end if;

  select * into me from family_private.current_member();
  if op='join' then
    if coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'A parent account is needed to accept a parent invitation'; end if;
    if me.id is not null then raise exception 'This account already belongs to a household'; end if;
    select * into strict r from family_private.invitations where code=(p->>'code')::uuid for update;
    if r.used_at is not null or r.expires_at<=statement_timestamp() then raise exception 'Invitation has expired or was used'; end if;
    perform 1 from public.fc_households where id=r.household_id for update;
    update public.fc_members set user_id=auth.uid() where id=r.member_id and user_id is null and active;
    if not found then raise exception 'This profile is already linked'; end if;
    update family_private.invitations set used_at=statement_timestamp() where code=r.code;
    insert into public.fc_audit(household_id,actor_id,action,subject_id) values(r.household_id,r.member_id,'joined',r.member_id);
    return result;
  end if;
  if op='onboard' then
    if coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'A parent account is needed for first-time setup'; end if;
    if me.id is not null or exists(select 1 from public.fc_members where user_id=auth.uid()) then raise exception 'This account already belongs to a household'; end if;
    if jsonb_typeof(p->'children') is distinct from 'array' or jsonb_array_length(p->'children') not between 1 and 6 then raise exception 'Add between one and six children'; end if;
    insert into public.fc_households(name) values(coalesce(nullif(trim(p->>'household'),''),'Our family')) returning id into hid;
    insert into public.fc_members(household_id,user_id,display_name,role) values(hid,auth.uid(),p->>'parent','parent') returning * into me;
    insert into public.fc_members(household_id,display_name,role) values(hid,coalesce(nullif(p->>'other_parent',''),'Other parent'),'parent');
    for r in select value from jsonb_array_elements_text(p->'children') loop
      insert into public.fc_members(household_id,display_name,role) values(hid,r.value,'child') returning * into kid;
      insert into public.fc_accounts(member_id,household_id) values(kid.id,hid);
      if coalesce((p->>'introductory')::boolean,false) then
        insert into public.fc_ledger(household_id,member_id,actor_id,amount,kind,reason,operation_key) values(hid,kid.id,me.id,3,'introductory','Welcome to Family Credits','introductory');
      end if;
    end loop;
    if (select count(*) from public.fc_members where household_id=hid and role='child') not between 1 and 6 then raise exception 'Add between one and six children'; end if;
    insert into public.fc_responsibilities(household_id,title,category,sort_order)
    select hid,title,category,ord::integer from (values
      ('Make bed','Morning',1),('Get dressed','Morning',2),('Eat breakfast','Morning',3),('Brush teeth','Morning',4),('Put pyjamas away','Morning',5),('Clear breakfast dishes','Morning',6),
      ('Put dirty clothes in the laundry basket','Personal',7),('Tidy bedroom','Personal',8),('Put away toys and activities','Personal',9),('Reading or homework when needed','Personal',10),
      ('Help with one everyday household chore','Helping at home',11),('Enjoy some physical activity','Healthy habits',12),('Enjoy a non-screen activity','Healthy habits',13)) as v(title,category,ord);
    insert into public.fc_jobs(household_id,title,credits,duration,supervision,preapproval)
    select hid,title,credits,duration,true,credits=3 from (values
      ('Set the dinner table',1,10),('Water pot plants',1,10),('Match and fold socks',1,10),('Help unpack groceries',1,10),('Wipe down the dining table',1,10),('Collect rubbish from rooms',1,10),('Put clean cutlery away',1,10),('Sweep a small area',1,10),('Help pack school bags',1,10),('Organise shoes by the door',1,10),('Refill toilet rolls',1,10),
      ('Help prepare dinner',2,20),('Help fold a basket of washing',2,20),('Vacuum a room',2,20),('Sweep the alfresco area',2,20),('Help wash the car',2,20),('Help with gardening',2,20),('Organise a bookshelf',2,20),('Help change bed linen',2,20),('Clean outdoor furniture',2,20),('Help organise the pantry',2,20),
      ('Help with a family DIY project',3,30),('Participate in a garden clean-up',3,30),('Help clean a car inside and out',3,30),('Sort toys for donation',3,30),('Assist with a larger household clean-up',3,30),('Help organise the garage under supervision',3,30)) as v(title,credits,duration);
    insert into public.fc_rewards(household_id,title,cost) select hid,title,cost from (values
      ('Choose the family board game',1),('Choose the family movie',2),('Choose a weekend breakfast',3),('Choose a family dinner',4),('Choose a weekend family activity',6)) as v(title,cost);
    insert into public.fc_platforms(household_id,title) values(hid,'PlayStation 5');
    insert into public.fc_audit(household_id,actor_id,action) values(hid,me.id,'household_created');
    return jsonb_build_object('household_id',hid);
  end if;
  if me.id is null then raise exception 'Create or join a household first'; end if;
  select * into strict h from public.fc_households where id=me.household_id for update;
  select * into me from family_private.current_member();
  if me.id is null or me.household_id<>h.id then raise exception 'This dashboard no longer has household access'; end if;
  hid:=h.id; today:=(statement_timestamp() at time zone 'Australia/Adelaide')::date;
  target:=coalesce((p->>'member_id')::uuid,me.id); obj:=(p->>'id')::uuid;
  if op in ('invite','approve_day','approve_start','approve_job','decline_job','approve_reward','decline_reward','approve_session','start_session','finish_session','decline_session','bonus','pause','unpause','settings','catalogue','exception','set_pin','device_code','revoke_device') then actor:=family_private.require_parent(hid); end if;
  if op in ('task','approve_day','request_job','request_reward','request_session','bonus','pause','unpause') then
    select * into strict kid from public.fc_members where id=target and household_id=hid and role='child' and active;
    if me.role<>'parent' and me.id<>target then raise exception 'This profile is private'; end if;
  end if;
  if op='set_pin' then
    if me.user_id is distinct from auth.uid() then raise exception 'Sign in to your parent account to change your PIN'; end if;
    if p->>'pin' is null or p->>'pin' !~ '^[0-9]{6}$' then raise exception 'Choose a six-digit parent PIN'; end if;
    insert into family_private.parent_pins(member_id,pin_hash) values(me.id,extensions.crypt(p->>'pin',extensions.gen_salt('bf',10)))
      on conflict(member_id) do update set pin_hash=excluded.pin_hash,failures=0,locked_until=null;
    update family_private.devices set parent_until=null,parent_id=null where household_id=hid and parent_id=me.id;
  elsif op='device_code' then
    if me.user_id is distinct from auth.uid() then raise exception 'Sign in to your parent account to connect a new dashboard'; end if;
    if not exists(select 1 from family_private.parent_pins where member_id=me.id) then raise exception 'Set your parent PIN before connecting a dashboard'; end if;
    insert into family_private.device_codes(household_id,parent_id) values(hid,me.id) returning code into obj;
    result:=jsonb_build_object('code',obj);
  elsif op='revoke_device' then
    update family_private.devices set revoked_at=statement_timestamp(),parent_until=null,parent_id=null where household_id=hid and user_id=(p->>'device_id')::uuid;
  elsif op='invite' then
    if not exists(select 1 from public.fc_members where id=target and household_id=hid and user_id is null and active) then raise exception 'Choose an unlinked household profile'; end if;
    insert into family_private.invitations(household_id,member_id) values(hid,target) returning code into obj;
    result:=jsonb_build_object('code',obj);
  elsif op='task' then
    if not exists(select 1 from public.fc_responsibilities where id=obj and household_id=hid and active and extract(isodow from today)::integer=any(days)) then raise exception 'This responsibility is not applicable today'; end if;
    if exists(select 1 from public.fc_ledger where member_id=target and kind='daily' and local_day=today) then raise exception 'Today is already approved'; end if;
    v_kind:=case when p->>'status'='not_applicable' and me.role='parent' then 'not_applicable' else 'submitted' end;
    insert into public.fc_completions(household_id,member_id,responsibility_id,local_day,status,actor_id)
      values(hid,target,obj,today,v_kind,me.id) on conflict(member_id,responsibility_id,local_day) do update set status=excluded.status,actor_id=excluded.actor_id,updated_at=statement_timestamp();
  elsif op='approve_day' then
    if exists(select 1 from public.fc_responsibilities t where t.household_id=hid and t.active and extract(isodow from today)::integer=any(t.days)
      and not exists(select 1 from public.fc_completions c where c.member_id=target and c.responsibility_id=t.id and c.local_day=today)) then raise exception 'There are still responsibilities to finish or mark not applicable'; end if;
    if not exists(select 1 from public.fc_responsibilities where household_id=hid and active) then raise exception 'Add responsibilities first'; end if;
    if exists(select 1 from public.fc_audit where household_id=hid and subject_id=target and action='daily_approved' and (created_at at time zone 'Australia/Adelaide')::date=today) then return result; end if;
    update public.fc_completions set status='approved' where member_id=target and local_day=today and status='submitted';
    -- Eligibility and award are separate: reaching a cap must not withhold eligibility.
    select least(h.daily_reward,h.max_balance-a.balance,greatest(0,h.daily_earning_limit-coalesce((select sum(amount) from public.fc_ledger where member_id=target and local_day=today and amount>0 and kind<>'introductory'),0)))::integer into granted from public.fc_accounts a where a.member_id=target;
    if granted>0 then insert into public.fc_ledger(household_id,member_id,actor_id,amount,kind,reason,operation_key) values(hid,target,actor,granted,'daily','Daily responsibilities completed','daily:'||today); end if;
    insert into public.fc_audit(household_id,actor_id,action,subject_id) values(hid,actor,'daily_approved',target);
  elsif op='request_job' then
    select * into strict job from public.fc_jobs where id=obj and household_id=hid and active;
    if exists(select 1 from public.fc_job_runs where member_id=target and job_id=obj and status not in ('declined','cancelled') and local_day>today-job.frequency_days) then raise exception 'You have already helped with this job recently'; end if;
    select least(h.max_balance-a.balance,greatest(0,h.daily_earning_limit-coalesce((select sum(amount) from public.fc_ledger where member_id=target and local_day=today and amount>0 and kind<>'introductory'),0))) into n from public.fc_accounts a where member_id=target;
    if n<job.credits then raise exception 'This job would exceed today''s earning or bank limit'; end if;
    insert into public.fc_job_runs(household_id,member_id,job_id,status,credits,title,local_day) values(hid,target,obj,case when job.preapproval then 'requested' else 'in_progress' end,job.credits,job.title,today);
  elsif op in ('submit_job','approve_start','approve_job','decline_job','cancel_job') then
    select * into strict run from public.fc_job_runs where id=obj and household_id=hid for update;
    if me.role<>'parent' and run.member_id<>me.id then raise exception 'This job is private'; end if;
    if op='submit_job' and run.status='in_progress' then update public.fc_job_runs set status='submitted' where id=obj;
    elsif op='cancel_job' and run.status in ('requested','in_progress','submitted') then update public.fc_job_runs set status='cancelled' where id=obj;
    elsif op='approve_start' and run.status='requested' then update public.fc_job_runs set status='in_progress' where id=obj;
    elsif op='approve_job' and run.status='submitted' then
      insert into public.fc_ledger(household_id,member_id,actor_id,amount,kind,reason,operation_key) values(hid,run.member_id,actor,run.credits,'job',run.title,'job:'||obj);
      update public.fc_job_runs set status='approved' where id=obj;
    elsif op='approve_job' and run.status='approved' then return result;
    elsif op='decline_job' and run.status in ('requested','submitted','in_progress') then update public.fc_job_runs set status='declined',decision_note=left(coalesce(p->>'reason',''),300) where id=obj;
    else raise exception 'This job has already changed. Refresh and try again'; end if;
  elsif op='request_reward' then
    select * into strict reward from public.fc_rewards where id=obj and household_id=hid and active;
    if not exists(select 1 from public.fc_accounts where member_id=target and balance-reserved>=reward.cost) then raise exception 'Not enough available credits'; end if;
    insert into public.fc_redemptions(household_id,member_id,reward_id,title,cost) values(hid,target,obj,reward.title,reward.cost);
  elsif op in ('approve_reward','decline_reward') then
    select * into strict redemption from public.fc_redemptions where id=obj and household_id=hid for update;
    if redemption.status<>'requested' then return result; end if;
    if op='approve_reward' then
      if not exists(select 1 from public.fc_accounts where member_id=redemption.member_id and balance-reserved>=redemption.cost) then raise exception 'These credits are reserved or already spent'; end if;
      insert into public.fc_ledger(household_id,member_id,actor_id,amount,kind,reason,operation_key) values(hid,redemption.member_id,actor,-redemption.cost,'redemption',redemption.title,'reward:'||obj);
    end if;
    update public.fc_redemptions set status=case op when 'approve_reward' then 'approved' else 'declined' end where id=obj;
  elsif op='request_session' then
    n:=(p->>'duration')::integer;
    insert into public.fc_sessions(household_id,platform_id,duration,local_day,requested_by) values(hid,obj,n,today,me.id) returning id into sid;
    insert into public.fc_session_members values(hid,sid,target);
    other:=(p->>'other_member_id')::uuid;
    if other is not null and other<>target then
      if not exists(select 1 from public.fc_members where id=other and household_id=hid and role='child' and active) then raise exception 'Invalid participant'; end if;
      insert into public.fc_session_members values(hid,sid,other);
    end if;
    perform family_private.validate_session(sid);
  elsif op in ('approve_session','start_session','cancel_session','finish_session','decline_session') then
    select * into strict session_row from public.fc_sessions where id=obj and household_id=hid for update;
    if me.role<>'parent' and not exists(select 1 from public.fc_session_members where session_id=obj and member_id=me.id) then raise exception 'This session is private'; end if;
    if op='approve_session' and session_row.status='requested' then
      perform family_private.validate_session(obj);
      update public.fc_accounts set reserved=reserved+session_row.duration/h.credit_minutes where member_id in(select member_id from public.fc_session_members where session_id=obj);
      update public.fc_sessions set status='approved' where id=obj;
    elsif op='start_session' and session_row.status='approved' then
      perform family_private.validate_session(obj);
      for r in select member_id from public.fc_session_members where session_id=obj order by member_id loop
        update public.fc_accounts set reserved=reserved-session_row.duration/h.credit_minutes where member_id=r.member_id;
        insert into public.fc_ledger(household_id,member_id,actor_id,amount,kind,reason,operation_key) values(hid,r.member_id,actor,-session_row.duration/h.credit_minutes,'redemption','Gaming session · '||session_row.duration||' minutes','session:'||obj);
      end loop;
      update public.fc_sessions set status='running',started_at=statement_timestamp(),ends_at=statement_timestamp()+make_interval(mins=>duration) where id=obj;
    elsif op in ('cancel_session','decline_session') and session_row.status in ('requested','approved') then
      if session_row.status='approved' then update public.fc_accounts set reserved=reserved-session_row.duration/h.credit_minutes where member_id in(select member_id from public.fc_session_members where session_id=obj); end if;
      update public.fc_sessions set status=case op when 'decline_session' then 'declined' else 'cancelled' end where id=obj;
    elsif op='finish_session' and session_row.status='running' then
      update public.fc_sessions set status='completed' where id=obj;
    elsif (op='start_session' and session_row.status in ('running','completed')) or (op='approve_session' and session_row.status='approved') or (op='finish_session' and session_row.status='completed') or (op='cancel_session' and session_row.status='cancelled') then return result;
    else raise exception 'This session has already changed. Refresh and try again'; end if;
  elsif op='bonus' then
    if exists(select 1 from public.fc_ledger where household_id=hid and member_id=target and operation_key='bonus:'||(p->>'operation_key')::uuid) then return result; end if;
    insert into public.fc_ledger(household_id,member_id,actor_id,amount,kind,reason,operation_key) values(hid,target,actor,(p->>'amount')::integer,'bonus',p->>'reason','bonus:'||(p->>'operation_key')::uuid);
  elsif op='pause' then
    insert into public.fc_restrictions(household_id,member_id,explanation,ends_at) values(hid,target,p->>'reason',nullif(p->>'ends_at','')::timestamptz);
  elsif op='unpause' then
    update public.fc_restrictions set removed_at=statement_timestamp() where member_id=target and household_id=hid and removed_at is null;
  elsif op='settings' then
    if exists(select 1 from public.fc_accounts where household_id=hid and balance>(p->>'max_balance')::integer) then raise exception 'The bank cap cannot be below an existing balance'; end if;
    update public.fc_households set max_balance=(p->>'max_balance')::integer,daily_earning_limit=(p->>'daily_earning_limit')::integer,bonus_daily_limit=(p->>'bonus_daily_limit')::integer,daily_reward=(p->>'daily_reward')::integer,
      school_limit=(p->>'school_limit')::integer,weekend_limit=(p->>'weekend_limit')::integer,holiday_limit=(p->>'holiday_limit')::integer,session_limit=(p->>'session_limit')::integer,break_minutes=(p->>'break_minutes')::integer,
      window_start=(p->>'window_start')::time,window_end=(p->>'window_end')::time,free_days=array(select jsonb_array_elements_text(p->'free_days')::integer) where id=hid;
  elsif op='catalogue' then
    v_kind:=p->>'kind';
    if v_kind='responsibility' then
      if obj is null then insert into public.fc_responsibilities(household_id,title,sort_order) values(hid,p->>'title',100);
      else update public.fc_responsibilities set active=coalesce((p->>'active')::boolean,active), title=coalesce(p->>'title',title) where id=obj and household_id=hid; end if;
    elsif v_kind='job' then
      if obj is null then insert into public.fc_jobs(household_id,title,credits,duration,preapproval) values(hid,p->>'title',(p->>'credits')::integer,coalesce((p->>'duration')::integer,10),true);
      else update public.fc_jobs set active=coalesce((p->>'active')::boolean,active) where id=obj and household_id=hid; end if;
    elsif v_kind='reward' then
      if obj is null then insert into public.fc_rewards(household_id,title,cost) values(hid,p->>'title',(p->>'cost')::integer);
      else update public.fc_rewards set active=coalesce((p->>'active')::boolean,active) where id=obj and household_id=hid; end if;
    elsif v_kind='platform' then
      if obj is null then insert into public.fc_platforms(household_id,title,shared_console) values(hid,p->>'title',coalesce((p->>'shared_console')::boolean,false));
      else update public.fc_platforms set active=coalesce((p->>'active')::boolean,active) where id=obj and household_id=hid; end if;
    else raise exception 'Unknown catalogue'; end if;
  elsif op='exception' then
    insert into public.fc_exceptions values(hid,(p->>'date')::date,p->>'day_type') on conflict(household_id,local_day) do update set day_type=excluded.day_type;
  else raise exception 'Unknown action'; end if;
  insert into public.fc_audit(household_id,actor_id,action,subject_id) values(hid,me.id,op,coalesce(obj,target));
  return result;
end;
$$;

-- Explicit invoker API shell. All privileged logic stays in the private schema;
-- the private dispatcher validates the signed-in identity on every call.
create function public.fc_action(op text,p jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select family_private.act(op,p)$$;
revoke all on function family_private.require_parent(uuid), family_private.validate_session(uuid),family_private.act(text,jsonb), public.fc_action(text,jsonb) from public,anon,authenticated;
grant execute on function family_private.act(text,jsonb),public.fc_action(text,jsonb) to authenticated;

-- Private snapshots return only the caller's household and own child history.
create function family_private.snapshot() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare m public.fc_members; h public.fc_households; today date; data jsonb; device family_private.devices; profiles jsonb; parents jsonb;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  select * into device from family_private.devices where user_id=auth.uid() and revoked_at is null;
  select * into m from family_private.current_member();
  if device.user_id is not null then
    select coalesce(jsonb_agg(jsonb_build_object('id',id,'display_name',display_name,'role',role)),'[]') into profiles from public.fc_members where household_id=device.household_id and role='child' and active;
    select coalesce(jsonb_agg(jsonb_build_object('id',id,'display_name',display_name)),'[]') into parents from public.fc_members where household_id=device.household_id and role='parent' and active;
  end if;
  if m.id is null then
    if device.user_id is not null then return jsonb_build_object('needs_profile',true,'device',true,'profiles',profiles,'parents',parents); end if;
    if coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then return jsonb_build_object('needs_pair',true); end if;
    return jsonb_build_object('needs_onboarding',true);
  end if;
  select * into strict h from public.fc_households where id=m.household_id;
  today:=(statement_timestamp() at time zone 'Australia/Adelaide')::date;
  data:=jsonb_build_object('device',device.user_id is not null,'profiles',coalesce(profiles,'[]'),'parents',coalesce(parents,'[]'),'parent_until',device.parent_until,'me',to_jsonb(m)-'user_id','rules',to_jsonb(h),'today',today,'server_now',statement_timestamp());
  return data || jsonb_build_object(
    'devices',case when m.role='parent' then (select coalesce(jsonb_agg(jsonb_build_object('id',user_id,'created_at',created_at)),'[]') from family_private.devices where household_id=h.id and revoked_at is null) else '[]'::jsonb end,
    'members',(select coalesce(jsonb_agg((to_jsonb(x)-'user_id') || jsonb_build_object('linked',x.user_id is not null)),'[]') from public.fc_members x where household_id=h.id and active and (m.role='parent' or x.id=m.id)),
    'accounts',(select coalesce(jsonb_agg(x),'[]') from public.fc_accounts x where household_id=h.id and (m.role='parent' or member_id=m.id)),
    'tasks',(select coalesce(jsonb_agg(x order by sort_order),'[]') from public.fc_responsibilities x where household_id=h.id and active and extract(isodow from today)::integer=any(days)),
    'completions',(select coalesce(jsonb_agg(x),'[]') from public.fc_completions x where household_id=h.id and local_day=today and (m.role='parent' or member_id=m.id)),
    'jobs',(select coalesce(jsonb_agg(x order by credits,title),'[]') from public.fc_jobs x where household_id=h.id and active),
    'job_runs',(select coalesce(jsonb_agg(x order by created_at desc),'[]') from public.fc_job_runs x where household_id=h.id and (m.role='parent' or member_id=m.id)),
    'rewards',(select coalesce(jsonb_agg(x order by cost),'[]') from public.fc_rewards x where household_id=h.id and active),
    'redemptions',(select coalesce(jsonb_agg(x order by created_at desc),'[]') from public.fc_redemptions x where household_id=h.id and (m.role='parent' or member_id=m.id)),
    'platforms',(select coalesce(jsonb_agg(x),'[]') from public.fc_platforms x where household_id=h.id and active),
    'sessions',(select coalesce(jsonb_agg(x order by created_at desc),'[]') from public.fc_sessions x where household_id=h.id and (m.role='parent' or exists(select 1 from public.fc_session_members sm where sm.session_id=x.id and sm.member_id=m.id))),
    'session_members',(select coalesce(jsonb_agg(x),'[]') from public.fc_session_members x where household_id=h.id and (m.role='parent' or member_id=m.id)),
    'restrictions',(select coalesce(jsonb_agg(x),'[]') from public.fc_restrictions x where household_id=h.id and removed_at is null and (ends_at is null or ends_at>statement_timestamp()) and (m.role='parent' or member_id=m.id)),
    'exceptions',(select coalesce(jsonb_agg(x),'[]') from public.fc_exceptions x where household_id=h.id),
    'ledger',(select coalesce(jsonb_agg(x order by created_at desc),'[]') from (select * from public.fc_ledger where household_id=h.id and (m.role='parent' or member_id=m.id) order by created_at desc limit 200) x),
    'audit',(select coalesce(jsonb_agg(x order by created_at desc),'[]') from (select * from public.fc_audit where household_id=h.id and (m.role='parent' or subject_id=m.id) order by created_at desc limit 100) x));
end;
$$;
create function public.fc_snapshot() returns jsonb language sql security invoker set search_path='' as $$select family_private.snapshot()$$;
revoke all on function family_private.snapshot(),public.fc_snapshot() from public,anon,authenticated;
grant execute on function family_private.snapshot(),public.fc_snapshot() to authenticated;

-- New tables are available exclusively through the checked API. RLS is also
-- enabled as defence in depth, with no direct browser grants or write policies.
do $$
declare t text;
begin
  foreach t in array array['fc_responsibilities','fc_completions','fc_jobs','fc_job_runs','fc_rewards','fc_redemptions','fc_platforms','fc_sessions','fc_session_members','fc_restrictions','fc_exceptions','fc_audit'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('create index %I on public.%I(household_id)',t||'_household',t);
  end loop;
end;
$$;
revoke all on sequence public.fc_audit_id_seq from public,anon,authenticated;
