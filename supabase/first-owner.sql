-- Run once in the private SQL editor. Save the returned invitation immediately.
-- Re-running before registration invalidates the previous unused owner code.
begin;
lock table tomato.invites in share row exclusive mode;
update tomato.invites set revoked=true where owner and used is null;
with secret as materialized (select replace(gen_random_uuid()::text,'-','') as code),
created as (
  insert into tomato.invites(digest,owner)
    select encode(sha256(convert_to(code,'UTF8')),'hex'),true from secret
    where not exists(select 1 from tomato.members where owner) returning expires
)
select code,expires from secret cross join created;
commit;
