-- Only daily counters, never prompts or replies. Same allowance for every role.
create table tomato.ai_usage (
  day date not null, subject text not null, used int not null,
  primary key(day, subject)
);
alter table tomato.ai_usage enable row level security;

create function public.tomato_ai_reserve(session_digest text, guest_digest text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  d date := (now() at time zone 'UTC')::date;
  who text;
  total int;
  personal int;
begin
  if session_digest is not null then
    select 'user:' || member::text into who from tomato.sessions
      where token=session_digest and expires>now();
    if who is null then return '{"error":"session"}'; end if;
  elsif guest_digest ~ '^[0-9a-f]{64}$' then
    who := 'guest:' || guest_digest;
  else
    return '{"error":"session"}';
  end if;
  -- Serialize both checks against the same daily row before charging either.
  insert into tomato.ai_usage values(d,'site',0) on conflict do nothing;
  select used into total from tomato.ai_usage where day=d and subject='site' for update;
  -- 56 estimated Neurons per bounded GLM request, including chat framing.
  if total + 56 > 8000 then return '{"error":"site"}'; end if;
  insert into tomato.ai_usage values(d,who,1)
    on conflict(day,subject) do update set used=tomato.ai_usage.used+1
    where tomato.ai_usage.used<10 returning used into personal;
  if personal is null then return '{"error":"personal"}'; end if;
  update tomato.ai_usage set used=total+56 where day=d and subject='site';
  if total=0 then delete from tomato.ai_usage where day<d; end if;
  return jsonb_build_object('remaining',10-personal);
end $$;
revoke all on function public.tomato_ai_reserve(text,text) from public,anon,authenticated;
grant execute on function public.tomato_ai_reserve(text,text) to service_role;
