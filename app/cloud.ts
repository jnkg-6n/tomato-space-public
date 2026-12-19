import { owned, snapshot } from "./backup-format";
import { parseDay } from "./footprint-state";
import { parseProfile, profileKey } from "./profile-state";
import { restoreStudy } from "./study-state";

export const currentKey = "tomato-current";
type RecordsMap = Record<string, string>;
export type Account = { id: string; name: string; admin: boolean; version: number };
type ResponseData = Account & {
  records?: RecordsMap;
  recovery?: string;
  error?: string;
  expired?: boolean;
  conflict?: boolean;
};
export let account: Account | undefined;
export let status = "";
export let syncWarning = "";
export let conflict = false;
let timer = 0;
let pending: Promise<void> | undefined;
let dirty = new Set<string>();
let inflight = new Set<string>();
const metadata = () => scopeKey("cloud-meta");
export function scopeKey(key: string) {
  return account ? `ts:${account.id}:${key}` : key;
}
function notify(message: string, warning = false) {
  status = message;
  if (warning) syncWarning = message;
  if (message === "已同步") syncWarning = "";
  window.dispatchEvent(new Event("tomato-account"));
}
export async function api<T = ResponseData>(
  op: string,
  fields: Record<string, unknown> = {},
): Promise<T> {
  const response = await fetch("/api/account", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ op, id: account?.id, ...fields }),
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  }).catch(() => null);
  if (!response) throw Error("连接失败，请检查网络。");
  const data = await response.json().catch(() => null);
  if (!data) throw Error("此环境未连接云账号服务，仍可使用本地模式。");
  if (data.conflict) conflict = true;
  if (data.expired && account && localStorage.getItem(currentKey) === account.id) {
    localStorage.removeItem(currentKey);
    location.reload();
  }
  if (!response.ok || data.error) throw Error(data.error || "请求失败，请稍后重试。");
  return data;
}
function saveMeta() {
  localStorage.setItem(
    metadata(),
    JSON.stringify({ version: account?.version, dirty: [...new Set([...dirty, ...inflight])] }),
  );
}
function changed(key: string) {
  if (!account || !owned(key)) return;
  dirty.add(key);
  saveMeta();
  if (!conflict) {
    notify("等待同步");
    clearTimeout(timer);
    timer = window.setTimeout(() => void flush(), 3000);
  }
}
function keys() {
  const list: string[] = [];
  const prefix = scopeKey("");
  for (let i = 0; i < localStorage.length; i++) {
    const name = localStorage.key(i);
    if (name?.startsWith(prefix) && owned(name.slice(prefix.length)))
      list.push(name.slice(prefix.length));
  }
  return list;
}
export function storage(): Storage {
  if (!account) return localStorage;
  let names: string[] | undefined;
  return {
    get length() {
      names ??= keys();
      return names.length;
    },
    key: (i: number) => {
      names ??= keys();
      return names[i] ?? null;
    },
    getItem: (k: string) => localStorage.getItem(scopeKey(k)),
    setItem(k: string, v: string) {
      const raw = scopeKey(k);
      const old = localStorage.getItem(raw);
      if (old === v) return;
      localStorage.setItem(raw, v);
      if (k === snapshot && old) {
        const a = JSON.parse(old),
          b = JSON.parse(v);
        if (b.end && a.end === b.end && JSON.stringify({ ...a, left: b.left }) === v) return;
      }
      changed(k);
    },
    removeItem(k: string) {
      localStorage.removeItem(scopeKey(k));
      changed(k);
    },
    clear() {
      throw Error("请使用数据管理");
    },
  };
}
function applyCloud(data: ResponseData) {
  if (!account || data.id !== account.id || !data.records) throw Error("账号状态异常");
  const next = data.records;
  if (Object.keys(next).length) restoreStudy(next[snapshot]);
  for (const [k, v] of Object.entries(next)) {
    if (!owned(k) || typeof v !== "string") throw Error("云端记录异常");
    if (k === profileKey) parseProfile(v);
    if (k.startsWith("tomato-footprints:")) parseDay(v);
  }
  const before = Object.fromEntries(
    keys().map((k) => [k, localStorage.getItem(scopeKey(k)) ?? ""]),
  );
  function replace(values: RecordsMap) {
    for (const k of keys()) localStorage.removeItem(scopeKey(k));
    for (const [k, v] of Object.entries(values)) localStorage.setItem(scopeKey(k), v);
  }
  try {
    replace(next);
    account.version = data.version;
    dirty.clear();
    saveMeta();
  } catch (e) {
    replace(before);
    throw e;
  }
}
export async function bootstrap() {
  let id: string | null;
  try {
    id = localStorage.getItem(currentKey);
  } catch {
    return;
  }
  if (!id) return;
  const meta = JSON.parse(
    localStorage.getItem(`ts:${id}:cloud-meta`) || '{"version":-1,"dirty":[]}',
  );
  const data = await api("read", { id, version: meta.version });
  if (data.id !== id) throw Error("登录状态已改变");
  account = { id, name: data.name, admin: data.admin, version: Math.max(meta.version, 0) };
  dirty = new Set(meta.dirty);
  if (data.records && dirty.size) {
    conflict = true;
    notify("其他设备已更新，请处理同步冲突。", true);
  } else {
    if (data.records) applyCloud(data);
    if (dirty.size) timer = window.setTimeout(() => void flush(), 3000);
    notify(dirty.size ? "等待同步" : "已同步");
  }
}
export function unsaved() {
  return dirty.size > 0 || !!pending || conflict;
}
export async function flush() {
  if (pending) return pending;
  if (!account || conflict || !dirty.size) return;
  clearTimeout(timer);
  const sending = dirty;
  inflight = sending;
  dirty = new Set();
  const patch: RecordsMap = {},
    remove: string[] = [];
  for (const k of sending) {
    const value = localStorage.getItem(scopeKey(k));
    if (value === null) remove.push(k);
    else patch[k] = value;
  }
  const session = account;
  notify("同步中…");
  pending = api("write", { patch, remove, version: session.version })
    .then((data) => {
      session.version = data.version;
      inflight = new Set();
      saveMeta();
      notify(dirty.size ? "等待同步" : "已同步");
    })
    .catch((e) => {
      for (const k of sending) dirty.add(k);
      inflight = new Set();
      saveMeta();
      notify(e.message, true);
    })
    .finally(() => {
      pending = undefined;
      if (dirty.size && status === "等待同步") timer = window.setTimeout(() => void flush(), 3000);
    });
  return pending;
}
export async function resolveConflict(useCloud: boolean) {
  const latest = await api("read");
  if (useCloud) {
    applyCloud(latest);
    location.reload();
  } else if (account) {
    account.version = latest.version;
    conflict = false;
    dirty = new Set([...keys(), ...Object.keys(latest.records ?? {})]);
    saveMeta();
    await flush();
  }
}
export function exitAccount() {
  localStorage.removeItem(currentKey);
  location.reload();
}
