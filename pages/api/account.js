// Only served by Next on loopback. The static Pages export uses functions/api/account.js.
const site = "https://tomato-space.pages.dev";
export const config = { api: { bodyParser: { sizeLimit: 1000000 } } };

export default async function localAccount(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  const { host, origin, cookie = "" } = req.headers;
  if (
    !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress) ||
    !/^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/.test(host) ||
    origin !== `http://${host}` ||
    req.method !== "POST" ||
    req.headers["content-type"] !== "application/json"
  ) {
    return res.status(403).json({ error: "仅允许本机同源请求。" });
  }
  if (req.body?.op === "visit") return res.status(204).end();
  const name = `__Host-tomato-local-${new URL(origin).port || "80"}`;
  const session = cookie
    .split(/;\s*/)
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1);
  const headers = { "Content-Type": "application/json", Origin: site };
  if (/^[a-f0-9]{64}$/.test(session)) headers.Cookie = `__Host-tomato=${session}`;
  try {
    // A timeout can happen after a write committed. Never replay signup, recovery or writes.
    const retryable = ["login", "read", "stats", "deployments"].includes(req.body?.op);
    const send = (timeout) =>
      fetch(`${site}/api/account`, {
        method: "POST",
        headers,
        body: JSON.stringify(req.body),
        redirect: "manual",
        signal: AbortSignal.timeout(timeout),
      });
    const response = retryable ? await send(8000).catch(() => send(9500)) : await send(16000);
    if (response.status >= 300 && response.status < 400) throw Error();
    const data = await response.json();
    const setCookie = response.headers.get("set-cookie");
    if (setCookie?.startsWith("__Host-tomato=")) {
      res.setHeader("Set-Cookie", setCookie.replace("__Host-tomato=", `${name}=`));
    }
    return res.status(response.status).json(data);
  } catch {
    return res.status(502).json({ error: "本地服务无法连接番茄空间正式站，请检查网络后重试。" });
  }
}
