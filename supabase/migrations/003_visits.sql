-- Daily aggregates only. No browser IDs or account IDs on visits.
create table tomato.visits (
  day date primary key,
  browsers integer not null default 0 check (browsers between 0 and 10000),
  newcomers integer not null default 0 check (newcomers between 0 and browsers)
);
alter table tomato.visits enable row level security;
create function public.tomato_visits(action text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  d date := (now() at time zone 'UTC')::date;
  started date;
begin
  if action in ('first','returning') then
    if not (select writes from tomato.limits where id=1) or pg_database_size(current_database())>=400000000 then
      return '{"paused":true}';
    end if;
    insert into tomato.visits(day,browsers,newcomers) values(d,1,(action='first')::int)
      on conflict(day) do update set browsers=tomato.visits.browsers+1,
        newcomers=tomato.visits.newcomers+excluded.newcomers where tomato.visits.browsers<10000;
    return '{}';
  end if;
  if action <> 'report' or action is null then raise exception 'invalid action'; end if;
  select min(day) into started from tomato.visits;
  return (select jsonb_agg(jsonb_build_object(
    'day', d-i, 'visitors', case when d-i>=started then coalesce(v.browsers,0) end,
    'fresh',coalesce(v.newcomers,0),
    'registered',(select count(*) from tomato.members where (created at time zone 'UTC')::date=d-i)
  ) order by i desc) from generate_series(0,29) i left join tomato.visits v on v.day=d-i);
end $$;
revoke all on function public.tomato_visits(text) from public,anon,authenticated;
grant execute on function public.tomato_visits(text) to service_role;
