import { useEffect, useState } from "react";
import {
  account,
  api,
  conflict,
  currentKey,
  exitAccount,
  flush,
  resolveConflict,
  status,
  unsaved,
} from "./cloud";
import "./accounts.css";

type Stats = {
  days?: { day: string; visitors: number | null; fresh: number; registered: number }[] | null;
  accounts: number;
  seats: number;
  week: number;
  active: number;
  database: number;
  traffic: number;
  calls: number;
  signup: boolean;
  writes: boolean;
  used: number;
  pending: { serial: number; expires: string }[];
  invite?: string;
};
const modes = { login: "登录", signup: "注册", recover: "找回密码" };
type Mode = keyof typeof modes;
function enter(id: string) {
  localStorage.setItem(currentKey, id);
  location.reload();
}

function Meter({
  label,
  value,
  max,
  unit = "",
}: {
  label: string;
  value: number;
  max: number;
  unit?: string;
}) {
  const pct = Math.ceil((value * 100) / max);
  return (
    <div className="costMeter" data-warning={pct >= 70}>
      <div>
        <span>{label}</span>
        {value.toLocaleString()} / {max.toLocaleString()} {unit}
      </div>
      <progress value={value} max={max} aria-label={label} />
      {pct >= 70 && (
        <strong>
          {pct >= 95 ? "即将达到限制" : pct >= 85 ? "建议暂停新增" : "请留意用量"} · {pct}%
        </strong>
      )}
    </div>
  );
}

export default function Accounts({
  busy,
  setBusy,
  blocked,
  manage,
}: {
  busy: boolean;
  setBusy: (v: boolean) => void;
  blocked: boolean;
  manage: () => void;
}) {
  const [mode, change] = useState<Mode>("login");
  const [issue, warn] = useState("");
  const [secret, show] = useState<{ code: string; id: string }>();
  const [stats, setStats] = useState<Stats>();
  const [section, setSection] = useState("概览");
  const [inviteSerial, setInviteSerial] = useState<number>();
  const [message, setMessage] = useState(status);
  const [invite, setInvite] = useState("");
  const [builds, setBuilds] = useState("");
  useEffect(() => {
    const sync = () => setMessage(status);
    window.addEventListener("tomato-account", sync);
    return () => window.removeEventListener("tomato-account", sync);
  }, []);
  async function run(fn: () => Promise<void>) {
    warn("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      warn(e instanceof Error ? e.message : "操作失败，请稍后再试。");
    } finally {
      setBusy(false);
    }
  }
  async function admin(op = "stats", fields = {}) {
    const info = await api<Stats>(op, fields);
    setStats((prev) => ({ ...info, days: op === "stats" ? info.days : prev?.days }));
    if (info.invite) {
      setInvite(info.invite);
      setInviteSerial(info.pending[0]?.serial);
    } else if (!info.pending.some((item) => item.serial === inviteSerial)) setInvite("");
  }
  async function auth(form: HTMLFormElement) {
    const values = Object.fromEntries(new FormData(form));
    if (mode !== "login" && values.password !== values.confirm) throw Error("两次密码不一致。");
    const result = await api(mode, { ...values, name: String(values.name).trim().toLowerCase() });
    if (result.recovery) show({ code: result.recovery, id: result.id });
    else enter(result.id);
  }
  async function logout() {
    await flush();
    if (unsaved() && !confirm("有尚未同步的记录，退出后仅保留本机缓存。仍要退出吗？")) return;
    await api("logout");
    exitAccount();
  }
  return (
    <div className="cloudPanel">
      {process.env.NEXT_PUBLIC_NEXT_LOCAL === "1" && (
        <p>本地预览连接正式站。请使用线上账号，数据同步和管理操作会影响正式站。</p>
      )}
      {secret ? (
        <>
          <strong>请保存一次性恢复码</strong>
          <p>忘记密码时需要它。仅展示这一次，使用后会换发新码，请勿与他人分享。</p>
          <code className="cloudRecovery">{secret.code}</code>
          <button
            type="button"
            className="choice"
            onClick={() =>
              run(async () => {
                await navigator.clipboard.writeText(secret.code);
                setMessage("已复制");
              })
            }
          >
            {message === "已复制" ? "已复制" : "复制恢复码"}
          </button>
          <button type="button" className="save" onClick={() => enter(secret.id)}>
            已妥善保存，进入账号
          </button>
        </>
      ) : stats ? (
        <>
          <div className="cloudActions">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setStats(undefined);
                setSection("概览");
                setInvite("");
              }}
            >
              ‹ 账号
            </button>
            <strong>站点管理</strong>
            <button type="button" disabled={busy} onClick={() => run(() => admin())}>
              刷新
            </button>
          </div>
          <div className="cloudActions adminTabs">
            {["概览", "邀请码", "用量与开关"].map((tab) => (
              <button
                key={tab}
                type="button"
                aria-pressed={section === tab}
                onClick={() => setSection(tab)}
              >
                {tab}
              </button>
            ))}
          </div>
          {section === "概览" ? (
            <Overview stats={stats} />
          ) : section === "用量与开关" ? (
            <>
              <Meter label="已注册" value={stats.accounts} max={stats.seats} unit="人" />
              <Meter
                label="数据库估算"
                value={Math.ceil(stats.database / 1e6)}
                max={400}
                unit="MB"
              />
              <Meter
                label="本月同步下载"
                value={Math.ceil(stats.traffic / 1e6)}
                max={2000}
                unit="MB"
              />
              <Meter label="今日业务请求" value={stats.calls} max={30000} />
              <button
                type="button"
                className="choice"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const result = await api<{ count: number; partial: boolean }>("deployments");
                    setBuilds(`${result.partial ? "至少 " : ""}${result.count} 次`);
                  })
                }
              >
                本月项目部署记录<span>{builds || "查询 ›"}</span>
              </button>
              <p>
                用量按 UTC 估算，部署记录含预览。以上是站内保护上限，构建额度和实际账单以平台为准。
              </p>
              <div className="cloudActions">
                <a href="https://dash.cloudflare.com/" target="_blank" rel="noreferrer">
                  部署与账单 ↗
                </a>
                <a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">
                  数据库与账单 ↗
                </a>
              </div>
              {(["signup", "writes"] as const).map((field) => (
                <button
                  type="button"
                  key={field}
                  className="choice"
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        field === "signup"
                          ? stats.signup
                            ? "暂停新账号注册？已有账号仍可登录。"
                            : "重新允许受邀用户注册？"
                          : stats.writes
                            ? "暂停全站同步写入与访客统计？用户仍可读取已同步的数据。"
                            : "恢复全站同步写入和访客统计？",
                      )
                    )
                      void run(() =>
                        admin("settings", {
                          signup: stats.signup,
                          writes: stats.writes,
                          [field]: !stats[field],
                        }),
                      );
                  }}
                >
                  {field === "signup" ? "邀请注册" : "云端写入"}
                  <span>{stats[field] ? "已开启 · 暂停" : "已暂停 · 开启"}</span>
                </button>
              ))}
            </>
          ) : (
            <>
              <p>
                已核销 {stats.used} 个 · 待使用 {stats.pending.length} 个
              </p>
              <button
                type="button"
                className="save"
                disabled={
                  busy ||
                  !stats.signup ||
                  !!invite ||
                  stats.pending.length >= stats.seats - stats.accounts ||
                  stats.database >= 400000000
                }
                onClick={() => run(() => admin("invite"))}
              >
                {!stats.signup
                  ? "邀请注册已暂停"
                  : stats.database >= 400000000
                    ? "数据库已达保护上限"
                    : stats.pending.length >= stats.seats - stats.accounts
                      ? "暂无可分配名额"
                      : "生成一次性邀请码"}
              </button>
              {invite && (
                <>
                  <p>#{inviteSerial} · 有效期 7 天，离开管理页后无法再查看，请立即复制。</p>
                  <code>{invite}</code>
                  <button
                    type="button"
                    onClick={() =>
                      run(async () => {
                        await navigator.clipboard.writeText(invite);
                        setInvite("");
                      })
                    }
                  >
                    复制并隐藏
                  </button>
                </>
              )}
              {stats.pending.map((item) => (
                <button
                  type="button"
                  key={item.serial}
                  className="choice"
                  disabled={busy}
                  onClick={() =>
                    confirm(`确认撤销 #${item.serial}？此操作无法撤回。`) &&
                    run(() => admin("revoke", { serial: item.serial }))
                  }
                >
                  #{item.serial} · {new Date(item.expires).toLocaleDateString()} 到期
                  <span>撤销</span>
                </button>
              ))}
            </>
          )}
        </>
      ) : account ? (
        <>
          <strong>@{account.name}</strong>
          <p role="status">{message}</p>
          <p>
            资料、头像、经历、计划、足迹、灯屿与偏好自动同步。书架、批注仅保存在此设备。换设备后重新打开页面获取最新记录。
          </p>
          {conflict ? (
            [true, false].map((useCloud) => (
              <button
                type="button"
                key={String(useCloud)}
                className="choice"
                disabled={busy || blocked}
                onClick={() => {
                  if (
                    confirm(
                      useCloud
                        ? "用云端记录替换本机账号记录？请先做好备份。"
                        : "用本机记录覆盖其他设备的云端修改？请先做好备份。",
                    )
                  )
                    void run(() => resolveConflict(useCloud));
                }}
              >
                {useCloud ? "使用云端版本" : "保留本机版本"} ›
              </button>
            ))
          ) : (
            <button type="button" className="choice" disabled={busy} onClick={() => run(flush)}>
              立即上传本机更改 ›
            </button>
          )}
          <button type="button" className="choice" disabled={busy} onClick={manage}>
            数据备份与恢复 ›
          </button>
          {account.admin && (
            <button
              className="choice"
              type="button"
              disabled={busy}
              onClick={() => run(() => admin())}
            >
              站点管理 <span>访客、邀请码与用量 ›</span>
            </button>
          )}
          <button
            type="button"
            className="choice"
            disabled={busy || blocked}
            onClick={() => run(logout)}
          >
            退出登录
          </button>
        </>
      ) : (
        <>
          <div className="cloudActions">
            {(Object.keys(modes) as Mode[]).map((k) => (
              <button
                type="button"
                disabled={busy}
                key={k}
                aria-pressed={mode === k}
                onClick={() => {
                  change(k);
                  warn("");
                }}
              >
                {modes[k]}
              </button>
            ))}
          </div>
          <form
            key={mode}
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              void run(() => auth(form));
            }}
          >
            <label>
              用户名
              <input
                name="name"
                required
                minLength={4}
                maxLength={24}
                pattern="[A-Za-z0-9_]{4,24}"
                placeholder="4–24 位字母、数字或下划线"
                autoComplete="username"
              />
            </label>
            {mode === "signup" && (
              <label>
                邀请码
                <input
                  name="invite"
                  required
                  autoComplete="off"
                  placeholder="管理员提供的一次性邀请码"
                />
              </label>
            )}
            {mode === "recover" && (
              <label>
                恢复码
                <input name="code" required autoComplete="off" placeholder="注册时保存的恢复码" />
              </label>
            )}
            <label>
              {mode === "recover" ? "新密码" : "密码"}
              <input
                name="password"
                required
                type="password"
                minLength={10}
                placeholder="至少 10 位"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
              />
            </label>
            {mode !== "login" && (
              <label>
                确认密码
                <input name="confirm" required type="password" autoComplete="new-password" />
              </label>
            )}
            <p>
              仅受邀账号可使用云端。登录后资料、头像、任务与学习足迹会上传，书架和批注仅保存在本机。游客记录需先导出，登录后可手动恢复。
            </p>
            <button type="submit" className="save" disabled={blocked || busy}>
              {busy ? "处理中…" : modes[mode]}
            </button>
          </form>
        </>
      )}
      {blocked && <p>切换账号前请退出编辑面板并暂停计时。</p>}
      {issue && <p role="alert">{issue}</p>}
    </div>
  );
}

function Overview({ stats }: { stats: Stats }) {
  const [period, setPeriod] = useState(7);
  const [selected, select] = useState("");
  const days = stats.days?.slice(-period) ?? [];
  const today = days.at(-1);
  const chosen = days.find((d) => d.day === selected) ?? today;
  const max = Math.max(1, ...days.map((d) => d.visitors ?? 0));
  const fmt = (day: string) => day.slice(5).replace("-", "/");
  return (
    <>
      <p>
        @{account?.name} · 管理员 · {stats.signup ? "邀请注册中" : "注册已暂停"} ·{" "}
        {stats.writes ? "可同步" : "写入已暂停"}
      </p>
      <div className="adminSummary">
        <div>
          今日访客<b>{today?.visitors ?? "—"}</b>
        </div>
        <div>
          今日新增账号<b>{today?.registered ?? "—"}</b>
        </div>
        <div>
          累计注册<b>{stats.accounts}</b>
        </div>
      </div>
      <p>
        近 7 天活跃 {stats.week} 个账号 · 近 30 天活跃 {stats.active} 个账号
      </p>
      <div className="cloudActions">
        <strong>每日访客</strong>
        {[7, 30].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={period === n}
            onClick={() => {
              setPeriod(n);
              select("");
            }}
          >
            {n} 天
          </button>
        ))}
      </div>
      {!chosen || !today ? (
        <p>暂时无法读取访客报表，账号统计仍可用。</p>
      ) : (
        <>
          <div className="visitBars">
            {days.map((d) => (
              <button
                type="button"
                key={d.day}
                aria-pressed={chosen.day === d.day}
                aria-label={`${d.day} · ${d.visitors === null ? "未统计" : `${d.visitors} 位访客`}`}
                onClick={() => select(d.day)}
              >
                <span
                  style={{
                    height: d.visitors ? `${Math.max(6, (d.visitors / max) * 100)}%` : "3px",
                    opacity: d.visitors === null ? 0.2 : 1,
                  }}
                />
              </button>
            ))}
          </div>
          <div className="cloudActions visitAxis">
            <span>{fmt(days[0].day)}</span>
            <span>今天 · UTC</span>
          </div>
          <div className="visitDetail" aria-live="polite">
            {fmt(chosen.day)} ·{" "}
            {chosen.visitors === null ? (
              "访客未统计"
            ) : (
              <>
                访客 {chosen.visitors}
                {chosen.visitors === 10000 ? "+" : ""} · 首访 {chosen.fresh}
              </>
            )}{" "}
            · 新注册 {chosen.registered}
          </div>
          <details>
            <summary>统计口径与隐私</summary>
            <p>
              按 UTC
              日统计，点柱形查看当天。每个浏览器每天估算一次，含登录和游客。首次记录算首访，换设备或清理缓存可能重复。启用前显示“未统计”，暂停或网络异常期间可能少计。每日最多计
              1 万次。
            </p>
            <p>仅保存每日汇总。活跃指近期使用云端账号服务，包含管理员。</p>
          </details>
        </>
      )}
      <p>
        还有 {Math.max(0, stats.seats - stats.accounts - stats.pending.length)} 个可分配名额 ·
        待使用邀请码 {stats.pending.length} 个
      </p>
      {Math.max(
        stats.database / 400000000,
        stats.traffic / 2000000000,
        stats.calls / 30000,
        stats.accounts / stats.seats,
      ) >= 0.7 && <p role="alert">用量已达到保护上限的 70% 或以上，请查看「用量与开关」。</p>}
    </>
  );
}
