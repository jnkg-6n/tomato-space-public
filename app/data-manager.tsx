import { Download, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { currentCounts, exportBackup, previewBackup, restoreBackup } from "./backup";
import { account, storage } from "./cloud";
import { profileKey } from "./profile-state";
import { useStudy } from "./study";
import "./data-manager.css";

const labels = [
  "学习计划",
  "今日任务",
  "足迹天数",
  "点灯天数",
  "来访天数",
  "书籍",
  "批注与书签",
  "个人经历",
];
const lastKey = "tomato-last-export";
const date = (time: number) => new Date(time).toLocaleString("zh-CN", { hour12: false });
function size(bytes: number) {
  return bytes < 1048576 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`;
}

export default function DataManager({
  panel,
  busy,
  setBusy,
}: {
  panel: boolean;
  busy: boolean;
  setBusy: (v: boolean) => void;
}) {
  const { s } = useStudy();
  const file = useRef<HTMLInputElement>(null);
  const [last, setLast] = useState(0);
  const [usage, setUsage] = useState("");
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof previewBackup>>>();
  const [local, setLocal] = useState<number[]>();
  const [message, report] = useState("");
  const [error, warn] = useState("");
  const blocked = panel
    ? "请保存编辑内容并退出学习面板后再恢复。"
    : s.end
      ? "请先暂停计时再恢复。"
      : "";

  useEffect(() => {
    try {
      setLast(Number(storage().getItem(lastKey)) || 0);
    } catch {}
    navigator.storage
      ?.estimate?.()
      .then(({ usage }) => {
        if (usage) setUsage(size(usage));
      })
      .catch(() => {});
  }, []);
  async function run(task: () => Promise<void>) {
    setBusy(true);
    report("");
    warn("");
    try {
      await task();
    } catch (e) {
      warn(e instanceof Error ? e.message : "操作未完成，请重试。");
    } finally {
      setBusy(false);
    }
  }
  async function download() {
    report("正在整理学习记录和书籍…");
    try {
      const { blob, created } = await exportBackup();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.download = `番茄空间-${new Date(created).toISOString().replace(/[:.]/g, "-")}.tomato`;
      link.href = url;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      setLast(created);
      try {
        storage().setItem(lastKey, String(created));
      } catch {}
      report(`已生成 ${size(blob.size)} 的备份，请确认文件已下载。`);
    } catch {
      throw Error("备份未生成，请检查本地记录、书架和浏览器存储权限。");
    }
  }
  async function inspect(input: File) {
    setPreview(undefined);
    report("正在校验文件，请稍候…");
    try {
      const next = await previewBackup(input);
      setLocal(await currentCounts().catch(() => undefined));
      setPreview(next);
      report("");
    } catch {
      throw Error("无法读取该备份。文件可能损坏或版本不兼容，本机数据未改动。");
    }
  }
  async function restore() {
    if (
      !preview ||
      blocked ||
      !window.confirm(
        "将覆盖本机全部学习记录、灯屿和书架。备份中没有的内容也会被删除，确定恢复吗？",
      )
    )
      return;
    report("正在恢复，请勿关闭或刷新页面…");
    const preventExit = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", preventExit);
    try {
      await restoreBackup(preview.data);
    } finally {
      window.removeEventListener("beforeunload", preventExit);
    }
    try {
      sessionStorage.setItem("tomato-restored", "1");
    } catch {}
    location.reload();
  }
  return (
    <div className="dataManager">
      {!preview ? (
        <>
          <p>
            备份包含个人资料、头像、经历、计划、任务、计时、足迹、灯屿、偏好，以及书架原文、进度和批注。
          </p>
          <div className="backupInfo">
            <div>
              上次生成<span>{last ? date(last) : "暂无记录"}</span>
            </div>
            {usage && (
              <div>
                站点占用（估算）<span>{usage}</span>
              </div>
            )}
            {last > 0 && Date.now() - last > 7 * 86400000 && (
              <p>上次备份已超过一周，建议再备份一次。</p>
            )}
          </div>
          <button
            type="button"
            disabled={busy}
            className="backupPrimary"
            onClick={() => run(download)}
          >
            <Download />
            导出完整备份
          </button>
          <button type="button" disabled={busy || !!blocked} onClick={() => file.current?.click()}>
            <Upload />
            选择备份文件恢复
          </button>
          {blocked && <p>{blocked}</p>}
          <p>文件仅在本机处理，未加密，请妥善保管。计时在备份中暂停，未保存的草稿不包含在内。</p>
        </>
      ) : (
        <>
          <p>备份时间　{date(preview.data.created)}</p>
          {account && (
            <p className="backupWarning">
              恢复后会同步到 @{account.name}，覆盖此账号的云端学习记录。书架与批注仅在本机恢复。
            </p>
          )}
          {!preview.data.records[profileKey] && (
            <p className="backupWarning">
              此备份不含个人资料，恢复后将重置本机头像、资料和手写经历。
            </p>
          )}
          <table>
            <thead>
              <tr>
                <th>数据</th>
                <th>本机</th>
                <th>备份</th>
              </tr>
            </thead>
            <tbody>
              {labels.map((label, i) => (
                <tr key={label}>
                  <td>{label}</td>
                  <td>{local?.[i] ?? "—"}</td>
                  <td>{preview.totals[i]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!local && <p>本机部分记录无法读取，请谨慎操作。</p>}
          <p className="backupWarning">
            恢复会替换全部本机记录并刷新页面，无法合并或撤销。请关闭其他标签页，建议先备份本机数据。
          </p>
          <button type="button" disabled={busy} onClick={() => run(download)}>
            <Download />
            先备份本机数据
          </button>
          <footer>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setPreview(undefined);
                warn("");
                report("");
              }}
            >
              取消
            </button>
            <button
              type="button"
              disabled={busy || !!blocked}
              className="backupReplace"
              onClick={() => run(restore)}
            >
              替换并恢复
            </button>
          </footer>
        </>
      )}
      <input
        hidden
        type="file"
        ref={file}
        accept=".tomato"
        onChange={(e) => {
          const input = e.target.files?.[0];
          e.target.value = "";
          if (input) void run(() => inspect(input));
        }}
      />
      {error ? (
        <p role="alert" className="backupWarning">
          {error}
        </p>
      ) : (
        <p role="status">{message}</p>
      )}
    </div>
  );
}
