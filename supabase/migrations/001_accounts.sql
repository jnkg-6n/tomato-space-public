-- Dedicated project only. Browser roles never access private tables or this RPC.
create schema if not exists tomato;
revoke all on schema tomato from public, anon, authenticated;
create table tomato.limits (
  id int primary key check (id=1), seats int not null check(seats between 1 and 300),
  signup boolean not null default true, writes boolean not null default true
);
insert into tomato.limits(id,seats) values(1,300);
create table tomato.invites(
  digest text primary key, serial bigint generated always as identity unique,
  owner boolean not null default false, expires timestamptz not null default now()+interval '7 days',
  used timestamptz, revoked boolean not null default false
);
create table tomato.members(
  id uuid primary key references auth.users(id) on delete cascade, handle text not null unique,
  email text not null unique, owner boolean not null, recovery text not null, epoch int not null default 1,
  created timestamptz not null default now(), seen timestamptz not null default now(),
  version int not null default 0, payload jsonb not null default '{}', bytes int not null default 0
);
create table tomato.sessions(
  token text primary key, member uuid references tomato.members on delete cascade not null,
  expires timestamptz not null default now()+interval '14 days'
);
create index on tomato.sessions(member);
create table tomato.buckets(k text primary key, hits int not null, until_at timestamptz not null);
create table tomato.usage(day date primary key, calls int not null default 0, outbound bigint not null default 0);

alter table tomato.limits enable row level security;
alter table tomato.invites enable row level security;
alter table tomato.members enable row level security;
alter table tomato.sessions enable row level security;
alter table tomato.buckets enable row level security;
alter table tomato.usage enable row level security;

-- Runs in Auth's transaction, including concurrent signups and failed user inserts.
create function tomato.auth_change() returns trigger language plpgsql security definer set search_path='' as $$
declare meta jsonb:=new.raw_app_meta_data; admin_user boolean; cfg tomato.limits;
begin
  if tg_op='INSERT' then
    select * into cfg from tomato.limits where id=1 for update;
    if not cfg.signup or (select count(*) from tomato.members)>=cfg.seats or
       pg_database_size(current_database())>=400000000 then raise exception 'closed'; end if;
    update tomato.invites set used=now() where digest=meta->>'ticket'
      and not revoked and used is null and expires>now() returning owner into admin_user;
    if not found or (meta->>'handle') !~ '^[a-z0-9_]{4,24}$' then raise exception 'invalid invitation'; end if;
    insert into tomato.members(id,handle,email,owner,recovery)
      values(new.id,meta->>'handle',new.email,admin_user,meta->>'recovery');
  elsif meta->>'recovery' is distinct from old.raw_app_meta_data->>'recovery' then
    update tomato.members set recovery=meta->>'recovery',epoch=epoch+1
      where id=new.id and recovery=meta->>'previous';
    if not found then raise exception 'expired recovery'; end if;
    delete from tomato.sessions where member=new.id;
  end if;
  return new;
end $$;
create trigger tomato_auth after insert or update of raw_app_meta_data on auth.users
  for each row execute function tomato.auth_change();

create function public.tomato_api(op text, args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  m tomato.members; cfg tomato.limits; n int; size_now bigint;
  result jsonb; bucket text; next_data jsonb; traffic bigint;
  today date:=(now() at time zone 'UTC')::date;
begin
  select * into cfg from tomato.limits where id=1;
  if op in ('signup','login','recover') then
    insert into tomato.usage(day,calls) values(today,1) on conflict(day) do update set calls=tomato.usage.calls+1 returning calls into n;
    if n>30000 then return '{"error":"今日服务额度已用完。"}'; end if;
    delete from tomato.buckets where until_at<now();
    foreach bucket in array array['ip:'||(args->>'ip'),'name:'||(args->>'name')] loop
      insert into tomato.buckets values(bucket,1,now()+interval '10 minutes')
        on conflict(k) do update set hits=tomato.buckets.hits+1 returning hits into n;
      if n>12 then return '{"error":"操作过于频繁，请稍后再试。"}'; end if;
    end loop;
    select * into m from tomato.members where handle=args->>'name';
    if op='signup' then
      if not cfg.signup or m.id is not null or (select count(*) from tomato.members)>=cfg.seats or not exists(
        select 1 from tomato.invites where digest=args->>'ticket' and used is null and not revoked and expires>now()
      ) then return '{"error":"邀请码不可用、账号已存在或注册已关闭。"}'; end if;
      return '{}';
    end if;
    if m.id is null or (op='recover' and m.recovery is distinct from args->>'previous') then
      return '{"error":"账号或凭据不正确。"}';
    end if;
    return jsonb_build_object('email',m.email,'uid',m.id,'epoch',m.epoch);
  end if;
  if op='issue' then
    select * into m from tomato.members where id=(args->>'uid')::uuid and epoch=(args->>'epoch')::int for update;
    if not found then return '{"error":"请重新登录。"}'; end if;
    delete from tomato.sessions where expires<=now();
    insert into tomato.sessions(token,member) values(args->>'token',m.id);
    update tomato.members set seen=now() where id=m.id;
    return jsonb_build_object('id',m.id);
  end if;
  select a.* into m from tomato.members a join tomato.sessions s on s.member=a.id
    where s.token=args->>'token' and s.expires>now() and a.id::text=args->>'id' for update of a;
  if not found then return '{"error":"登录已过期，请重新登录。","expired":true}'; end if;
  if op='logout' then
    delete from tomato.sessions where token=args->>'token';
    return '{}';
  end if;
  insert into tomato.usage(day,calls) values(today,1) on conflict(day) do update set calls=tomato.usage.calls+1 returning calls into n;
  if n>30000 and not m.owner then return '{"error":"今日服务额度已用完。"}'; end if;
  if m.seen < now()-interval '1 hour' then update tomato.members set seen=now() where id=m.id; end if;
  if op='read' then
    result:=jsonb_build_object('id',m.id,'name',m.handle,'admin',m.owner,'version',m.version);
    if m.version=(args->>'version')::int then return result; end if;
    select coalesce(sum(outbound),0) into traffic from tomato.usage where day>=date_trunc('month',today)::date;
    if traffic+m.bytes>2000000000 then return '{"error":"本月同步下载额度已用完。"}'; end if;
    update tomato.usage set outbound=outbound+m.bytes where day=today;
    return result||jsonb_build_object('records',m.payload);
  end if;
  if op='write' then
    if not cfg.writes or pg_database_size(current_database())>=400000000 then
      return '{"error":"云端写入已暂停，请保留本地备份。"}'; end if;
    if m.version is distinct from (args->>'version')::int then
      return '{"error":"其他设备已更新，请先备份，再选择保留的版本。","conflict":true}';end if;
    next_data:=(m.payload - array(select jsonb_array_elements_text(args->'remove'))) || (args->'patch');
    n:=octet_length(next_data::text);
    if n>800000 then return '{"error":"个人云空间已达 800 KB，请先导出本地备份。"}'; end if;
    update tomato.members set payload=next_data,version=version+1,bytes=n where id=m.id;
    return jsonb_build_object('version',m.version+1,'bytes',n);
  end if;
  if not m.owner then return '{"error":"需要管理员权限。"}';end if;
  if op='invite' then
    if not cfg.signup or (select count(*) from tomato.invites where used is null and not revoked and expires>now())>=300 then
      return '{"error":"注册已关闭或待用邀请码过多。"}'; end if;
    insert into tomato.invites(digest) values(args->>'ticket');
  elsif op='revoke' then
    update tomato.invites set revoked=true where serial=(args->>'serial')::bigint and used is null;
  elsif op='settings' then
    update tomato.limits set signup=(args->>'signup')::boolean,writes=(args->>'writes')::boolean where id=1 returning * into cfg;
  elsif op<>'stats' then return '{"error":"无效操作。"}'; end if;
  size_now:=pg_database_size(current_database());
  return jsonb_build_object('seats',cfg.seats,'signup',cfg.signup,'writes',cfg.writes,
    'accounts',(select count(*) from tomato.members),
    'active',(select count(*) from tomato.members where seen>now()-interval '30 days'),
    'week',(select count(*) from tomato.members where seen>now()-interval '7 days'),
    'database',size_now,'calls',(select calls from tomato.usage where day=today),
    'traffic',(select sum(outbound) from tomato.usage where day>=date_trunc('month',today)::date),
    'used',(select count(*) from tomato.invites where used is not null),
    'pending',(select coalesce(jsonb_agg(jsonb_build_object('serial',serial,'expires',expires) order by serial desc),'[]')
      from tomato.invites where not revoked and used is null and expires>now()));
end $$;
revoke all on function public.tomato_api(text,jsonb) from public,anon,authenticated;
grant execute on function public.tomato_api(text,jsonb) to service_role;
