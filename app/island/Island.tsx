"use client";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Moon,
  RotateCcw,
  Ship,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { storage } from "../cloud";
import type { Profile } from "../profile-state";
import { SpaceHeader } from "../space-header";
import { modes, useStudy } from "../study";
import { CompanionButton, CompanionWindow } from "../xiaoyu";
import { dateKey, lightCount, monthView, sign, visitIsland } from "./calendar";
import { Journal } from "./journal";
import type { createIsland } from "./scene";
import { type Season, seasonFor, seasons, weatherFor } from "./seasons";
import "./island.css";

function demoRecords() {
  const data = new Map<string, string>();
  const store = {
    get length() {
      return data.size;
    },
    key: (i: number) => Array.from(data.keys())[i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
  };
  for (let day = 1; day < 30; day++) sign(store, new Date(2026, 3, day));
  return store;
}
export default function Island({ demo = false }: { demo?: boolean }) {
  const destination = useRef<((panel: string, date?: string) => void) | null>(null);
  const [count, setCount] = useState(0);
  const [annual, setAnnual] = useState(false);
  const { active, time, s } = useStudy();
  const [visits, setVisits] = useState<ReturnType<typeof visitIsland> | null>(null);
  const [memory] = useState(() => (demo ? demoRecords() : null));
  const clock = useCallback(() => (demo ? new Date(2026, 3, 30) : new Date()), [demo]);
  const [ready, loaded] = useState(false);
  const [season, selectSeason] = useState<Season>("夏季");
  const [weather, setWeather] = useState<ReturnType<typeof weatherFor>>("晴朗");
  useEffect(() => {
    let initial = seasonFor(clock().getMonth() + 1);
    try {
      const saved = !demo && storage().getItem("dengyu-season");
      initial = seasons.find((name) => name === saved) ?? initial;
    } catch {}
    selectSeason(initial);
  }, [clock, demo]);
  function choose(next: Season) {
    selectSeason(next);
    try {
      storage().setItem("dengyu-season", next);
    } catch {
      warn("季节偏好仅在本次访问有效");
    }
  }
  const mount = useRef<HTMLDivElement>(null);
  const api = useRef<ReturnType<typeof createIsland> | null>(null);
  useEffect(() => {
    if (!ready) return;
    let timer: number;
    function change() {
      const next = weatherFor(season, Math.random());
      setWeather(next);
      api.current?.climate(season, next);
      timer = window.setTimeout(change, 55000 + Math.random() * 50000);
    }
    change();
    return () => window.clearTimeout(timer);
  }, [ready, season]);
  const [state, set] = useState({ night: false, sailing: false, message: "正在搭建灯屿…" });
  const [today, date] = useState(""),
    [view, show] = useState<ReturnType<typeof monthView> | null>(null);
  const [party, celebrate] = useState(false),
    [error, warn] = useState("");
  useEffect(() => {
    if (demo && ready) api.current?.arrange(annual && party ? 365 : count, today, {});
  }, [demo, ready, annual, party, count, today]);
  function startAnnual() {
    setAnnual(true);
    api.current?.party(true, true);
    celebrate(true);
  }
  const calendar = useRef<HTMLDialogElement>(null);
  const current = today.slice(0, 7),
    day = Number(today.slice(-2));
  const month = view?.month || current;
  const selected = useRef("");
  const [year, m] = month.split("-").map(Number);
  const signed = view?.days[day - 1];
  useEffect(() => {
    if (!today) return;
    try {
      setVisits(visitIsland(memory ?? storage(), today));
    } catch {
      setVisits(null);
    }
  }, [today, memory]);
  const refresh = useCallback(
    (target = "", play = false) => {
      const key = dateKey(clock());
      date(key);
      try {
        const store = memory ?? storage();
        const total = lightCount(store, key);
        setCount(total);

        const data = monthView(store, target || key.slice(0, 7));
        selected.current = data.month;
        show(data);
        api.current?.lights(data.days);
        if (play && api.current) {
          setAnnual(false);
          api.current.party(true);
          celebrate(true);
        }
        warn("");
      } catch {
        warn("浏览器无法读取本地签到记录");
      }
    },
    [clock, memory],
  );
  useEffect(() => {
    let disposed = false;

    refresh();
    import("./scene")
      .then(({ createIsland }) => {
        if (disposed || !mount.current) return;
        api.current = createIsland(mount.current, set, (key) => {
          if (memory) {
            if (key === "house") api.current?.action("windows");
            return;
          }
          if (key === "house") destination.current?.("阅读");
          else if (key === "desk") destination.current?.("计划");
          else if (key.startsWith("light")) {
            const date = `${selected.current}-${String(Number(key.slice(5)) + 1).padStart(2, "0")}`;
            if (date <= dateKey(clock())) destination.current?.("足迹", date);
          }
        });
        loaded(true);
        refresh(selected.current);
      })
      .catch(() =>
        set((old) => ({ ...old, message: "场景加载失败，请在支持 WebGL 2 的浏览器中打开。" })),
      );
    let previous = dateKey(clock());
    const tick = () => {
      if (previous !== dateKey(clock())) {
        previous = dateKey(clock());
        api.current?.party(false);
        celebrate(false);
        refresh();
      }
    };
    const sync = () => {
      tick();
      refresh(selected.current);
    };
    const id = setInterval(tick, 5000);
    window.addEventListener("storage", sync);
    window.addEventListener("focus", sync);
    return () => {
      disposed = true;
      clearInterval(id);
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", sync);
      api.current?.dispose();
      api.current = null;
    };
  }, [clock, refresh, memory]);
  async function checkIn() {
    const save = () => {
      if (dateKey(clock()) !== today) {
        refresh();
        return;
      }
      const result = sign(memory ?? storage(), clock());
      if (result.added && !demo) window.dispatchEvent(new Event("dengyu-checkin"));
      refresh("", result.celebrate);
      if (result.added && !result.celebrate) api.current?.action(`signed${day}`);
    };
    try {
      if (navigator.locks) await navigator.locks.request("dengyu-sign", save);
      else save();
    } catch {
      warn("签到未保存，请检查浏览器存储权限后重试");
    }
  }
  function shift(offset: number) {
    api.current?.party(false);
    celebrate(false);
    refresh(dateKey(new Date(year, m - 1 + offset, 1)).slice(0, 7));
  }
  const content = (profile?: Profile, save?: (p: Profile) => void) => (
    <div className="island">
      <div className="world" ref={mount} />
      <div className="islandTop">
        {demo && (
          <Link href="/island">
            <ArrowLeft />
            返回小岛
          </Link>
        )}
        {!demo && active && (
          <Link className="islandTimer" href="/">
            {s.end ? modes[s.mode] : "已暂停"}　{time}
          </Link>
        )}
        <div className="islandControls">
          <button
            type="button"
            onClick={() => api.current?.action("boat")}
            aria-label={state.sailing ? "返航" : "渡船出发"}
            title={state.sailing ? "返航" : "渡船出发"}
          >
            <Ship />
          </button>
          <button
            type="button"
            disabled={party || !ready}
            onClick={() => api.current?.action("sky")}
            aria-label="切换昼夜"
            title="切换昼夜"
          >
            {state.night ? <Sun /> : <Moon />}
          </button>
          <button
            type="button"
            aria-label="视角复位"
            title="视角复位"
            onClick={() => api.current?.action("reset")}
          >
            <RotateCcw />
          </button>
        </div>
      </div>
      <div className="islandName">
        {today && (
          <time dateTime={today}>
            {new Date(`${today}T12:00:00`).toLocaleDateString("zh-CN", {
              year: "numeric",
              month: "long",
              day: "numeric",
            })}
            {" · "}
            {new Date(`${today}T12:00:00`).toLocaleDateString("zh-CN", { weekday: "short" })}
          </time>
        )}
        <div className="islandTitle">
          <h1>灯屿</h1>
          <span>
            {demo ? (annual && party ? "成长演示 · " : "满勤演示 · ") : ""}
            {month && month !== current && `${year} 年 ${m} 月 · `}
            {party ? (annual ? "周年之夜" : "满勤之夜") : `${season} · ${weather}`}
          </span>
        </div>
        <div className="islandVisits">
          岛龄 <strong>{visits?.age ?? "–"}</strong> 天 <i /> 连续来访{" "}
          <strong>{visits?.streak ?? "–"}</strong> 天
        </div>
      </div>
      {demo && !party && (
        <button
          type="button"
          className="postButton previewAnnual"
          disabled={!ready}
          onClick={startAnnual}
        >
          <Sparkles />
          预览周年之夜
        </button>
      )}
      {profile && save && (
        <Journal
          today={today}
          count={count}
          profile={profile}
          save={save}
          ready={ready}
          scene={api}
          party={party}
          celebrate={startAnnual}
          navigate={(name) => destination.current?.(name)}
        />
      )}
      <div className="islandBottom">
        <output aria-live="polite">
          {error ||
            (party
              ? annual
                ? "365 天的灯火，汇成了湖上的星河。"
                : "这个月，每一天都有你的灯火。"
              : state.message)}
        </output>
        <div className="islandTools">
          <button type="button" onClick={() => calendar.current?.showModal()}>
            <CalendarDays />
            {view?.count || 0} / {view?.days.length || "–"} 天
          </button>
          {party ? (
            <button
              type="button"
              onClick={() => {
                api.current?.party(false);
                celebrate(false);
              }}
            >
              结束聚会
            </button>
          ) : view?.full ? (
            <button
              type="button"
              className="sign"
              disabled={!ready}
              onClick={() => {
                setAnnual(false);
                api.current?.party(true);
                celebrate(true);
              }}
            >
              <Sparkles />
              重温聚会
            </button>
          ) : month !== current ? (
            <button type="button" onClick={() => refresh()}>
              返回本月
            </button>
          ) : (
            <div className="dailyLight">
              {ready && view && !signed && (
                <span id="lightReminder" role="status">
                  今天的灯还没亮
                </span>
              )}
              <button
                type="button"
                className="sign"
                aria-describedby={ready && view && !signed ? "lightReminder" : undefined}
                disabled={!view || signed || !ready}
                onClick={checkIn}
              >
                {signed ? <Check /> : <Lightbulb />}
                {signed ? "今日已签到" : "签到点灯"}
              </button>
            </div>
          )}
        </div>
      </div>
      <dialog
        ref={calendar}
        className="months"
        onPointerDown={(e) => {
          if (e.target === calendar.current) calendar.current.close();
        }}
      >
        <article>
          <h2>
            点灯日历
            <button type="button" aria-label="关闭" onClick={() => calendar.current?.close()}>
              <X />
            </button>
          </h2>
          {view && (
            <>
              <div className="monthSwitch">
                <button type="button" aria-label="上个月" onClick={() => shift(-1)}>
                  <ChevronLeft />
                </button>
                {year} 年 {m} 月
                <button
                  type="button"
                  aria-label="下个月"
                  disabled={month >= current}
                  onClick={() => shift(1)}
                >
                  <ChevronRight />
                </button>
              </div>
              <div className="dates">
                {Array.from("一二三四五六日").map((c) => (
                  <small key={c}>{c}</small>
                ))}
                {view.days
                  .map((yes, i) => ({ yes, i }))
                  .map(({ yes, i }) => (
                    <button
                      type="button"
                      disabled={demo || `${month}-${String(i + 1).padStart(2, "0")}` > today}
                      onClick={() => {
                        calendar.current?.close();
                        destination.current?.("足迹", `${month}-${String(i + 1).padStart(2, "0")}`);
                      }}
                      className={yes ? "lit" : ""}
                      aria-label={`${i + 1}日${yes ? "已签到" : "未签到"}`}
                      style={{
                        gridColumnStart: i
                          ? undefined
                          : ((new Date(year, m - 1, 1).getDay() + 6) % 7) + 1,
                      }}
                      key={i + 1}
                    >
                      {i + 1}
                    </button>
                  ))}
              </div>
              <p>
                {view.full
                  ? "本月满勤，已解锁湖畔聚会。"
                  : "每天签到点亮一盏灯，全月满勤开启聚会。"}
              </p>
              <p>{demo ? "演示记录仅在此页面有效。" : "选择日期查看当天的学习足迹。"}</p>
              <button
                type="button"
                className="sign"
                onClick={() => {
                  calendar.current?.close();
                  api.current?.action("reset");
                }}
              >
                查看{m}月灯火
              </button>
            </>
          )}
        </article>
      </dialog>
    </div>
  );
  return demo ? (
    <>
      {content()}
      <div className="xyDemo">
        <CompanionButton />
      </div>
      <CompanionWindow />
    </>
  ) : (
    <main className="islandPage" data-scene={s.scene}>
      <SpaceHeader island={{ season, choose, destination, render: content }} />
    </main>
  );
}
