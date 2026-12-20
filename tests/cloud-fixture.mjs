import { randomUUID, scryptSync } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { handle } from "../functions/api/account.js";

// Isolated test fixture only. PostgreSQL runs the actual migration. Auth HTTP is simulated.
export async function fixture() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
 create schema auth; create table auth.users(id uuid primary key,email text unique,raw_app_meta_data jsonb,secret text);`);
  await db.exec(
    await readFile(new URL("../supabase/migrations/001_accounts.sql", import.meta.url), "utf8"),
  );
  await db.exec(
    await readFile(new URL("../supabase/migrations/002_auth_order.sql", import.meta.url), "utf8"),
  );
  await db.exec(
    await readFile(new URL("../supabase/migrations/003_visits.sql", import.meta.url), "utf8"),
  );
  await db.exec(
    await readFile(new URL("../supabase/migrations/004_ai.sql", import.meta.url), "utf8"),
  );
  const owner = await db.exec(
    await readFile(new URL("../supabase/first-owner.sql", import.meta.url), "utf8"),
  );
  const adminCode = owner.flatMap((result) => result.rows)[0].code;
  const secret = (pw, id) => scryptSync(pw, id, 32).toString("hex");
  const one = async (sql, params) => (await db.query(sql, params)).rows[0];
  const call = async (path, data) => {
    if (path === "/rest/v1/rpc/tomato_visits")
      return (await one("select public.tomato_visits($1) as result", [data.action])).result;
    if (path.startsWith("/rest"))
      return (
        await one("select public.tomato_api($1,$2::jsonb) as result", [
          data.op,
          JSON.stringify(data.args),
        ])
      ).result;
    if (path === "/auth/v1/admin/users") {
      const id = randomUUID();
      await db.transaction(async (tx) => {
        await tx.query("insert into auth.users values ($1,$2,'{}',$3)", [
          id,
          data.email,
          secret(data.password, id),
        ]);
        await tx.query("update auth.users set raw_app_meta_data=$2::jsonb where id=$1", [
          id,
          JSON.stringify(data.app_metadata),
        ]);
      });
      return { id };
    }
    if (path.startsWith("/auth/v1/token")) {
      const row = await one("select * from auth.users where email=$1", [data.email]);
      if (!row || row.secret !== secret(data.password, row.id)) throw Error("invalid");
      return { user: { id: row.id } };
    }
    const id = path.split("/").pop();
    await db.query(
      "update auth.users set secret=$1,raw_app_meta_data=raw_app_meta_data||$2::jsonb where id=$3",
      [secret(data.password, id), JSON.stringify(data.app_metadata), id],
    );
    return { id };
  };
  return { db, adminCode, run: (req) => handle(req, call) };
}
