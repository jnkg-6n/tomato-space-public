"use client";
import {
  AudioLines,
  Bell,
  Check,
  ChevronDown,
  CornerDownLeft,
  Leaf,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Footprints } from "./footprints";
import { Plans } from "./plans";
import { modes, sounds, useAttendance, useStudy } from "./study";
import { changeTask, newId, sceneFor, scenes, switchScene } from "./study-state";

const Reading = dynamic(() => import("./reading"), {
  ssr: false,
  loading: () => <p>正在打开书架…</p>,
});
export default function Home() {
  const router = useRouter();
  const { s, update, playing, toggle } = useStudy();
  const scene = sceneFor(s.scene);
  const attendance = useAttendance();
  const visitIsland = () => {
    open("");
    setMenu("closed");
    router.push("/island");
  };
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (e.target instanceof Element && !e.target.closest("nav")) setMenu("closed");
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, []);
  const [panel, open] = useState(""),
    [menu, setMenu] = useState<"closed" | "nav" | "scenes">("closed"),
    [full, fullscreen] = useState(false);
  const expanded = menu !== "closed";
  const choosing = menu === "scenes";
  const sceneButton = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null),
    list = useRef<HTMLDivElement>(null),
    [editId, setEditId] = useState("");
  const { tasks, mode, minutes } = s;
  const edit = tasks.findIndex((t) => t.id === editId);
  const linked = s.plans.find((p) => p.steps.some((t) => t.id === editId));
  const done = tasks.filter((t) => t.done).length;
  useEffect(() => {
    const sync = () => fullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  useEffect(() => {
    if (panel) dialog.current?.showModal();
    else dialog.current?.close();
  }, [panel]);

  return (
    <main data-scene={scene.id}>
      <header>
        <Image
          width={48}
          height={48}
          style={{ height: "auto" }}
          src="/tomato.svg"
          alt="番茄空间"
          className="logo"
        />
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
            if (e.key !== "Escape") return;
            if (choosing) {
              setMenu("nav");
              sceneButton.current?.focus();
            } else {
              setMenu("closed");
              e.currentTarget.querySelector("button")?.focus();
            }
          }}
        >
          <button
            type="button"
            className="brand"
            aria-expanded={expanded}
            onClick={(e) =>
              setMenu(
                (e.detail && matchMedia("(hover:hover)").matches) || !expanded ? "nav" : "closed",
              )
            }
          >
            <i>
              <Leaf size="48%" fill="currentColor" />
            </i>
            番茄空间
          </button>
          <div inert={!expanded}>
            <span className="scenePicker">
              <button
                type="button"
                ref={sceneButton}
                aria-expanded={choosing}
                aria-controls="scene-options"
                onClick={() => setMenu(choosing ? "nav" : "scenes")}
              >
                背景
                <ChevronDown />
              </button>
              {choosing && (
                <span id="scene-options" className="sceneOptions">
                  {scenes.map((item) => (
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
                      {scene.id === item.id && <Check />}
                    </button>
                  ))}
                </span>
              )}
            </span>
            {["小岛", "计划", "阅读", "足迹"].map((label) => (
              <button
                type="button"
                key={label}
                onClick={() => {
                  setMenu("closed");
                  if (label === "小岛") visitIsland();
                  else open(label);
                }}
              >
                {label}
              </button>
            ))}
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
              open("通知");
              update({ read: true });
            }}
          >
            <Bell />
          </button>
          <button
            type="button"
            aria-label="个人主页"
            className="avatar"
            onClick={() => open("主页")}
          />
        </aside>
      </header>
      <section className="title">
        <h1>{scene.name}</h1>
        <small>{scene.subtitle}</small>
      </section>
      <div className="workspace">
        <FocusTimer settings={() => open("计时设置")} />
        <section className="tasks">
          <div className="heading">
            今日任务
            <span>
              {done}/{tasks.length}
            </span>
          </div>
          <form
            className="quickTask"
            onSubmit={(e) => {
              e.preventDefault();
              const input = e.currentTarget.querySelector("input");
              const name = input?.value.trim();
              if (!input || !name) return;
              update({ tasks: [{ id: newId(), name, done: false }, ...tasks] });
              input.value = "";
              input.focus();
              list.current?.scrollTo(0, 0);
            }}
          >
            <input
              aria-label="添加今日任务"
              placeholder="输入任务，回车添加"
              enterKeyHint="done"
              maxLength={80}
              autoComplete="off"
            />
            <button type="submit" aria-label="添加任务">
              <CornerDownLeft />
            </button>
          </form>
          <div className="list" ref={list}>
            {tasks.map((t) => (
              <div key={t.id} className={t.done ? "row done" : "row"}>
                <button
                  type="button"
                  aria-pressed={t.done}
                  aria-label={t.name}
                  onClick={() => update(changeTask(s, { ...t, done: !t.done }))}
                >
                  {t.done && <Check />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditId(t.id);
                    open("编辑任务");
                  }}
                >
                  {t.name}
                </button>
              </div>
            ))}
          </div>
          <TaskResize />
        </section>
      </div>
      <button type="button" className="sound" onClick={() => open("环境音")}>
        <AudioLines />
        {sounds[s.sound]}
        <ChevronDown />
      </button>
      <button
        type="button"
        className="full"
        aria-label={full ? "退出全屏" : "全屏"}
        onClick={() =>
          document.fullscreenElement
            ? document.exitFullscreen()
            : document.documentElement.requestFullscreen?.()
        }
      >
        {full ? <Minimize /> : <Maximize />}
      </button>
      <dialog
        className={panel === "计划" ? "planner" : undefined}
        ref={dialog}
        onCancel={(e) => {
          // File inputs also emit cancel when the system picker is dismissed.
          if (e.target !== e.currentTarget) return;
          if (e.currentTarget.querySelector(".planStudio, .writing")) e.preventDefault();
          else open("");
        }}
        onPointerDown={(e) => {
          if (e.target === dialog.current) open("");
        }}
      >
        <article key={panel}>
          {panel === "足迹" && <Footprints close={() => open("")} />}
          {panel !== "计划" && panel !== "阅读" && panel !== "足迹" && (
            <h2>
              {panel === "环境音" ? `${scene.name} · 环境音` : panel}
              <button type="button" aria-label="关闭" onClick={() => open("")}>
                <X />
              </button>
            </h2>
          )}
          {panel === "编辑任务" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const name = String(new FormData(e.currentTarget).get("name")).trim();
                if (!name) return;
                if (tasks[edit]) update(changeTask(s, { ...tasks[edit], name }));
                open("");
              }}
            >
              <input
                autoFocus
                required
                name="name"
                maxLength={80}
                placeholder="想完成什么？"
                defaultValue={tasks[edit]?.name}
              />
              {linked && <p>名称和完成状态与「{linked.name}」同步。</p>}
              <footer>
                {edit >= 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      update({ tasks: tasks.filter((_, i) => i !== edit) });
                      open("");
                    }}
                  >
                    <Trash2 />
                    {linked ? "移出今日" : "删除"}
                  </button>
                )}
                <button type="submit" className="save">
                  保存
                </button>
              </footer>
            </form>
          )}
          {panel === "计时设置" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                const m = modes.map((name) => Number(data.get(name)));
                update({
                  minutes: m,
                  ...(minutes[mode] !== m[mode] ? { left: m[mode] * 60, end: 0 } : {}),
                });
                open("");
              }}
            >
              {modes.map((name, i) => (
                <label key={name}>
                  {name}
                  <input
                    type="number"
                    required
                    name={name}
                    min="1"
                    max="90"
                    defaultValue={minutes[i]}
                  />
                  分钟
                </label>
              ))}
              <p>每 4 轮专注后长休。修改当前时长会重置倒计时。</p>
              <footer>
                <button type="submit" className="save">
                  保存
                </button>
              </footer>
            </form>
          )}
          {panel === "环境音" && (
            <>
              {scene.tracks.map((i) => (
                <button
                  type="button"
                  className="choice"
                  key={i}
                  aria-pressed={s.sound === i}
                  onClick={() => {
                    update({ sound: i });
                    toggle(true);
                  }}
                >
                  {sounds[i]}
                  {s.sound === i && <Check />}
                </button>
              ))}
              <label>
                <button type="button" aria-label="切换声音" onClick={() => toggle(!playing)}>
                  {playing ? <Volume2 /> : <VolumeX />}
                </button>
                <input
                  type="range"
                  aria-label="音量"
                  value={s.level}
                  onChange={(e) => {
                    toggle(+e.target.value > 0);
                    update({ level: +e.target.value });
                  }}
                />
              </label>
            </>
          )}
          {panel === "通知" &&
            s.notes
              .map((note, i) => ({ id: `${note}-${s.notes.length - i}`, note }))
              .map(({ id, note }) => <p key={id}>{note}</p>)}
          {panel === "计划" && <Plans close={() => open("")} />}
          {panel === "阅读" && <Reading close={() => open("")} />}
          {panel === "主页" && (
            <>
              <p>
                今日专注　{s.total} 分钟 · {s.rounds} 轮
              </p>
              <p>
                完成任务　{done} / {tasks.length}
              </p>
              <button type="button" className="choice" onClick={visitIsland}>
                灯屿签到　{attendance && `${attendance.count} / ${attendance.total} 天`}
                <span>{attendance?.signed ? "今日已签到" : "去点灯"} ›</span>
              </button>
              <p>记录保存在当前浏览器</p>
            </>
          )}
        </article>
      </dialog>
    </main>
  );
}

function FocusTimer({ settings }: { settings: () => void }) {
  const { s, update, time, active } = useStudy();
  const { mode, left, end, minutes } = s;
  function reset(i = mode) {
    update({ mode: i, left: minutes[i] * 60, end: 0 });
  }

  return (
    <section className="timer">
      <div className="tabs">
        {modes.map((m, i) => (
          <button
            type="button"
            key={m}
            aria-pressed={mode === i}
            onClick={() => {
              if (i !== mode) reset(i);
            }}
          >
            {m}
          </button>
        ))}
      </div>
      <div className="dial">
        <svg viewBox="0 0 200 200" fill="none" aria-hidden="true">
          <circle cx="100" cy="100" r="96" stroke="white" opacity=".25" strokeWidth="1" />
          {Array.from({ length: 60 }, (_, i) => i).map((i) => (
            <path
              key={i * 6}
              d={i % 5 ? "M100 10v3" : "M100 9v7"}
              transform={`rotate(${i * 6} 100 100)`}
              stroke="white"
              opacity={i % 5 ? 0.42 : 0.83}
              strokeWidth={i % 5 ? 0.8 : 1.2}
            />
          ))}
          <g transform="rotate(-90 100 100)">
            <circle
              cx="100"
              cy="100"
              r="96"
              stroke="#ff947d"
              strokeWidth="1.6"
              pathLength="1"
              strokeDasharray={`${1 - left / (minutes[mode] * 60)} 1`}
            />
            <circle
              cx="196"
              cy="100"
              r="3.4"
              fill="#ff937d"
              transform={`rotate(${360 * (1 - left / (minutes[mode] * 60))} 100 100)`}
            />
          </g>
        </svg>
        <div className="digits" role="timer">
          {time}
        </div>
      </div>
      <div className="actions">
        <button
          type="button"
          className="start"
          onClick={() =>
            update(
              end
                ? { end: 0, left: Math.max(1, Math.ceil((end - Date.now()) / 1000)) }
                : { end: Date.now() + left * 1000 },
            )
          }
        >
          <i>{end ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}</i>
          {end ? "暂停" : active ? "继续" : "开始"}
          {modes[mode]}
        </button>
        <button type="button" aria-label="重置计时" onClick={() => reset()}>
          <RotateCcw />
        </button>
        <button type="button" aria-label="计时设置" onClick={settings}>
          <SlidersHorizontal />
        </button>
      </div>
    </section>
  );
}

function TaskResize() {
  const drag = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  function resize(panel: HTMLElement, width: number, height: number) {
    panel.style.setProperty("--task-min", "10.6rem");
    panel.style.setProperty("--task-limit", "none");
    panel.style.setProperty("--task-width", `${Math.max(0, width)}px`);
    panel.style.setProperty("--task-height", `${Math.max(0, height)}px`);
  }
  function reset(panel: HTMLElement) {
    panel.style.removeProperty("--task-min");
    panel.style.removeProperty("--task-limit");
    panel.style.removeProperty("--task-width");
    panel.style.removeProperty("--task-height");
  }
  return (
    <button
      type="button"
      className="taskResize"
      aria-label="调整今日任务大小，方向键调整，回车恢复默认"
      title="拖动调整大小，双击恢复默认"
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        const panel = e.currentTarget.parentElement;
        if (!panel) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const { width, height } = panel.getBoundingClientRect();
        drag.current = { x: e.clientX, y: e.clientY, width, height };
      }}
      onPointerMove={(e) => {
        const start = drag.current;
        const panel = e.currentTarget.parentElement;
        if (!start || !panel || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const dx = start.x - e.clientX,
          dy = e.clientY - start.y;
        if (Math.abs(dx) + Math.abs(dy) < 2) return;
        resize(panel, start.width + dx, start.height + dy);
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
      onClick={(e) => {
        const panel = e.currentTarget.parentElement;
        if (panel && (e.detail === 0 || e.detail === 2)) reset(panel);
      }}
      onKeyDown={(e) => {
        const panel = e.currentTarget.parentElement;
        if (!panel) return;
        const dx = e.key === "ArrowLeft" ? 16 : e.key === "ArrowRight" ? -16 : 0;
        const dy = e.key === "ArrowDown" ? 16 : e.key === "ArrowUp" ? -16 : 0;
        if (!dx && !dy) return;
        e.preventDefault();
        resize(panel, panel.offsetWidth + dx, panel.offsetHeight + dy);
      }}
    />
  );
}
