import { Bookmark, Copy, NotebookPen, Sparkles, Trash2, Underline, X } from "lucide-react";
import { type RefObject, useEffect, useRef, useState } from "react";
import { Chat } from "./plan-editor";
import { locate, type Mark } from "./reading-state";
import { newId } from "./study-state";

const colors = { gold: "金色高亮", mint: "绿色高亮", sky: "蓝色高亮", line: "划线" } as const;
type Shade = keyof typeof colors;
type SelectionInfo = { quote: string; start: number; left: number; top: number };
function rangeOf(root: HTMLElement, mark: Mark) {
  const start = locate(root.textContent ?? "", mark);
  if (start < 0) return;
  const end = start + mark.quote.length;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = new Range();
  let offset = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const next = offset + (node.textContent?.length ?? 0);
    if (start >= offset && start < next) range.setStart(node, start - offset);
    if (end <= next) {
      range.setEnd(node, end - offset);
      return range;
    }
    offset = next;
  }
}

export function useAnnotations({
  scroll,
  page,
  ready,
  initial,
  turn,
  offset,
  save,
  unit,
}: {
  scroll: RefObject<HTMLDivElement | null>;
  page: number;
  ready: boolean;
  initial: Mark[] | undefined;
  turn: (page: number) => void;
  offset: () => number;
  save: (marks: Mark[]) => void;
  unit: string;
}) {
  const [marks, set] = useState<Mark[]>(initial ?? []);
  const [panel, open] = useState<"笔记" | "AI" | null>(null);
  const [selection, select] = useState<SelectionInfo | null>(null);
  const [jump, target] = useState<Mark | null>(null);
  const [excerpt, ask] = useState<{ text: string }>();
  const [message, notify] = useState("");
  useEffect(() => {
    if (!message) return;
    const timeout = window.setTimeout(() => notify(""), 3200);
    return () => window.clearTimeout(timeout);
  }, [message]);
  const focus = useRef<HTMLTextAreaElement>(null);
  function change(next: Mark[]) {
    set(next);
    save(next);
  }
  useEffect(() => {
    const view = scroll.current;
    function capture() {
      const root = view?.querySelector(".readPaper");
      const sel = window.getSelection();
      if (
        !root ||
        !sel?.rangeCount ||
        sel.isCollapsed ||
        !root.contains(sel.anchorNode) ||
        !root.contains(sel.focusNode)
      ) {
        select(null);
        return;
      }
      const range = sel.getRangeAt(0);
      const quote = range.toString();
      if (!quote.trim()) {
        select(null);
        return;
      }
      const before = range.cloneRange();
      before.selectNodeContents(root);
      before.setEnd(range.startContainer, range.startOffset);
      const box = range.getBoundingClientRect();
      select({
        quote,
        start: before.toString().length,
        left: Math.max(145, Math.min(innerWidth - 145, box.left + box.width / 2)),
        top: box.top > 110 ? box.top - 54 : Math.min(innerHeight - 100, box.bottom + 8),
      });
    }
    function clear() {
      select(null);
    }
    document.addEventListener("selectionchange", capture);
    view?.addEventListener("scroll", clear);
    return () => {
      document.removeEventListener("selectionchange", capture);
      view?.removeEventListener("scroll", clear);
    };
  }, [scroll]);
  useEffect(() => {
    const root = scroll.current?.querySelector<HTMLElement>(".readPaper");
    if (!root || !ready || !CSS.highlights) return;
    const groups = new Map<string, Highlight>();
    for (const mark of marks) {
      if (mark.page !== page || !mark.quote) continue;
      const range = rangeOf(root, mark);
      if (!range) continue;
      const key = `reader-${mark.color}`;
      const group = groups.get(key) ?? new Highlight();
      group.add(range);
      groups.set(key, group);
    }
    for (const [key, group] of groups) CSS.highlights.set(key, group);
    return () => {
      for (const key of groups.keys()) CSS.highlights.delete(key);
    };
  }, [marks, page, ready, scroll]);
  useEffect(() => {
    const view = scroll.current;
    const root = view?.querySelector<HTMLElement>(".readPaper");
    if (!jump || jump.page !== page || !ready || !view || !root) return;
    const range = rangeOf(root, jump);
    if (range) {
      const rect = range.getBoundingClientRect();
      view.scrollTop += rect.top - view.getBoundingClientRect().top - view.clientHeight / 3;
    } else {
      view.scrollTop = jump.offset * (view.scrollHeight - view.clientHeight);
      if (jump.quote) notify("原文已变化，已回到上次记录的位置。");
    }
    target(null);
  }, [jump, ready, page, scroll]);
  function visit(m: Mark) {
    notify("");
    turn(m.page);
    target(m);
    if (matchMedia("(max-width:760px)").matches) open(null);
  }
  function clearSelection() {
    window.getSelection()?.removeAllRanges();
    select(null);
  }
  function add(color: Shade, note = false, bookmark = false) {
    const quote = bookmark ? "" : (selection?.quote ?? "");
    const start = bookmark ? 0 : (selection?.start ?? 0);
    const existing = quote
      ? marks.find((m) => m.start === start && m.quote === quote && m.page === page)
      : undefined;
    const mark = {
      id: existing?.id ?? newId(),
      page,
      offset: offset(),
      quote,
      start,
      color,
      note: existing?.note ?? "",
    };
    change([mark, ...marks.filter((m) => m.id !== mark.id)]);
    clearSelection();
    notify("");
    if (note) {
      open("笔记");
      requestAnimationFrame(() => focus.current?.focus());
    }
  }
  const toolbar = (
    <>
      <button
        type="button"
        aria-label="添加书签"
        title="添加书签"
        onClick={() => add("gold", true, true)}
      >
        <Bookmark />
      </button>
      <button
        type="button"
        aria-pressed={panel === "笔记"}
        onClick={() => open(panel === "笔记" ? null : "笔记")}
      >
        <NotebookPen />
        笔记
      </button>
      <button
        type="button"
        aria-pressed={panel === "AI"}
        onClick={() => open(panel === "AI" ? null : "AI")}
      >
        <Sparkles />
        AI
      </button>
    </>
  );
  const side = (
    <>
      {selection && (
        <div
          className="markTools"
          style={{ left: selection.left, top: selection.top }}
          onPointerDown={(e) => e.preventDefault()}
        >
          {(Object.keys(colors) as Shade[]).map((color) => (
            <button
              key={color}
              type="button"
              title={colors[color]}
              aria-label={colors[color]}
              onClick={() => add(color)}
            >
              {color === "line" ? <Underline /> : <span data-ink={color} />}
            </button>
          ))}
          <button
            type="button"
            title="复制摘录"
            aria-label="复制摘录"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(selection.quote);
                clearSelection();
                notify("摘录已复制");
              } catch {
                notify("无法访问剪贴板，请使用系统复制功能");
              }
            }}
          >
            <Copy />
          </button>
          <button type="button" onClick={() => add("gold", true)}>
            写笔记
          </button>
          <button
            type="button"
            onClick={() => {
              ask({ text: selection.quote });
              open("AI");
              clearSelection();
            }}
          >
            问 AI
          </button>
        </div>
      )}
      {message && (
        <button type="button" className="noteMessage" onClick={() => notify("")}>
          {message}
          <X />
        </button>
      )}
      <div hidden={panel !== "笔记"} className="readSide notebook">
        <div className="noteHead">
          笔记与书签 · {marks.length}
          <button type="button" aria-label="关闭笔记" onClick={() => open(null)}>
            <X />
          </button>
        </div>
        {!marks.length && <p>选中正文即可高亮、划线或写笔记。点击顶部书签，可以记录当前位置。</p>}
        {marks.map((m, i) => (
          <div className="noteEntry" key={m.id}>
            <div className="noteHead">
              <button type="button" onClick={() => visit(m)}>
                <span data-ink={m.color} />
                {m.quote ? "摘录" : "书签"} · 第 {m.page + 1} {unit}
              </button>
              <button
                type="button"
                aria-label="删除批注"
                onClick={() => {
                  if (!m.note || confirm("删除这条笔记及其标记？"))
                    change(marks.filter((item) => item.id !== m.id));
                }}
              >
                <Trash2 />
              </button>
            </div>
            {m.quote && (
              <button className="quoteText" type="button" onClick={() => visit(m)}>
                {m.quote}
              </button>
            )}
            <textarea
              ref={!i ? focus : null}
              aria-label={`笔记 ${i + 1}`}
              placeholder="写下想法，自动保存…"
              rows={2}
              value={m.note}
              onChange={(e) =>
                change(
                  marks.map((item) =>
                    item.id === m.id ? { ...item, note: e.target.value } : item,
                  ),
                )
              }
            />
          </div>
        ))}
      </div>
      <div className="readSide" hidden={panel !== "AI"}>
        <Chat reading excerpt={excerpt} close={() => open(null)} />
      </div>
    </>
  );
  return { toolbar, side };
}
