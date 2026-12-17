import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronDown,
  Coffee,
  Eye,
  Image as Landscape,
  Leaf,
  List,
  Moon,
  PencilLine,
  Plus,
  Sparkles,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useStudy } from "./study";
import { newId, type Plan, savePlan, scenes, switchScene } from "./study-state";
import "./plan-editor.css";

const fields = [
  ["goal", "目标", "写下这个计划最终要达成的结果，越具体越好。"],
  ["description", "计划说明", "说明整体安排、时间节奏和重要节点。"],
  ["guidance", "学习指导", "分阶段写下学什么、怎么学、参考资源和完成标准。"],
] as const;
const chapters = [...fields.map((f) => f[1]), "任务安排"];
const narrow = () => matchMedia("(max-width: 900px)").matches;
const tones = [
  { name: "暗色", icon: Moon },
  { name: "亮色", icon: Sun },
  { name: "卡其", icon: Coffee },
  { name: "抹茶", icon: Leaf },
];

export function Chat({
  close,
  reading = false,
  excerpt,
}: {
  close: () => void;
  reading?: boolean;
  excerpt?: { text: string };
}) {
  const prompts = reading
    ? ["解释这段文字", "总结本章要点", "根据本章出三道复习题"]
    : ["帮我把目标拆成每周任务", "推荐适合我的学习资源"];
  const [text, setText] = useState("");
  const [messages, setMessages] = useState<{ id: string; text: string }[]>([]);
  useEffect(() => {
    if (excerpt) setText(`请解释这段文字：\n${excerpt.text}`);
  }, [excerpt]);
  const log = useRef<HTMLDivElement>(null);
  return (
    <div className="planChat">
      <div className="chatHeading">
        <Sparkles />
        AI 助手
        <button type="button" aria-label="关闭 AI" onClick={close}>
          <X />
        </button>
      </div>
      <div ref={log} className="chatLog" role="log">
        {!messages.length && (
          <div className="chatIntro">
            <Sparkles />
            <strong>{reading ? "一起读懂这本书" : "一起规划学习"}</strong>
            <p>可以先写下你的问题，或选择一个话题。</p>
            {prompts.map((q) => (
              <button key={q} type="button" onClick={() => setText(q)}>
                {q}
              </button>
            ))}
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className="bubble">
            {m.text}
          </div>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          setMessages([...messages, { id: newId(), text: text.trim() }]);
          setText("");
          requestAnimationFrame(() => {
            if (log.current) log.current.scrollTop = log.current.scrollHeight;
          });
        }}
      >
        <textarea
          rows={2}
          aria-label="AI 消息"
          placeholder="输入你的问题…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <div>
          预览 · 仅本次显示，AI 尚未接入
          <button type="submit" disabled={!text.trim()} aria-label="发送">
            <ArrowUp />
          </button>
        </div>
      </form>
    </div>
  );
}

export function PlanEditor({ initial, back }: { initial: Plan; back: (id?: string) => void }) {
  const { s, update } = useStudy();
  const [draft, set] = useState(initial);
  const [tone, setTone] = useState("");
  const menu = useRef<HTMLDivElement>(null);
  const BackgroundIcon = tones.find((item) => item.name === tone)?.icon ?? Landscape;
  const [edit, editing] = useState(true);
  const [toc, outline] = useState(() => !narrow());
  const [ai, chat] = useState(() => !narrow());
  const root = useRef<HTMLDivElement>(null);
  const { steps } = draft;
  const existing = s.plans.some((p) => p.id === initial.id);
  function leave() {
    if (initial === draft || window.confirm("放弃未保存的更改，返回计划列表？")) back();
  }
  useEffect(() => {
    const query = matchMedia("(max-width: 900px)");
    const resize = () => {
      if (query.matches) {
        outline(false);
        chat(false);
      }
    };
    query.addEventListener("change", resize);
    root.current?.querySelector<HTMLInputElement>(".planTitle")?.focus();
    return () => query.removeEventListener("change", resize);
  }, []);
  useEffect(() => {
    const dialog = root.current?.closest("dialog");
    function cancel(e: Event) {
      e.preventDefault();
      e.stopPropagation();
      if (narrow() && (ai || toc)) {
        chat(false);
        outline(false);
      } else leave();
    }
    dialog?.addEventListener("cancel", cancel);
    return () => dialog?.removeEventListener("cancel", cancel);
  });
  function move(i: number, j: number) {
    const next = steps.slice();
    next.splice(j, 0, ...next.splice(i, 1));
    set({ ...draft, steps: next });
  }
  function add() {
    set({ ...draft, steps: [...steps, { id: newId(), name: "", done: false }] });
    requestAnimationFrame(() =>
      root.current?.querySelector<HTMLInputElement>(".line:last-of-type input")?.focus(),
    );
  }
  function save() {
    const next = {
      ...draft,
      name: draft.name.trim() || "未命名计划",
      steps: steps.filter((t) => t.name.trim()).map((t) => ({ ...t, name: t.name.trim() })),
    };
    if (next.steps.length !== steps.length && !confirm("空白任务不会保存，继续吗？")) return;
    update(savePlan(s, next));
    back(next.id);
  }
  return (
    <div
      ref={root}
      className="planStudio"
      data-new={!existing || undefined}
      data-tone={tone || undefined}
      data-dirty={initial !== draft || undefined}
    >
      {!existing && (
        <div className="planBackground" popover="auto" id="plan-background" ref={menu}>
          场景
          <div>
            {scenes.map((scene) => (
              <button
                key={scene.id}
                type="button"
                aria-pressed={!tone && scene.id === s.scene}
                style={{
                  backgroundImage: `linear-gradient(transparent 40%, #081321da), url(/previews/${scene.id}.webp)`,
                }}
                onClick={() => {
                  update(switchScene(s, scene.id));
                  setTone("");
                  menu.current?.hidePopover();
                }}
              >
                {scene.name}
              </button>
            ))}
          </div>
          纯色
          <div>
            {tones.map(({ name, icon: Icon }) => (
              <button
                key={name}
                data-tone={name}
                type="button"
                aria-pressed={tone === name}
                onClick={() => {
                  setTone(name);
                  menu.current?.hidePopover();
                }}
              >
                <Icon />
                {name}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="studioBar">
        <button type="button" aria-label="返回计划列表" onClick={leave}>
          <ArrowLeft />
          <span>计划列表</span>
        </button>
        <div>
          {!existing && (
            <button
              type="button"
              className="backgroundToggle"
              aria-label="选择背景"
              popoverTarget="plan-background"
            >
              <BackgroundIcon />
              {tone || "背景"}
              <ChevronDown />
            </button>
          )}
          <button
            type="button"
            aria-pressed={toc}
            onClick={() => {
              outline(!toc);
              if (narrow()) chat(false);
            }}
          >
            <List />
            目录
          </button>
          <button
            type="button"
            aria-pressed={ai}
            onClick={() => {
              chat(!ai);
              if (narrow()) outline(false);
            }}
          >
            <Sparkles />
            AI
          </button>
          <button type="button" aria-pressed={edit} onClick={() => editing(!edit)}>
            {edit ? <PencilLine /> : <Eye />}
            {edit ? "编辑模式" : "预览模式"}
          </button>
        </div>
        <button type="button" className="save" onClick={save}>
          保存
        </button>
      </div>
      <div className="studioBody">
        <div className="chapterRail" hidden={!toc}>
          <div>
            目录
            <button type="button" aria-label="关闭目录" onClick={() => outline(false)}>
              <X />
            </button>
          </div>
          {chapters.map((label, i) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                root.current?.querySelectorAll(".chapter")[i].scrollIntoView({ block: "start" });
                if (narrow()) outline(false);
              }}
            >
              <span>0{i + 1}</span>
              {label}
            </button>
          ))}
        </div>
        <div className="paper">
          <div>
            {edit ? (
              <input
                className="planTitle"
                aria-label="计划名称"
                maxLength={60}
                placeholder="未命名计划"
                value={draft.name}
                onChange={(e) => set({ ...draft, name: e.target.value })}
              />
            ) : (
              <div className="planTitle">{draft.name || "未命名计划"}</div>
            )}
            {fields.map(([key, title, hint]) => (
              <div className="chapter" key={key}>
                <h3>{title}</h3>
                {edit ? (
                  <textarea
                    rows={1}
                    aria-label={key === "goal" ? "学习目标" : title}
                    value={draft[key] ?? ""}
                    placeholder={hint}
                    onChange={(e) => set({ ...draft, [key]: e.target.value })}
                  />
                ) : (
                  <p>{draft[key] || "暂未填写"}</p>
                )}
              </div>
            ))}
            <div className="chapter">
              <h3>
                任务安排
                <span>
                  {steps.filter((t) => t.done).length} / {steps.length}
                </span>
              </h3>
              {steps.map((t, i) => (
                <div key={t.id} className="line">
                  <button
                    type="button"
                    aria-label={`完成子任务 ${i + 1}`}
                    disabled={!edit}
                    aria-pressed={t.done}
                    onClick={() =>
                      set({
                        ...draft,
                        steps: steps.map((v) => (v.id === t.id ? { ...v, done: !v.done } : v)),
                      })
                    }
                  >
                    {t.done && <Check />}
                  </button>
                  {edit ? (
                    <>
                      <input
                        aria-label={`子任务 ${i + 1}`}
                        maxLength={80}
                        placeholder="写下具体任务"
                        value={t.name}
                        onChange={(e) =>
                          set({
                            ...draft,
                            steps: steps.map((v) =>
                              v.id === t.id ? { ...v, name: e.target.value } : v,
                            ),
                          })
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.nativeEvent.isComposing) add();
                        }}
                      />
                      <button
                        type="button"
                        disabled={!i}
                        aria-label={`上移子任务 ${i + 1}`}
                        onClick={() => move(i, i - 1)}
                      >
                        <ArrowUp />
                      </button>
                      <button
                        type="button"
                        disabled={i === steps.length - 1}
                        aria-label={`下移子任务 ${i + 1}`}
                        onClick={() => move(i, i + 1)}
                      >
                        <ArrowDown />
                      </button>
                      <button
                        type="button"
                        aria-label={`移除子任务 ${i + 1}`}
                        onClick={() => set({ ...draft, steps: steps.filter((v) => v.id !== t.id) })}
                      >
                        <X />
                      </button>
                    </>
                  ) : (
                    <span>{t.name}</span>
                  )}
                </div>
              ))}
              {edit ? (
                <button type="button" onClick={add}>
                  <Plus />
                  添加子任务
                </button>
              ) : (
                !steps.length && <p>暂无任务</p>
              )}
            </div>
            {existing && edit && (
              <button
                type="button"
                className="removePlan"
                onClick={() => {
                  if (confirm("删除此计划及其进度？已加入今日的任务将保留。")) {
                    update({ plans: s.plans.filter((p) => p.id !== draft.id) });
                    back();
                  }
                }}
              >
                <Trash2 />
                删除计划
              </button>
            )}
          </div>
        </div>
        <div className="chatRail" hidden={!ai}>
          <Chat close={() => chat(false)} />
        </div>
      </div>
    </div>
  );
}
