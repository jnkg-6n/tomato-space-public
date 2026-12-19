import assert from "node:assert/strict";
import test from "node:test";
import { deployments, onRequest } from "../functions/api/account.js";
import { fixture } from "./cloud-fixture.mjs";

test("未配置云账号时默认关闭", async () => {
  const r = await onRequest({ request: new Request("https://example.org/api/account"), env: {} });
  assert.equal(r.status, 503);
});
test("部署记录只统计本月，排除跨页重复记录，不把只读令牌返回前端", async () => {
  const now = new Date().toISOString();
  const result = await deployments(
    { PAGES_READ_TOKEN: "test", PAGES_ACCOUNT_ID: "test", PAGES_PROJECT: "test" },
    async (url, options) => {
      assert.equal(options.redirect, "manual");
      const page = new URL(url).searchParams.get("page");
      return Response.json({
        result_info: { total_pages: 2, per_page: 2 },
        result: [
          { id: "one", created_on: now },
          { id: "two", created_on: page === "1" ? now : "2020-01-01" },
        ],
      });
    },
  );
  assert.deepEqual(result, { count: 2, partial: false });
});
test("邀请码并发核销、权限、同步冲突、恢复码轮换和费用限制", async (t) => {
  const { db, adminCode, run } = await fixture();
  t.after(() => db.close());
  const password = "test-password1";
  function client() {
    let cookie = "",
      id;
    return async (op, fields = {}, origin = "https://example.org") => {
      const body = JSON.stringify({ op, id, ...fields });
      const r = await run(
        new Request("https://example.org/api/account", {
          method: "POST",
          headers: {
            origin,
            cookie,
            "content-type": "application/json",
            "content-length": String(Buffer.byteLength(body)),
          },
          body,
        }),
      );
      if (r.headers.has("set-cookie")) cookie = r.headers.get("set-cookie").split(";")[0];
      const result = await r.json();
      if (result.id) id = result.id;
      return result;
    };
  }
  const admin = client(),
    a = client(),
    b = client();
  assert.ok((await a("signup", { name: "user", password })).error);
  assert.ok(
    (await a("signup", { name: "user", password, invite: adminCode }, "https://other.org")).error,
  );
  const owner = await admin("signup", { name: "owner", password, invite: adminCode });
  assert.ok(owner.id, JSON.stringify(owner));
  const invitation = await admin("invite");
  assert.ok(invitation.invite, JSON.stringify(invitation));
  const results = await Promise.all([
    a("signup", { name: "alice", password, invite: invitation.invite }),
    b("signup", { name: "bob1", password, invite: invitation.invite }),
  ]);
  assert.equal(results.filter((r) => r.id).length, 1);
  const winner = results[0].id ? 0 : 1,
    member = [a, b][winner],
    name = ["alice", "bob1"][winner];
  assert.ok((await member("stats")).error);
  assert.ok((await member("deployments")).error);
  assert.ok((await member("invite")).error);
  assert.ok((await member("read", { id: owner.id })).error);
  assert.ok((await member("write", { version: 0, patch: { other: "x" }, remove: [] })).error);
  const patch = { "dengyu-season": "冬季" };
  assert.equal((await member("write", { version: 0, patch, remove: [] })).version, 1);
  assert.ok((await member("write", { version: 0, patch, remove: [] })).conflict);
  assert.deepEqual((await member("read")).records, patch);
  assert.deepEqual((await admin("read")).records, {});
  assert.ok(
    (
      await member("write", {
        version: 1,
        patch: { "tomato-profile-v1": "a".repeat(800001) },
        remove: [],
      })
    ).error,
  );
  const other = client(),
    code = results[winner].recovery;
  const reset = await other("recover", { name, code, password: "new-password1" });
  assert.ok(reset.recovery && reset.recovery !== code, JSON.stringify(reset));
  assert.ok((await member("read")).expired);
  assert.ok((await member("recover", { name, code, password })).error);
  assert.ok((await member("login", { name, password })).error);
  assert.ok((await member("login", { name, password: "new-password1" })).id);
  const invite = await admin("invite");
  await admin("revoke", { serial: invite.pending[0].serial });
  assert.ok((await a("signup", { name: "guest", password, invite: invite.invite })).error);
  const stats = await admin("settings", { signup: false, writes: false });
  assert.equal(stats.accounts, 2);
  assert.equal(stats.used, 2);
  assert.ok(stats.database > 0);
  assert.ok((await admin("invite")).error);
  assert.ok((await member("write", { version: 1, patch, remove: [] })).error);
  assert.deepEqual((await member("read")).records, patch);
  await db.exec("update tomato.usage set outbound=2000000000");
  assert.match((await member("read")).error, /下载额度/);
  assert.equal((await member("read", { version: 1 })).version, 1);
  await db.exec("update tomato.usage set calls=30000");
  assert.match((await member("read")).error, /今日服务额度/);
  assert.equal((await admin("stats")).accounts, 2);
  await member("logout");
  assert.ok((await member("read")).error);
  const tables = await db.query("select rowsecurity from pg_tables where schemaname='tomato'");
  assert.equal(tables.rows.length, 6);
  assert.ok(tables.rows.every((table) => table.rowsecurity));
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    await assert.rejects(db.query("select public.tomato_api('stats','{}')"), { code: "42501" });
    await assert.rejects(db.query("select * from tomato.members"), { code: "42501" });
    await db.exec("reset role");
  }
});
