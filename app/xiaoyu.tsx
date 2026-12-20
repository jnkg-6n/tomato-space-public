"use client";
import {
  ArrowUp,
  BookOpen,
  Check,
  ChevronRight,
  Copy,
  History,
  ListChecks,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import Image from "next/image";
import {
  createContext,
  type PointerEvent,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import portrait from "../design/xiaoyu/xiaoyu-v2.png";
import { newId } from "./study-state";
import { readAnswer } from "./xiaoyu-stream.mjs";
import "./xiaoyu.css";

const Answer = dynamic(() => import("./xiaoyu-answer.mjs"), { loading: () => <p>…</p> });

type Turn = {
  id: string;
  question: string;
  answer: string;
  stopped?: boolean;
  notice?: string;
  remaining?: number;
};
type Thread = { id: string; draft: string; turns: Turn[] };
type Mode = "学习" | "阅读" | "计划";
const suggestions = {
  学习: ["帮我安排今天的学习", "陪我读懂一段文字", "带我回顾今天的收获"],
  阅读: ["解释这段文字", "总结本章要点", "根据本章出三道复习题"],
  计划: ["帮我把目标拆成每周任务", "推荐适合我的学习资源", "帮我调整学习节奏"],
};
const icons = [ListChecks, BookOpen, Sparkles];
function preview(q: string, mode: Mode, alternate: boolean) {
  if (alternate)
    return "换一种思路，试着用一句话写下你最想弄清的问题。\n\n先写出已有的答案，再标出最没把握的地方，下一轮专注就从那里开始。";
  if (mode === "阅读" || /读|文字|解释|本章/.test(q))
    return "我们可以用三个问题来读这段文字。\n\n① 作者想说明什么？\n② 哪个例子最能支撑这个观点？\n③ 合上书，你会怎样用自己的话复述？";
  if (/回顾|总结|复盘/.test(q))
    return "今天有没有一个原本不太明白、现在可以讲清楚的知识点？\n\n可以记下它，再给明天的自己留一个问题。";
  if (mode === "计划" || /安排|任务|目标|计划/.test(q))
    return "先从一件能在今天完成的小事开始吧。\n\n第一轮 · 用 25 分钟攻克最重要的部分。\n休息 5 分钟，离开屏幕走一走。\n第二轮 · 做一道练习，或写下刚才的收获。";
  return "我在这里。你可以先写下现在最想解决的一件事，再把它拆成一个五分钟能完成的小步骤。";
}
function blank(): Thread {
  return { id: newId(), draft: "", turns: [] };
}
function useThreads(mode: Mode) {
  const [threads, set] = useState(() => [blank()]);
  const [current, ...older] = threads;
  const [pending, run] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      active.current?.abort();
      active.current = null;
    },
    [],
  );
  const [history, browse] = useState(false);
  function change(update: (t: Thread) => Thread) {
    set(([t, ...rest]) => [update(t), ...rest]);
  }
  function draft(value: string) {
    change((t) => ({ ...t, draft: value }));
  }
  function stop() {
    if (!active.current) return;
    active.current.abort();
    active.current = null;
    run(false);
    change((t) => ({
      ...t,
      turns: t.turns.map((v, i) => (i === t.turns.length - 1 ? { ...v, stopped: true } : v)),
    }));
  }
  async function send(retry = false) {
    const last = current.turns.at(-1);
    const question = retry ? last?.question : current.draft.trim();
    if (!question || question.length > 1000 || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const turn = { id: newId(), question, answer: "" };
    change((t) => ({
      ...t,
      draft: retry ? t.draft : "",
      turns: [...(retry ? t.turns.slice(0, -1) : t.turns), turn],
    }));
    run(true);
    function update(patch: Partial<Turn>) {
      if (active.current !== controller) return;
      change((t) => ({
        ...t,
        turns: t.turns.map((v) => (v.id === turn.id ? { ...v, ...patch } : v)),
      }));
    }
    const timer = setTimeout(() => controller.abort(), 60000);
    let answer = "";
    function fallback(reason: string) {
      update({
        notice: `${reason} · 本地示例`,
        answer: preview(
          turn.question,
          mode,
          retry && last?.answer === preview(turn.question, mode, false),
        ),
      });
    }
    try {
      if (process.env.NEXT_PUBLIC_NEXT_LOCAL === "1") return fallback("本机未启用 AI");
      const history = (retry ? current.turns.slice(0, -1) : current.turns)
        .filter((t) => !t.stopped && !t.notice && t.answer)
        .slice(-3)
        .map(({ question, answer }) => ({ question, answer: answer.slice(0, 1200) }));
      const response = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, question, history }),
        signal: controller.signal,
        redirect: "error",
      });
      if (!response.ok) {
        const code = (await response.json().catch(() => null))?.error;
        if (code === "site" || code === "personal")
          return fallback(
            (code === "site" ? "全站今日额度已用完" : "今日 10 次已用完") +
              "，北京时间早上 8 点重置",
          );
        if (code === "session") return fallback("登录已过期，请重新登录");
        return fallback(code === "disabled" ? "本站未启用 AI" : "AI 暂时不可用");
      }
      if (!response.body || !response.headers.get("content-type")?.startsWith("text/event-stream"))
        return fallback("未连接 AI");
      update({ remaining: Number(response.headers.get("X-AI-Remaining")) });
      await readAnswer(response.body, (part: string) => {
        answer += part;
        update({ answer });
      });
    } catch (error) {
      if (answer.trim())
        update({
          notice:
            error instanceof Error && error.message === "length" ? "已达回复长度上限" : "回复中断",
        });
      else fallback(controller.signal.aborted ? "请求超时" : "AI 暂时不可用");
    } finally {
      clearTimeout(timer);
      if (active.current === controller) {
        active.current = null;
        run(false);
      }
    }
  }
  function select(id?: string) {
    stop();
    browse(false);
    const fresh = blank();
    set((all) => {
      const chosen = all.find((t) => t.id === id) ?? fresh;
      return [chosen, ...all.filter((t) => t !== chosen && (t.turns.length || t.draft))];
    });
  }
  function remove(id: string) {
    if (!confirm("删除这段对话？删除后无法恢复。")) return;
    if (id === current.id) stop();
    const rest = threads.filter((t) => t.id !== id);
    set(rest.length ? rest : [blank()]);
  }
  return { mode, current, older, pending, history, browse, select, remove, send, stop, draft };
}

type Box = { x: number; y: number; w: number; h: number };
function bounds() {
  const v = window.visualViewport;
  const x = v?.offsetLeft ?? 0,
    y = v?.offsetTop ?? 0,
    w = v?.width ?? innerWidth,
    h = v?.height ?? innerHeight;
  return { x: x + 8, y: y + 8, w: Math.max(1, w - 16), h: Math.max(1, h - 16) };
}
function fit(b: Box) {
  const area = bounds(),
    w = Math.min(area.w, Math.max(312, b.w)),
    h = Math.min(area.h, Math.max(365, b.h));
  return {
    w,
    h,
    x: Math.max(area.x, Math.min(b.x, area.x + area.w - w)),
    y: Math.max(area.y, Math.min(b.y, area.y + area.h - h)),
  };
}
function initial() {
  const a = bounds();
  return fit({
    x: a.w < 680 ? 8 : a.x + Math.min(a.w * 0.3, (a.w - 400) / 2),
    y: a.y + Math.max(50, (a.h - 620) / 2),
    w: a.w < 680 ? a.w : 400,
    h: Math.min(620, a.h - 48),
  });
}
function useCompanion() {
  const chat = useThreads("学习");
  const [visible, show] = useState(false);
  const [box, move] = useState<Box | null>(null);
  const [large, expand] = useState(false);
  const source = useRef<HTMLButtonElement | null>(null);
  function close() {
    show(false);
    source.current?.focus({ preventScroll: true });
  }
  return { chat, visible, show, box, move, large, expand, source, close };
}
const Context = createContext<ReturnType<typeof useCompanion> | null>(null);
export function CompanionProvider({ children }: { children: ReactNode }) {
  const value = useCompanion();
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
function useWindow() {
  const value = useContext(Context);
  if (!value) throw Error("Missing companion provider");
  return value;
}
export function CompanionButton() {
  const { visible, show, source, close } = useWindow();
  return (
    <button
      type="button"
      className="xyTrigger"
      title="小屿 · 学习伙伴"
      aria-label="小屿 · 学习伙伴"
      aria-expanded={visible}
      onClick={(e) => {
        source.current = e.currentTarget;
        if (visible) close();
        else show(true);
      }}
    >
      <svg width="26" height="26" viewBox="0 0 28 28" fill="currentColor" aria-hidden="true">
        <path d="M12 5Q13.7 13 21 15Q14 16.6 12 25Q10.4 17 3 15Q10.4 12.7 12 5Z" />
        <path d="M21 2Q21.6 6.3 25.5 7.5Q21.6 8.5 21 13Q20 8.6 16.5 7.5Q20 6.3 21 2Z" />
        <circle cx="22" cy="18.3" r="1.35" />
      </svg>
    </button>
  );
}

export function CompanionWindow() {
  const state = useWindow();
  return state.visible ? <Floating {...state} /> : null;
}
function Floating({ chat, box, move, large, expand, close }: ReturnType<typeof useCompanion>) {
  const [, refresh] = useState(0);
  const [folded, fold] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; b: Box; resize: boolean } | null>(null);
  const b = large ? bounds() : box ? fit(box) : initial();
  useEffect(() => {
    const update = () => refresh((n) => n + 1);
    window.addEventListener("resize", update);
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    const id = requestAnimationFrame(() => frame.current?.focus({ preventScroll: true }));
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("resize", update);
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
    };
  }, []);
  function begin(e: PointerEvent, resize = false) {
    if (large || e.button !== 0 || !e.isPrimary || (e.target as Element).closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, b, resize };
  }
  function adjust(start: Box, x: number, y: number, resize: boolean) {
    const a = bounds();
    move(
      fit(
        resize
          ? {
              ...start,
              w: Math.min(a.x + a.w - start.x, start.w + x),
              h: Math.min(a.y + a.h - start.y, start.h + y),
            }
          : { ...start, x: start.x + x, y: start.y + y },
      ),
    );
  }
  return (
    <div
      className="xyWindow"
      role="dialog"
      aria-label="小屿对话"
      tabIndex={-1}
      ref={frame}
      data-folded={folded || undefined}
      style={{
        left: b.x,
        top: b.y,
        width: folded ? Math.min(224, b.w) : b.w,
        height: folded ? 48 : b.h,
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          if (chat.history) chat.browse(false);
          else close();
        }
        if (e.target !== frame.current || large || !e.key.startsWith("Arrow")) return;
        e.preventDefault();
        adjust(
          b,
          e.key === "ArrowRight" ? 12 : e.key === "ArrowLeft" ? -12 : 0,
          e.key === "ArrowDown" ? 12 : e.key === "ArrowUp" ? -12 : 0,
          e.shiftKey,
        );
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d?.id === e.pointerId) adjust(d.b, e.clientX - d.x, e.clientY - d.y, d.resize);
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
    >
      <div
        role="toolbar"
        aria-label="对话窗口工具"
        className="xyBar"
        onPointerDown={(e) => begin(e)}
        onDoubleClick={(e) => {
          if (!(e.target as Element).closest("button")) {
            fold(false);
            expand(false);
            move(null);
          }
        }}
        title="拖动标题栏移动，双击复位"
      >
        <Sparkles />
        小屿<span>学习伙伴</span>
        {!folded && <Tools chat={chat} />}
        <button
          type="button"
          title={folded ? "展开对话" : "最小化"}
          aria-label={folded ? "展开对话" : "最小化"}
          onClick={() => fold(!folded)}
        >
          {folded ? <Maximize2 /> : <Minus />}
        </button>
        {!folded && (
          <button
            type="button"
            title={large ? "还原窗口" : "最大化"}
            aria-label={large ? "还原窗口" : "最大化"}
            onClick={() => expand(!large)}
          >
            {large ? <Minimize2 /> : <Maximize2 />}
          </button>
        )}
        <button type="button" title="关闭" aria-label="关闭小屿" onClick={close}>
          <X />
        </button>
      </div>
      {!folded && <Conversation chat={chat} />}
      {!large && !folded && (
        <div className="xyGrip" title="拖动调整大小" onPointerDown={(e) => begin(e, true)} />
      )}
    </div>
  );
}
function Tools({ chat }: { chat: ReturnType<typeof useThreads> }) {
  return (
    <>
      <button
        type="button"
        title="本次对话记录"
        aria-label="本次对话记录"
        aria-pressed={chat.history}
        onClick={() => chat.browse(!chat.history)}
      >
        <History />
      </button>
      <button type="button" title="新建对话" aria-label="新建对话" onClick={() => chat.select()}>
        <Plus />
      </button>
    </>
  );
}
function Conversation({ chat }: { chat: ReturnType<typeof useThreads> }) {
  const { current, history, mode, pending } = chat;
  const log = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null);
  const [copied, copy] = useState("");
  const last = current.turns.at(-1);
  const stick = useRef(true);
  useEffect(() => {
    if (!history && log.current && (!last?.answer || stick.current))
      log.current.scrollTop = log.current.scrollHeight;
  }, [history, last]);
  useEffect(() => {
    if (current.id && log.current && !history) {
      stick.current = true;
      log.current.scrollTop = log.current.scrollHeight;
    }
  }, [current.id, history]);
  if (history)
    return (
      <div className="xyHistory">
        <strong>本次对话记录</strong>
        <p>仅保存在当前页面，刷新后清空。</p>
        {[current, ...chat.older].map((t) => (
          <div key={t.id}>
            <button type="button" aria-pressed={t === current} onClick={() => chat.select(t.id)}>
              {t.turns[0]?.question || t.draft || "新对话"}
            </button>
            <button type="button" aria-label="删除对话" onClick={() => chat.remove(t.id)}>
              <Trash2 />
            </button>
          </div>
        ))}
      </div>
    );
  return (
    <>
      <div
        className="xyLog"
        role="log"
        ref={log}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
        }}
      >
        {!last && (
          <div className="xyIntro">
            <div className="xyArt">
              <Image alt="身披番茄刺绣斗篷的小屿" src={portrait} unoptimized />
            </div>
            <strong>
              {mode === "学习"
                ? "你好，我是小屿"
                : mode === "阅读"
                  ? "一起读懂这本书"
                  : "一起规划学习"}
            </strong>
            <p>{mode === "学习" ? "今天，想从哪里开始？" : "选择一个话题，或写下你的问题。"}</p>
            {suggestions[mode].map((q, i) => {
              const Icon = icons[i];
              return (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    chat.draft(q);
                    input.current?.focus();
                  }}
                >
                  <Icon />
                  {q}
                  <ChevronRight />
                </button>
              );
            })}
          </div>
        )}
        {current.turns.map((t) => (
          <div key={t.id} className="xyTurn">
            <div className="xyQuestion">{t.question}</div>
            <div className="xyReply">
              <div className="xyAvatar">
                <Image src={portrait} unoptimized alt="小屿" />
              </div>
              <div>
                <strong>小屿</strong>
                {t.notice && <span> · {t.notice}</span>}
                <div className="xyAnswer">
                  {t.answer ? <Answer text={t.answer} /> : !t.stopped && "…"}
                </div>
                {t.stopped && <span>已停止</span>}
                {(!pending || last !== t) && (
                  <div className="xyOps">
                    <button
                      type="button"
                      title="复制回答"
                      aria-label="复制回答"
                      onClick={async (event) => {
                        try {
                          const rendered = event.currentTarget
                            .closest(".xyReply")
                            ?.querySelector<HTMLElement>(".xyAnswer");
                          // biome-ignore lint/performance/useDomNodeTextContent: Copy rendered paragraph breaks on explicit user action.
                          await navigator.clipboard.writeText(rendered?.innerText || t.answer);
                          copy(t.id);
                        } catch {
                          copy(`failed${t.id}`);
                        }
                      }}
                    >
                      {copied === t.id ? <Check /> : <Copy />}
                    </button>
                    {copied === `failed${t.id}` && "请手动复制"}
                    {last === t && !pending && (
                      <button type="button" onClick={() => chat.send(true)}>
                        <RotateCcw />
                        重新生成
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
      <form
        className="xyForm"
        onSubmit={(e) => {
          e.preventDefault();
          chat.send();
        }}
      >
        <textarea
          ref={input}
          aria-label="AI 消息"
          rows={2}
          placeholder="和小屿聊聊…"
          value={current.draft}
          onChange={(e) => chat.draft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              chat.send();
            }
          }}
        />
        {pending ? (
          <button
            key="stop"
            type="button"
            aria-label="停止生成"
            title="停止生成"
            onClick={chat.stop}
          >
            <Square fill="currentColor" />
          </button>
        ) : (
          <button
            key="send"
            type="submit"
            aria-label="发送"
            disabled={!current.draft.trim() || current.draft.trim().length > 1000}
          >
            <ArrowUp />
          </button>
        )}
      </form>
      <div className="xyNote">
        {current.draft.trim().length > 1000 ? (
          "请将消息缩短至 1000 字符以内"
        ) : process.env.NEXT_PUBLIC_NEXT_LOCAL === "1" ? (
          "本地示例 · 不上传消息"
        ) : (
          <>
            发送至 Cloudflare AI · 含最近至多 3 轮 ·{" "}
            {last?.remaining === undefined ? "每日 10 次" : `本次后余 ${last.remaining} 次`}
          </>
        )}
      </div>
    </>
  );
}
export function Chat({
  close,
  reading = false,
  excerpt,
}: {
  close: () => void;
  reading?: boolean;
  excerpt?: { text: string };
}) {
  const chat = useThreads(reading ? "阅读" : "计划");
  const previous = useRef<typeof excerpt>(undefined);
  useEffect(() => {
    if (excerpt && previous.current !== excerpt) {
      previous.current = excerpt;
      chat.browse(false);
      chat.draft(`请解释这段文字：\n${excerpt.text}`);
    }
  }, [excerpt, chat]);
  return (
    <div className="xySide">
      <div className="xyBar">
        <Sparkles />
        小屿 · {chat.mode}
        <Tools chat={chat} />
        <button type="button" aria-label="关闭 AI" onClick={close}>
          <X />
        </button>
      </div>
      <Conversation chat={chat} />
    </div>
  );
}
