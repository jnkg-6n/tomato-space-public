"use client";
import {
  Bell,
  Check,
  ChevronDown,
  Flower2,
  Leaf,
  Snowflake,
  Sun,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { type ReactNode, type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import { account, scopeKey, storage, syncWarning } from "./cloud";
import { duration } from "./footprint-state";
import { Footprints } from "./footprints";
import { dateKey } from "./island/calendar";
import { type Season, seasons } from "./island/seasons";
import { Plans } from "./plans";
import { Portrait } from "./portrait";
import { initialProfile, type Profile, parseProfile, profileKey } from "./profile-state";
import { useAttendance, useStudy } from "./study";
import { sceneFor, scenes, switchScene } from "./study-state";
import { CompanionButton, CompanionWindow } from "./xiaoyu";

const Reading = dynamic(() => import("./reading"), {
  ssr: false,
  loading: () => <p>正在打开书架…</p>,
});
const DataManager = dynamic(() => import("./data-manager"), {
  ssr: false,
  loading: () => <p>正在打开数据管理…</p>,
});
const Accounts = dynamic(() => import("./accounts"), {
  ssr: false,
  loading: () => <p>正在打开账号…</p>,
});
const PersonalPage = dynamic(() => import("./profile"), {
  ssr: false,
  loading: () => <p>正在打开我的主页…</p>,
});
const seasonIcons = { 春季: Flower2, 夏季: Sun, 秋季: Leaf, 冬季: Snowflake };
export function SpaceHeader({
  island,
}: {
  island?: {
    season: Season;
    choose: (season: Season) => void;
    destination: Ref<(panel: string, date?: string) => void>;
    render: (profile: Profile, save: (value: Profile) => void) => ReactNode;
  };
}) {
  const router = useRouter();
  const { s, update, playing, toggle } = useStudy();
  const scene = sceneFor(s.scene);
  const attendance = useAttendance();
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (e.target instanceof Element && !e.target.closest("nav")) setMenu("closed");
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, []);
  const [footprintDate, setFootprintDate] = useState("");
  const [panel, open] = useState(""),
    [utility, showUtility] = useState(""),
    [menu, setMenu] = useState<"closed" | "nav" | "scenes">("closed");
  const expanded = menu !== "closed";
  const [busy, setBusy] = useState(false);
  const [profile, setProfile] = useState(initialProfile);
  const [profileError, setProfileError] = useState("");
  const [cloudWarning, setCloudWarning] = useState(syncWarning);
  useEffect(() => {
    const refresh = () => setCloudWarning(syncWarning);
    window.addEventListener("tomato-account", refresh);
    return () => {
      window.removeEventListener("tomato-account", refresh);
    };
  }, []);
  useEffect(() => {
    function sync() {
      try {
        const raw = storage().getItem(profileKey);
        const next = raw === null ? { ...initialProfile, since: dateKey() } : parseProfile(raw);
        if (raw === null) storage().setItem(profileKey, JSON.stringify(next));
        setProfile(next);
        setProfileError("");
      } catch {
        setProfileError("个人资料读取失败，原记录已保留。");
      }
    }
    sync();
    const refresh = (e: StorageEvent) => {
      if (e.key === scopeKey(profileKey)) sync();
    };
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);
  function saveProfile(next: Profile) {
    if (profileError) throw Error(profileError);
    const raw = JSON.stringify(next);
    parseProfile(raw);
    storage().setItem(profileKey, raw);
    setProfile(next);
  }
  useEffect(() => {
    try {
      if (sessionStorage.getItem("tomato-restored")) {
        sessionStorage.removeItem("tomato-restored");
        showUtility("恢复完成");
      }
    } catch {}
  }, []);
  const choosing = menu === "scenes";
  const sceneButton = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const popup = useRef<HTMLDialogElement>(null);
  const tasks = s.tasks;
  const current = panel || (island ? "小岛" : "首页");
  const seasonal = island && !panel;
  function canLeave() {
    return (
      !dialog.current?.querySelector(".planStudio[data-dirty], .writing") ||
      window.confirm("有未保存的修改，确定放弃并切换页面吗？")
    );
  }
  useImperativeHandle(island?.destination, () => navigate);
  function navigate(label: string, date = "") {
    setMenu("closed");
    if (!canLeave()) return;
    setFootprintDate(date);
    showUtility("");
    if (label === "首页" || label === "小岛") {
      open("");
      if (Boolean(island) !== (label === "小岛")) router.push(label === "首页" ? "/" : "/island");
    } else open(label);
  }
  useEffect(() => {
    if (utility) popup.current?.showModal();
    else popup.current?.close();
  }, [utility]);
  const done = tasks.filter((t) => t.done).length;
  useEffect(() => {
    if (panel) dialog.current?.showModal();
    else dialog.current?.close();
  }, [panel]);

  const bar = (
    <header>
      <Image
        width={48}
        height={48}
        style={{ height: "auto" }}
        src="/tomato.svg"
        alt="番茄空间"
        className="logo"
      />
      {(panel || island) && <CompanionButton />}
      <nav
        className={expanded ? "expanded" : ""}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") setMenu("nav");
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") setMenu("closed");
        }}
        onFocus={(e) => {
          if (choosing && !e.target.closest(".scenePicker")) setMenu("nav");
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setMenu("closed");
        }}
        onKeyDown={(e) => {
          if (e.key !== "Escape" || !expanded) return;
          e.preventDefault();
          if (choosing) {
            setMenu("nav");
            sceneButton.current?.focus();
          } else {
            setMenu("closed");
            e.currentTarget.querySelector("button")?.focus();
          }
        }}
      >
        <span className="brand">
          <button
            type="button"
            aria-label={expanded ? "收起导航" : "展开导航"}
            aria-expanded={expanded}
            onClick={() => setMenu(expanded ? "closed" : "nav")}
          >
            <i>
              <Leaf size="48%" fill="currentColor" />
            </i>
          </button>
          <button type="button" title="返回首页" onClick={() => navigate("首页")}>
            番茄空间
          </button>
        </span>
        <div inert={!expanded}>
          <span className="scenePicker">
            <button
              type="button"
              ref={sceneButton}
              aria-expanded={choosing}
              aria-controls="scene-options"
              onClick={() => setMenu(choosing ? "nav" : "scenes")}
            >
              {seasonal ? "季节" : "背景"}
              <ChevronDown />
            </button>
            {choosing && (
              <span
                id="scene-options"
                className={seasonal ? "sceneOptions" : "sceneOptions sceneGallery"}
              >
                {!seasonal && <span>场景</span>}
                {seasonal
                  ? seasons.map((name) => {
                      const Icon = seasonIcons[name];
                      return (
                        <button
                          type="button"
                          key={name}
                          data-season={name}
                          aria-pressed={island.season === name}
                          onClick={() => {
                            island.choose(name);
                            setMenu("nav");
                            sceneButton.current?.focus();
                          }}
                        >
                          <Icon />
                          {name}
                          {island.season === name && <Check />}
                        </button>
                      );
                    })
                  : scenes.map((item) => (
                      <button
                        type="button"
                        key={item.id}
                        aria-pressed={scene.id === item.id}
                        onClick={() => {
                          update(switchScene(s, item.id));
                          setMenu("nav");
                          sceneButton.current?.focus();
                        }}
                      >
                        <Image
                          src={`/previews/${item.id}.webp`}
                          alt=""
                          width={64}
                          height={36}
                          unoptimized
                        />
                        {item.name}
                      </button>
                    ))}
              </span>
            )}
          </span>
          {["小岛", "计划", "阅读", "足迹", "主页"].map((name) => {
            const label = current === name ? "首页" : name;
            const pending = label === "小岛" && attendance?.signed === false;
            return (
              <button
                type="button"
                key={name}
                onClick={() => navigate(label)}
                className={pending ? "needsLight" : undefined}
                title={pending ? "今日还未签到点灯" : undefined}
              >
                {label}
              </button>
            );
          })}
        </div>
      </nav>
      <aside>
        <button
          type="button"
          aria-label={playing ? "静音" : "开启环境音"}
          onClick={() => toggle(!playing)}
        >
          {playing ? <Volume2 /> : <VolumeX />}
        </button>
        <button
          type="button"
          aria-label="通知"
          className={s.read ? "" : "dot"}
          onClick={() => {
            showUtility("通知");
            update({ read: true });
          }}
        >
          <Bell />
        </button>
        <button
          type="button"
          aria-label="个人主页"
          title={cloudWarning || "个人主页"}
          className={cloudWarning ? "avatar dot" : "avatar"}
          onClick={() => showUtility("主页")}
        >
          <Portrait avatar={profile.avatar} />
        </button>
      </aside>
    </header>
  );
  return (
    <>
      {island?.render(profile, saveProfile)}
      {!panel && (
        <>
          {bar}
          <CompanionWindow />
        </>
      )}
      <dialog
        className={panel === "计划" ? "spacePanel planner" : "spacePanel"}
        ref={dialog}
        onCancel={(e) => {
          // File inputs also emit cancel when the system picker is dismissed.
          if (e.target !== e.currentTarget) return;
          if (e.currentTarget.querySelector(".planStudio, .writing")) e.preventDefault();
          else open("");
        }}
      >
        {panel && (
          <>
            {bar}
            <CompanionWindow />
          </>
        )}
        <article key={panel}>
          {panel === "主页" && (
            <PersonalPage
              profile={profile}
              error={profileError}
              save={saveProfile}
              navigate={navigate}
              manage={() => showUtility("数据管理")}
              accounts={() => showUtility("账号与同步")}
            />
          )}
          {panel === "足迹" && <Footprints initialDate={footprintDate} />}
          {panel === "计划" && <Plans />}
          {panel === "阅读" && <Reading />}
        </article>
      </dialog>
      <dialog
        ref={popup}
        onCancel={(e) => {
          if (e.target !== e.currentTarget) return;
          if (busy || popup.current?.querySelector(".cloudRecovery")) e.preventDefault();
          else showUtility("");
        }}
        onPointerDown={(e) => {
          if (
            !busy &&
            e.target === popup.current &&
            !popup.current?.querySelector(".cloudRecovery")
          )
            showUtility("");
        }}
      >
        <article>
          <h2>
            {utility}
            <button type="button" disabled={busy} aria-label="关闭" onClick={() => showUtility("")}>
              <X />
            </button>
          </h2>
          {utility === "账号与同步" && (
            <Accounts
              busy={busy}
              setBusy={setBusy}
              blocked={!!s.end || (!!panel && panel !== "主页")}
              manage={() => showUtility("数据管理")}
            />
          )}
          {utility === "数据管理" && (
            <DataManager panel={!!panel && panel !== "主页"} busy={busy} setBusy={setBusy} />
          )}
          {utility === "恢复完成" && <p>已从备份恢复学习记录、灯屿和书架。</p>}
          {utility === "通知" &&
            s.notes
              .map((note, i) => ({ id: `${note}-${s.notes.length - i}`, note }))
              .map(({ id, note }) => <p key={id}>{note}</p>)}
          {utility === "主页" && (
            <>
              <button
                type="button"
                className="choice profileShortcut"
                onClick={() => navigate("主页")}
              >
                <Portrait avatar={profile.avatar} />
                <strong>{profile.name}</strong>
                <span>我的主页 ›</span>
              </button>
              <p>
                今日专注　{duration(s.total + s.remainder / 60)} · {s.rounds} 轮
              </p>
              <p>
                完成任务　{done} / {tasks.length}
              </p>
              <button type="button" className="choice" onClick={() => navigate("小岛")}>
                灯屿签到　{attendance && `${attendance.count} / ${attendance.total} 天`}
                <span>{attendance?.signed ? "今日已签到" : "去点灯"} ›</span>
              </button>
              <button type="button" className="choice" onClick={() => showUtility("数据管理")}>
                数据管理<span>备份与恢复 ›</span>
              </button>
              <button type="button" className="choice" onClick={() => showUtility("账号与同步")}>
                账号与同步<span>{account ? `@${account.name}` : "登录 / 注册"} ›</span>
              </button>
              {cloudWarning && <p role="alert">有未同步的记录。{cloudWarning}</p>}
              <p>{account ? "书架仅保存在当前设备" : "游客模式 · 记录保存在当前浏览器"}</p>
            </>
          )}
        </article>
      </dialog>
    </>
  );
}
