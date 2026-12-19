-- Auth can populate app metadata after the initial insert in the same transaction.
create or replace function tomato.auth_change() returns trigger language plpgsql security definer set search_path='' as $$
declare meta jsonb:=new.raw_app_meta_data; admin_user boolean; cfg tomato.limits;
begin
  if tg_op='INSERT' then
    select raw_app_meta_data into meta from auth.users where id=new.id;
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
create or replace trigger tomato_auth after update of raw_app_meta_data on auth.users
  for each row when (old.raw_app_meta_data->>'recovery' is not null) execute function tomato.auth_change();
create constraint trigger tomato_signup after insert on auth.users deferrable initially deferred
  for each row execute function tomato.auth_change();
