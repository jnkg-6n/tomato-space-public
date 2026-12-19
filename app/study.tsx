"use client";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { ambience } from "./audio";
import { bootstrap, currentKey, exitAccount, flush, storage } from "./cloud";
import { importSnapshot, investments, readHistory, recordChanges } from "./footprint-state";
import { dateKey, monthView } from "./island/calendar";
import { defaults, reconcile, restoreStudy } from "./study-state";
import { countVisit } from "./visits";

export { modes, sounds } from "./study-state";

const key = "tomato-space-v1";

function loadStudy() {
  const raw = storage().getItem(key);
  return raw === null ? defaults : restoreStudy(raw);
}
function persistStudy(state: typeof defaults) {
  storage().setItem(key, JSON.stringify({ ...state, result: undefined }));
}
function useStudyState() {
  const [s, set] = useState(defaults),
    [loaded, ready] = useState(false);
  const [playing, play] = useState(false),
    audio = useRef<ReturnType<typeof ambience> | null>(null);
  const update = (values: Partial<typeof s>) => set((old) => ({ ...old, ...values }));
  const { mode, left, end, minutes } = s;
  const [audioError, setAudioError] = useState("");
  const [warning, setWarning] = useState("");
  const [historyWarning, warnHistory] = useState("");
  const previous = useRef<typeof defaults | null>(null);
  useEffect(() => {
    // Other tabs can keep writing stale snapshots after a restore.
    if (!navigator.locks) return;
    let release: () => void;
    const closed = new Promise<void>((resolve) => {
      release = resolve;
    });
    void navigator.locks.request("tomato-space-tab", { mode: "shared" }, () => closed);
    return () => release();
  }, []);
  useEffect(() => {
    try {
      const saved = loadStudy();
      previous.current = saved;
      try {
        importSnapshot(storage(), saved);
      } catch {
        warnHistory("无法导入旧记录，原有足迹已保留。");
      }
      set(reconcile(saved, Date.now()));
      ready(true);
    } catch {
      setWarning("无法读取本地记录。本次更改仅在当前页面有效，原始数据已保留。");
    }
  }, []);
  useEffect(() => {
    if (!loaded) return;
    const old = previous.current;
    previous.current = s;
    if (
      old &&
      (old.result !== s.result ||
        old.end !== s.end ||
        old.tasks !== s.tasks ||
        old.plans !== s.plans)
    ) {
      try {
        if (recordChanges(storage(), old, s, Date.now())) {
          warnHistory("");
          window.dispatchEvent(new Event("footprints-change"));
        }
      } catch {
        warnHistory("学习足迹保存失败，请检查本地存储。");
      }
    }
    try {
      persistStudy(s);
      setWarning("");
    } catch {
      setWarning("本地保存失败，请检查浏览器存储空间和权限。");
    }
  }, [s, loaded]);
  useEffect(() => {
    function tick() {
      const now = Date.now();

      set((old) => reconcile(old, now));
    }
    tick();
    const id = setInterval(tick, end ? 500 : 30000);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", tick);
    };
  }, [end]);
  useEffect(
    () => () => {
      audio.current?.close();
      audio.current = null;
    },
    [],
  );
  useEffect(() => {
    audio.current?.play(playing ? s.level : 0, s.sound);
  }, [playing, s.level, s.sound]);
  function toggle(on: boolean) {
    if (on) setAudioError("");
    if (on && !audio.current)
      audio.current = ambience(() => {
        play(false);
        setAudioError("环境音加载失败，请重新选择声音。");
      });
    play(on);
    if (on && !s.level) update({ level: 45 });
  }
  const time = [Math.floor(left / 60), left % 60].map((v) => String(v).padStart(2, "0")).join(":");
  const active = !!s.session || !!end || left !== minutes[mode] * 60;

  return {
    warning: warning || historyWarning || audioError,
    s,
    update,
    playing,
    toggle,
    time,
    active,
  };
}
const StudyContext = createContext<ReturnType<typeof useStudyState> | null>(null);
let startup: Promise<void> | undefined;
export function StudyProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_NEXT_LOCAL === "1") return;
    void countVisit();
    document.addEventListener("visibilitychange", countVisit);
    window.addEventListener("online", countVisit);
    return () => {
      document.removeEventListener("visibilitychange", countVisit);
      window.removeEventListener("online", countVisit);
    };
  }, []);
  const [ready, setReady] = useState(false);
  const [error, warn] = useState("");
  useEffect(() => {
    startup ??= bootstrap();
    startup.then(() => setReady(true)).catch((e) => warn(e.message));
    const refresh = (e: StorageEvent) => {
      if (e.key === currentKey) location.reload();
    };
    const sync = () => {
      if (document.hidden) void flush();
    };
    const retry = () => void flush();
    window.addEventListener("online", retry);
    window.addEventListener("storage", refresh);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.removeEventListener("online", retry);
      window.removeEventListener("storage", refresh);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  if (error)
    return (
      <div className="storageWarning" role="alert">
        {error}{" "}
        <button type="button" onClick={() => location.reload()}>
          重试
        </button>{" "}
        ·{" "}
        <button type="button" onClick={exitAccount}>
          返回游客模式
        </button>
      </div>
    );
  return ready ? <LoadedStudy>{children}</LoadedStudy> : null;
}
function LoadedStudy({ children }: { children: React.ReactNode }) {
  const value = useStudyState();
  return (
    <StudyContext.Provider value={value}>
      {children}
      {value.warning && (
        <div className="storageWarning" role="alert">
          {value.warning}
        </div>
      )}
    </StudyContext.Provider>
  );
}
export function useStudy() {
  const value = useContext(StudyContext);
  if (!value) throw new Error("StudyProvider missing");
  return value;
}
export function useAttendance() {
  const [info, set] = useState<{ count: number; total: number; signed: boolean } | null>(null);
  useEffect(() => {
    function sync() {
      try {
        const now = new Date();
        const { count, days } = monthView(storage(), dateKey(now).slice(0, 7));
        set({ count, total: days.length, signed: days[now.getDate() - 1] });
      } catch {
        set(null);
      }
    }
    sync();
    const timer = setInterval(sync, 30000);
    window.addEventListener("storage", sync);
    window.addEventListener("focus", sync);
    window.addEventListener("dengyu-checkin", sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", sync);
      window.removeEventListener("dengyu-checkin", sync);
    };
  }, []);
  return info;
}

export function useInvestments(enabled = true) {
  const [value, setValue] = useState(() => investments({}));
  useEffect(() => {
    if (!enabled) return;
    function refresh() {
      try {
        setValue(investments(readHistory(storage()).history));
      } catch {
        setValue(investments({}));
      }
    }
    refresh();
    window.addEventListener("footprints-change", refresh);
    return () => window.removeEventListener("footprints-change", refresh);
  }, [enabled]);
  return value;
}
