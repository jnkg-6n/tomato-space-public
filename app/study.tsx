"use client";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { ambience } from "./audio";
import { importSnapshot, recordChanges } from "./footprint-state";
import { dateKey, monthView } from "./island/calendar";
import { defaults, reconcile, restoreStudy } from "./study-state";

export { modes, sounds } from "./study-state";

const key = "tomato-space-v1";

function loadStudy() {
  const raw = localStorage.getItem(key);
  return raw === null ? defaults : restoreStudy(raw);
}
function persistStudy(state: typeof defaults) {
  localStorage.setItem(key, JSON.stringify(state));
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
    try {
      const saved = loadStudy();
      previous.current = saved;
      try {
        importSnapshot(localStorage, saved);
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
    if (old && (old.end !== s.end || old.tasks !== s.tasks || old.plans !== s.plans)) {
      try {
        if (recordChanges(localStorage, old, s, Date.now())) {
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
  const active = !!end || left !== minutes[mode] * 60;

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
export function StudyProvider({ children }: { children: React.ReactNode }) {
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
        const { count, days } = monthView(localStorage, dateKey(now).slice(0, 7));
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
