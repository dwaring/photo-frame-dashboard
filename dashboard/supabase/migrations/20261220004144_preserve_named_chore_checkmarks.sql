-- Match the existing Chores UI: the named-person checkmark is authoritative.
-- Optional completion attribution metadata must not hide a valid legacy checkmark.
create or replace function family_private.chore_observations(hid uuid,kid uuid,source jsonb) returns jsonb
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
    done:=problem is null and applicable and jsonb_typeof(chore #> array['completions',local_day,r.slot,person_key])='object';
    rows:=rows||jsonb_build_array(jsonb_build_object('task_id',r.task_id,'slot',r.slot,'title',coalesce(chore->>'title','Unavailable chore'),'applicable',applicable,'done',coalesce(done,false),'problem',problem));
  end loop;
  return rows;
end;
$$;
revoke all on function family_private.chore_observations(uuid,uuid,jsonb) from public,anon,authenticated;

