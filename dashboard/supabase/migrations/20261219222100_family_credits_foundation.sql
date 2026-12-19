-- Foundation only. No household data, user provisioning or browser write API.
create schema if not exists family_private;
revoke all on schema family_private from public, anon, authenticated;
grant usage on schema family_private to authenticated;

create table public.fc_households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 100),
  timezone text not null default 'Australia/Adelaide' check (timezone = 'Australia/Adelaide'),
  max_balance integer not null default 8 check (max_balance between 1 and 100),
  daily_earning_limit integer not null default 3 check (daily_earning_limit between 1 and 100),
  bonus_daily_limit integer not null default 1 check (bonus_daily_limit between 0 and 100),
  created_at timestamptz not null default now()
);

create table public.fc_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.fc_households(id),
  user_id uuid unique references auth.users(id),
  display_name text not null check (length(trim(display_name)) between 1 and 60),
  role text not null check (role in ('parent', 'child')),
  active boolean not null default true,
  unique (household_id, id)
);
create index fc_members_household on public.fc_members(household_id);

-- Internal helpers avoid recursive member RLS. Explicit identity checks;
-- no caller-supplied user IDs or editable JWT metadata determine permissions.
create function family_private.is_parent(h uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.fc_members m
    where m.household_id = h and m.user_id = auth.uid()
      and m.role = 'parent' and m.active
  );
$$;
create function family_private.can_read_member(h uuid, member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    family_private.is_parent(h) or exists (
      select 1 from public.fc_members m where m.household_id = h
        and m.id = member and m.user_id = auth.uid() and m.active
    )
  );
$$;
revoke all on function family_private.is_parent(uuid) from public, anon;
revoke all on function family_private.can_read_member(uuid, uuid) from public, anon;
grant execute on function family_private.is_parent(uuid) to authenticated;
grant execute on function family_private.can_read_member(uuid, uuid) to authenticated;

create table public.fc_accounts (
  member_id uuid primary key,
  household_id uuid not null,
  balance integer not null default 0 check (balance >= 0),
  foreign key (household_id, member_id) references public.fc_members(household_id, id)
);
create index fc_accounts_household on public.fc_accounts(household_id);

create table public.fc_ledger (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  member_id uuid not null references public.fc_accounts(member_id),
  actor_id uuid not null,
  amount integer not null check (amount <> 0 and amount between -100 and 100),
  kind text not null check (kind in ('daily', 'job', 'bonus', 'introductory', 'redemption', 'correction')),
  reason text not null check (length(trim(reason)) between 1 and 500),
  -- Retry key generated from the originating operation, never from each HTTP attempt.
  operation_key text not null check (length(operation_key) between 1 and 200),
  local_day date not null,
  created_at timestamptz not null,
  foreign key (household_id, member_id) references public.fc_members(household_id, id),
  foreign key (household_id, actor_id) references public.fc_members(household_id, id),
  unique (household_id, member_id, operation_key),
  check (kind not in ('daily', 'job', 'bonus', 'introductory') or amount > 0),
  check (kind <> 'redemption' or amount < 0)
);
create unique index fc_ledger_daily_once on public.fc_ledger(member_id, local_day) where kind = 'daily';
create index fc_ledger_member_day on public.fc_ledger(member_id, local_day);
create index fc_ledger_household on public.fc_ledger(household_id);
create index fc_ledger_actor on public.fc_ledger(actor_id);

-- All future authorised write APIs must insert ledger rows, never edit balances.
-- Account locking serialises both parents' awards for the same child.
create function family_private.post_credit() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  a public.fc_accounts%rowtype;
  rules public.fc_households%rowtype;
  earned bigint;
  bonuses bigint;
begin
  if not exists (select 1 from public.fc_members where id = new.member_id
      and household_id = new.household_id and role = 'child' and active) then
    raise exception 'Credits require an active child account';
  end if;
  if not exists (select 1 from public.fc_members where id = new.actor_id
      and household_id = new.household_id and role = 'parent' and active) then
    raise exception 'A parent must authorise credit movements';
  end if;
  select * into strict rules from public.fc_households where id = new.household_id for share;
  select * into strict a from public.fc_accounts where member_id = new.member_id for update;
  new.created_at := statement_timestamp();
  new.local_day := (new.created_at at time zone rules.timezone)::date;
  if a.balance + new.amount < 0 or a.balance + new.amount > rules.max_balance then
    raise exception 'Credit balance limit exceeded';
  end if;
  -- Introductory grants are separately recorded; all other positive movements,
  -- including positive corrections, count towards the daily cap. Debits do not reset it.
  if new.amount > 0 and new.kind <> 'introductory' then
    select coalesce(sum(amount) filter (where amount > 0 and kind <> 'introductory'), 0),
      coalesce(sum(amount) filter (where kind = 'bonus'), 0)
      into earned, bonuses from public.fc_ledger
      where member_id = new.member_id and local_day = new.local_day;
    if earned + new.amount > rules.daily_earning_limit then
      raise exception 'Daily earning limit exceeded';
    end if;
    if new.kind = 'bonus' and bonuses + new.amount > rules.bonus_daily_limit then
      raise exception 'Daily bonus limit exceeded';
    end if;
  end if;
  update public.fc_accounts set balance = balance + new.amount where member_id = new.member_id;
  return new;
end;
$$;
create trigger fc_post_credit before insert on public.fc_ledger
for each row execute function family_private.post_credit();

create function family_private.reject_ledger_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Credit history is immutable; use a compensating transaction';
end;
$$;
create trigger fc_immutable_ledger before update or delete or truncate on public.fc_ledger
for each statement execute function family_private.reject_ledger_change();
revoke all on function family_private.post_credit() from public, anon, authenticated;
revoke all on function family_private.reject_ledger_change() from public, anon, authenticated;

alter table public.fc_households enable row level security;
alter table public.fc_members enable row level security;
alter table public.fc_accounts enable row level security;
alter table public.fc_ledger enable row level security;
revoke all on public.fc_households, public.fc_members, public.fc_accounts, public.fc_ledger from public, anon, authenticated;
grant select on public.fc_households, public.fc_members, public.fc_accounts, public.fc_ledger to authenticated;
create policy fc_household_parent_read on public.fc_households for select to authenticated
using (family_private.is_parent(id));
create policy fc_member_read on public.fc_members for select to authenticated
using (family_private.can_read_member(household_id, id));
create policy fc_account_read on public.fc_accounts for select to authenticated
using (family_private.can_read_member(household_id, member_id));
create policy fc_ledger_read on public.fc_ledger for select to authenticated
using (family_private.can_read_member(household_id, member_id));
