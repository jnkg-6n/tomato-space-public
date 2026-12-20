"use client";
import {
  AudioLines,
  Check,
  ChevronDown,
  CornerDownLeft,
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
import { useEffect, useRef, useState } from "react";
import { duration } from "./footprint-state";
import { SpaceHeader } from "./space-header";
import { modes, sounds, useInvestments, useStudy } from "./study";
import {
  changeTask,
  finishFocus,
  inFocus,
  newId,
  resetTimer,
  sceneFor,
  startTask,
  toggleTimer,
} from "./study-state";
import { CompanionButton } from "./xiaoyu";
export default function Home() {
  const { s, update, playing, toggle } = useStudy();
  const [afterFinish, setAfterFinish] = useState(0);
  const scene = sceneFor(s.scene);
  const [panel, open] = useState(""),
    [full, fullscreen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    list = useRef<HTMLDivElement>(null),
    [editId, setEditId] = useState("");
  const { tasks, mode, minutes } = s;
  const spent = useInvestments(panel === "编辑任务");
  const edit = tasks.findIndex((t) => t.id === editId);
  const linked = s.plans.find((p) => p.steps.some((t) => t.id === editId));
  const done = tasks.filter((t) => t.done).length;
  useEffect(() => {
    const sync = () => fullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  useEffect(() => {
    if (panel === "结束专注" && mode !== 0) {
      open("");
      return;
    }
    if (panel) dialog.current?.showModal();
    else dialog.current?.close();
  }, [panel, mode]);

  return (
    <main data-scene={scene.id}>
      <SpaceHeader />
      <section className="title">
        <h1>{scene.name}</h1>
        <small>{scene.subtitle}</small>
        <CompanionButton />
      </section>
      <div className="workspace">
        <FocusTimer
          finish={(i) => {
            setAfterFinish(i);
            open("结束专注");
          }}
          settings={() => open("计时设置")}
        />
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
                {!t.done && (
                  <button
                    type="button"
                    className="taskPlay"
                    data-current={s.session?.taskId === t.id}
                    disabled={!!s.end && s.session?.taskId === t.id}
                    aria-label={
                      (s.session?.taskId === t.id
                        ? s.end
                          ? "正在专注"
                          : "继续专注"
                        : "开始专注") +
                      "：" +
                      t.name
                    }
                    title={
                      inFocus(s) && s.session?.taskId !== t.id ? "保存本轮并切换任务" : "专注此任务"
                    }
                    onClick={() => update(startTask(s, t, Date.now()))}
                  >
                    <Play fill="currentColor" />
                  </button>
                )}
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
        ref={dialog}
        onCancel={() => open("")}
        onPointerDown={(e) => {
          if (e.target === dialog.current) open("");
        }}
      >
        <article key={panel}>
          <h2>
            {panel === "环境音" ? `${scene.name} · 环境音` : panel}
            <button type="button" aria-label="关闭" onClick={() => open("")}>
              <X />
            </button>
          </h2>
          {panel === "结束专注" && (
            <>
              <p>
                {s.session?.taskName || "自由专注"} · 已专注{" "}
                {s.left === minutes[0] * 60 ? "不足 1 秒" : duration(minutes[0] - s.left / 60)}
              </p>
              <footer>
                <button
                  type="button"
                  onClick={() => {
                    if (inFocus(s)) update(resetTimer(s, afterFinish));
                    open("");
                  }}
                >
                  放弃并重置
                </button>
                <button
                  type="button"
                  className="save"
                  disabled={s.left >= minutes[0] * 60}
                  onClick={() => {
                    if (inFocus(s)) {
                      const next = finishFocus(s, Date.now());
                      update(afterFinish ? resetTimer(next, afterFinish) : next);
                    }
                    open("");
                  }}
                >
                  {afterFinish ? `保存并转到${modes[afterFinish]}` : "保存并结束"}
                </button>
              </footer>
            </>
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
              <p>累计专注 {duration((spent.tasks.get(editId) ?? 0) / 60)}</p>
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
                  ...(minutes[mode] !== m[mode] ? { left: m[mode] * 60, end: 0, offset: 0 } : {}),
                });
                open("");
              }}
            >
              {inFocus(s) && <p>结束本轮后可修改专注时长。</p>}
              {modes.map((name, i) => (
                <label key={name}>
                  {name}
                  <input
                    type="number"
                    required
                    name={name}
                    min="1"
                    max="90"
                    readOnly={i === 0 && inFocus(s)}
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
        </article>
      </dialog>
    </main>
  );
}

function FocusTimer({
  settings,
  finish,
}: {
  finish: (mode: number) => void;
  settings: () => void;
}) {
  const { s, update, time, active } = useStudy();
  const { mode, left, end, minutes } = s;
  function reset(i = mode) {
    if (inFocus(s)) finish(i);
    else update(resetTimer(s, i));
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
        {s.session?.taskName && (
          <span className="focusName" title={s.session.taskName}>
            {s.session.taskName}
          </span>
        )}
        <div className="digits" role="timer">
          {time}
        </div>
      </div>
      <div className="actions">
        <button type="button" className="start" onClick={() => update(toggleTimer(s, Date.now()))}>
          <i>{end ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}</i>
          {end ? "暂停" : active ? "继续" : "开始"}
          {modes[mode]}
        </button>
        <button
          type="button"
          aria-label={inFocus(s) ? "结束专注或重置" : "重置计时"}
          title={inFocus(s) ? "提前结束或重置" : "重置计时"}
          onClick={() => reset()}
        >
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
