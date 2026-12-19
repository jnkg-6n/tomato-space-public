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
  await assert.rejects(
    db.query("insert into auth.users(id) values(gen_random_uuid())"),
    /invalid invitation/,
  );
  assert.equal((await db.query("select * from auth.users")).rows.length, 0);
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
      if (r.status === 204) return {};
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
  const visitor = client();
  assert.ok((await visitor("stats")).error);
  assert.ok((await visitor("visit", { first: "report" })).error);
  assert.equal((await admin("stats")).days.at(-1).visitors, null);
  await visitor("visit", { first: true });
  await visitor("visit", { first: false });
  const report = (await admin("stats")).days;
  assert.equal(report.length, 30);
  assert.equal(report.at(-1).visitors, 2);
  assert.equal(report.at(-1).fresh, 1);
  assert.equal(report.at(-1).registered, 2);
  assert.equal(report.at(-2).visitors, null);
  assert.ok((await member("deployments")).error);
  assert.ok((await member("invite")).error);
  assert.ok((await member("read", { id: owner.id })).error);
  assert.ok((await member("write", { version: 0, patch: { other: "x" }, remove: [] })).error);
  const patch = {
    "dengyu-season": "冬季",
    "tomato-space-v1": JSON.stringify({
      session: { taskId: "a", taskName: "复习", started: 123 },
      left: 1400,
      end: 0,
    }),
    "tomato-footprints:2026-12-17": JSON.stringify({
      entries: [
        {
          kind: "focus",
          id: "focus:123",
          at: 123,
          label: "复习",
          taskId: "a",
          seconds: 42,
          early: true,
          rounds: 0,
        },
      ],
      review: ["", "", ""],
    }),
  };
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
  await visitor("visit", { first: true });
  assert.equal((await admin("stats")).days.at(-1).visitors, 2);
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
  assert.equal(tables.rows.length, 7);
  assert.ok(tables.rows.every((table) => table.rowsecurity));
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    await assert.rejects(db.query("select public.tomato_visits('report')"), { code: "42501" });
    await assert.rejects(db.query("select public.tomato_api('stats','{}')"), { code: "42501" });
    await assert.rejects(db.query("select * from tomato.members"), { code: "42501" });
    await db.exec("reset role");
  }
});

test("浏览器按 UTC 日上报，失败可重试，隐私偏好优先且不带账号", async (t) => {
  const { countVisit } = await import("../app/visits.ts");
  const saved = new Map();
  const descriptors = new Map();
  const requests = [];
  const env = {
    document: { hidden: false },
    navigator: { doNotTrack: "1" },
    localStorage: {
      getItem: (key) => saved.get(key) ?? null,
      setItem: (key, value) => saved.set(key, value),
      removeItem: (key) => saved.delete(key),
    },
    fetch: async (_, options) => {
      requests.push(options);
      return { status: requests.length === 1 ? 503 : 204 };
    },
  };
  t.after(() => {
    for (const [name, desc] of descriptors) {
      if (desc) Object.defineProperty(globalThis, name, desc);
      else delete globalThis[name];
    }
  });
  for (const [name, value] of Object.entries(env)) {
    descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { value, configurable: true });
  }
  await countVisit();
  assert.equal(requests.length, 0);
  env.navigator.doNotTrack = "0";
  await countVisit();
  assert.equal(saved.size, 0);
  await Promise.all([countVisit(), countVisit()]);
  await countVisit();
  assert.equal(requests.length, 2);
  assert.equal(requests[1].credentials, "omit");
  assert.deepEqual(JSON.parse(requests[1].body), { op: "visit", first: true });
  saved.set("tomato-visit-day", "2020-01-01");
  await countVisit();
  assert.deepEqual(JSON.parse(requests[2].body), { op: "visit", first: false });
});

test("本机账号入口限制同源、隔离端口会话并拒绝转发其他 Cookie", async (t) => {
  const { default: local } = await import("../pages/api/account.js");
  const token = "a".repeat(64);
  const origin = "http://127.0.0.1:3130";
  const headers = { host: "127.0.0.1:3130", origin, "content-type": "application/json" };
  const req = {
    method: "POST",
    headers,
    socket: { remoteAddress: "127.0.0.1" },
    body: { op: "login" },
  };
  const result = {
    headers: {},
    setHeader(key, val) {
      this.headers[key] = val;
    },
    status(n) {
      this.code = n;
      return this;
    },
    json(v) {
      this.data = v;
    },
    end() {},
  };
  const sent = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    sent.push({ url, ...options });
    return Response.json(
      { id: "example" },
      {
        headers: {
          "Set-Cookie": `__Host-tomato=${token}; HttpOnly; Secure; Path=/; SameSite=Strict`,
        },
      },
    );
  });
  await local({ ...req, headers: { ...headers, origin: "https://example.org" } }, result);
  assert.equal(result.code, 403);
  await local({ ...req, socket: { remoteAddress: "192.168.1.2" } }, result);
  assert.equal(result.code, 403);
  await local({ ...req, body: { op: "visit" } }, result);
  assert.equal(sent.length, 0);
  await local(req, result);
  assert.equal(sent[0].url, "https://tomato-space.pages.dev/api/account");
  assert.equal(sent[0].redirect, "manual");
  assert.equal(result.code, 200);
  const cookie = result.headers["Set-Cookie"];
  assert.match(cookie, /^__Host-tomato-local-3130=.*; HttpOnly; Secure; Path=\/; SameSite=Strict$/);
  await local(
    {
      ...req,
      body: { op: "read" },
      headers: {
        ...headers,
        cookie: `other=123; __Host-tomato-local-3126=unused; ${cookie.split(";")[0]}`,
      },
    },
    result,
  );
  assert.equal(sent[1].headers.Cookie, `__Host-tomato=${token}`);
});
