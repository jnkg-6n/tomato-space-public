// Cloudflare Pages Function. Never import this module into the Next.js bundle.
const token = () => crypto.randomUUID().replaceAll("-", "");
export async function digest(value) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}
const key =
  /^(tomato-space-v1|tomato-profile-v1|dengyu-season|(?:tomato-footprints|dengyu|dengyu-visit):\d{4}-\d\d-\d\d)$/;
const allowed = ["read", "write", "logout", "invite", "revoke", "stats", "settings"];
function reply(data, status = 200, cookie) {
  const headers = {
    "Cache-Control": "private, no-store",
    "Content-Type": "application/json",
    "X-Content-Type-Options": "nosniff",
  };
  if (cookie !== undefined)
    headers["Set-Cookie"] =
      `__Host-tomato=${cookie}; HttpOnly; Secure; Path=/; SameSite=Strict; Max-Age=${cookie ? 1209600 : 0}`;
  return new Response(JSON.stringify(data), { status, headers });
}
export function backend(env) {
  return async (path, body, method = "POST") => {
    const url = env.SUPABASE_URL.trim().replace(/\/+$/, "");
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)) throw Error("SETUP-001");
    const response = await fetch(url + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "TomatoSpaceServer/1.0",
        apikey: env.SUPABASE_SECRET_KEY.trim(),
      },
      body: JSON.stringify(body),
      redirect: "manual",
    }).catch(() => {
      throw Error("FETCH-001");
    });
    if (!response.ok) {
      if (path.startsWith("/rest/")) {
        const failure = await response.json().catch(() => null);
        const code = /^(PGRST\d{3}|[0-9A-Z]{5})$/.test(failure?.code) ? failure.code : "RPC";
        throw new Error(`${code}-${response.status}`);
      }
      throw Error("backend");
    }
    return response.json().catch(() => {
      throw Error("PARSE-001");
    });
  };
}
// Count this project's deployment records, not the account's billable builds.
export async function deployments(env, get = fetch) {
  if (!env.PAGES_READ_TOKEN || !env.PAGES_ACCOUNT_ID || !env.PAGES_PROJECT)
    return { error: "尚未配置 Pages 只读查询，请到 Cloudflare 查看本月构建用量。" };
  const root = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.PAGES_ACCOUNT_ID)}/pages/projects/${encodeURIComponent(env.PAGES_PROJECT)}/deployments`;
  const month = new Date().toISOString().slice(0, 7);
  const ids = new Set();
  for (let page = 1; page <= 10; page++) {
    const response = await get(`${root}?page=${page}&per_page=50`, {
      headers: { Authorization: `Bearer ${env.PAGES_READ_TOKEN}` },
      redirect: "manual",
    });
    if (!response.ok) throw Error("Pages");
    const { result, result_info: info } = await response.json();
    for (const item of result) if (item.created_on.startsWith(month)) ids.add(item.id);
    if (
      !result.length ||
      page >= info?.total_pages ||
      result.length < (info?.per_page ?? 50) ||
      result.every((item) => item.created_on.slice(0, 7) < month)
    )
      return { count: ids.size, partial: false };
  }
  return { count: ids.size, partial: true };
}
export async function handle(request, call, usage) {
  const origin = new URL(request.url).origin;
  if (
    request.method !== "POST" ||
    request.headers.get("origin") !== origin ||
    request.headers.get("content-type") !== "application/json"
  )
    return reply({ error: "请求来源无效。" }, 403);
  const length = Number(request.headers.get("content-length"));
  if (!length || length > 1000000) return reply({ error: "同步数据过大或为空。" }, 413);
  const data = await request.json().catch(() => null);
  if (!data || typeof data !== "object") return reply({ error: "请求格式不正确。" }, 400);
  const { op, name, password } = data;
  const rpc = (op, args) => call("/rest/v1/rpc/tomato_api", { op, args });
  try {
    if (op === "visit") {
      if (typeof data.first !== "boolean" || length > 80)
        return reply({ error: "无效统计请求。" }, 400);
      await call("/rest/v1/rpc/tomato_visits", { action: data.first ? "first" : "returning" });
      return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    }
    if (["signup", "login", "recover"].includes(op)) {
      if (
        typeof name !== "string" ||
        !/^[a-z0-9_]{4,24}$/.test(name) ||
        typeof password !== "string" ||
        password.length < 10 ||
        new TextEncoder().encode(password).length > 72 ||
        password.includes("\0")
      )
        return reply(
          { error: "账号需 4–24 位小写字母、数字或下划线，密码至少 10 位，最多 72 字节。" },
          400,
        );
      const ip = await digest(request.headers.get("cf-connecting-ip") || "local");
      const ticket = await digest(String(data.invite || "").trim());
      const previous = await digest(String(data.code || "").trim());
      const info = await rpc(op, { ip, name, ticket, previous });
      if (info.error) return reply(info, 400);
      let uid = info.uid;
      let recovery;
      if (op === "login") {
        const auth = await call("/auth/v1/token?grant_type=password", {
          email: info.email,
          password,
        });
        if (auth.user?.id !== uid) throw Error("login");
      } else {
        recovery = token();
        const meta = { recovery: await digest(recovery) };
        if (op === "signup") {
          const auth = await call("/auth/v1/admin/users", {
            email: `${token()}@example.com`,
            password,
            email_confirm: true,
            app_metadata: { ...meta, handle: name, ticket },
          });
          uid = auth.id;
        } else {
          await call(
            `/auth/v1/admin/users/${uid}`,
            { password, app_metadata: { ...meta, previous } },
            "PUT",
          );
        }
      }
      const cookie = token() + token();
      const issued = await rpc("issue", {
        uid,
        epoch: op === "signup" ? 1 : info.epoch + Number(op === "recover"),
        token: await digest(cookie),
      });
      if (issued.error) return reply(issued, 403);
      return reply({ ...issued, recovery }, 200, cookie);
    }
    const cookie = request.headers
      .get("cookie")
      ?.match(/(?:^|;\s*)__Host-tomato=([a-f0-9]{64})(?:;|$)/)?.[1];
    if (!cookie || (!allowed.includes(op) && op !== "deployments"))
      return reply({ error: "请先登录。", expired: true }, 401);
    const args = { id: data.id, token: await digest(cookie) };
    if (op === "deployments") {
      const stats = await rpc("stats", args);
      if (stats.error) return reply(stats, 403);
      return reply(await usage());
    }
    let invite;
    if (op === "write") {
      if (
        !Number.isSafeInteger(data.version) ||
        !data.patch ||
        typeof data.patch !== "object" ||
        Array.isArray(data.patch) ||
        !Array.isArray(data.remove) ||
        !data.remove.every((k) => typeof k === "string" && key.test(k)) ||
        !Object.entries(data.patch).every(([k, v]) => key.test(k) && typeof v === "string")
      )
        return reply({ error: "同步记录格式错误。" }, 400);
      Object.assign(args, { patch: data.patch, remove: data.remove, version: data.version });
    } else if (op === "read") args.version = Number.isSafeInteger(data.version) ? data.version : -1;
    else if (op === "invite") {
      invite = token();
      args.ticket = await digest(invite);
    } else if (op === "revoke") args.serial = Number(data.serial);
    else if (op === "settings") {
      if (typeof data.signup !== "boolean" || typeof data.writes !== "boolean")
        return reply({ error: "无效设置。" }, 400);
      Object.assign(args, { signup: data.signup, writes: data.writes });
    }
    const result = await rpc(op, args);
    if (result.error) return reply(result, result.conflict ? 409 : 403);
    if (op === "stats") {
      result.days = await call("/rest/v1/rpc/tomato_visits", { action: "report" }).catch(
        () => null,
      );
    }
    return reply({ ...result, invite }, 200, op === "logout" ? "" : undefined);
  } catch (error) {
    const reference = /^(RPC|PGRST\d{3}|[0-9A-Z]{5})-\d{3}$/.test(error?.message)
      ? error.message
      : "LOCAL-001";
    return reply(
      {
        reference,
        error:
          op === "login"
            ? "登录失败，请检查账号和密码，或稍后重试。"
            : "服务暂时不可用，请检查配置或稍后再试。",
      },
      503,
    );
  }
}
export function onRequest({ request, env }) {
  if (
    !env.SUPABASE_SECRET_KEY ||
    !env.SUPABASE_URL ||
    env.CLOUD_ENABLED !== "true" ||
    new URL(request.url).origin !== env.SITE_ORIGIN
  )
    return reply({ error: "本站尚未启用云账号，仍可使用本地模式。" }, 503);
  return handle(request, backend(env), () => deployments(env));
}
