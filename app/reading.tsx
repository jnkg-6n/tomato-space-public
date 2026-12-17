import { ArrowLeft, BookOpen, FilePlus2, Heart, Import, Search, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  type Book,
  type Content,
  importBook,
  library,
  makeBook,
  migrateExcerpt,
  storeBook,
} from "./books";
import { Reader } from "./reader";
import { useStudy } from "./study";
import "./reading.css";

export default function Reading({ close }: { close: () => void }) {
  const { s } = useStudy();
  const [books, set] = useState<Book[]>([]);
  const [active, open] = useState<{ book: Book; content: Content } | null>(null);
  const [draft, edit] = useState<{ book: Book; text: string } | null>(null);
  const [filter, choose] = useState("全部书籍");
  const [query, search] = useState("");
  const [error, warn] = useState("");
  const [busy, wait] = useState(true);
  const file = useRef<HTMLInputElement>(null);
  const legacy = useRef(s.book);
  useEffect(() => {
    async function load() {
      const db = await library();
      await migrateExcerpt(legacy.current);
      set(await db.getAll("books"));
    }
    load()
      .catch(() => warn("无法读取本机书架，请检查浏览器存储权限。"))
      .finally(() => wait(false));
  }, []);
  useEffect(() => {
    if (!draft) return;
    const dialog = document.querySelector("dialog:has(.writing)");
    function cancel(e: Event) {
      e.preventDefault();
      e.stopPropagation();
      if (confirm("放弃未保存的文档修改？")) edit(null);
    }
    dialog?.addEventListener("cancel", cancel);
    return () => dialog?.removeEventListener("cancel", cancel);
  }, [draft]);
  function replace(book: Book) {
    set((old) => [book, ...old.filter((b) => b.id !== book.id)]);
  }
  async function read(book: Book) {
    try {
      const content = await (await library()).get("files", book.id);
      if (!content) throw Error();
      warn("");
      open({ book, content });
    } catch {
      warn("未能打开文件，请重新导入。");
    }
  }
  async function upload(files: File[]) {
    wait(true);
    warn("");
    choose("全部书籍");
    search("");
    const errors = [];
    for (const item of files) {
      try {
        replace(await importBook(item));
      } catch (e) {
        errors.push(
          `${item.name} 导入失败：${e instanceof Error ? e.message : "请检查文件与存储空间"}`,
        );
      }
    }
    warn(errors.join("；"));
    wait(false);
  }
  if (draft)
    return (
      <div className="library writing">
        <div className="readBar">
          <button
            type="button"
            onClick={() => {
              if (confirm("放弃未保存的文档修改？")) edit(null);
            }}
          >
            <ArrowLeft />
            取消
          </button>
          <input
            aria-label="文档名称"
            placeholder="未命名文档"
            value={draft.book.title}
            onChange={(e) => edit({ ...draft, book: { ...draft.book, title: e.target.value } })}
          />
          <button
            type="button"
            disabled={busy || !draft.text.trim()}
            onClick={async () => {
              wait(true);
              try {
                const book = { ...draft.book, title: draft.book.title.trim() || "未命名文档" };
                await storeBook(book, draft.text);
                replace(book);
                open({ book, content: draft.text });
                edit(null);
                warn("");
              } catch {
                warn("文档未保存，请检查存储空间。");
              } finally {
                wait(false);
              }
            }}
          >
            保存
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        <textarea
          aria-label="文档正文"
          placeholder="用 Markdown 写下第一段文字…"
          value={draft.text}
          onChange={(e) => edit({ ...draft, text: e.target.value })}
        />
      </div>
    );
  if (active)
    return (
      <div className="library">
        <Reader
          {...active}
          back={(book) => {
            replace(book);
            open(null);
          }}
          edit={(book, text) => {
            open({ book, content: text });
            edit({ book, text });
          }}
        />
      </div>
    );
  const recent = books
    .filter((b) => b.recent && b.progress < 100)
    .sort((a, b) => b.recent - a.recent)[0];
  const visible = books
    .filter(
      (b) =>
        b.title.toLowerCase().includes(query.trim().toLowerCase()) &&
        (filter === "全部书籍" ||
          (filter === "我的收藏"
            ? b.favorite
            : filter === "已读完"
              ? b.progress === 100
              : !!b.recent)),
    )
    .sort((a, b) => b.recent - a.recent);
  return (
    <div className="library">
      <div className="shelf">
        <div className="shelfHead">
          <span>READING ROOM</span>
          <button type="button" aria-label="关闭" onClick={close}>
            <X />
          </button>
        </div>
        <div className="shelfTools">
          <h2>听雨书斋</h2>
          <input
            ref={file}
            type="file"
            hidden
            multiple
            accept=".pdf,.epub,.txt,.md,.markdown"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (files.length) void upload(files);
            }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              warn("");
              edit({ book: makeBook("", "MD"), text: "" });
            }}
          >
            <FilePlus2 />
            新建文档
          </button>
          <button
            className="importBook"
            type="button"
            disabled={busy}
            onClick={() => file.current?.click()}
          >
            <Import />
            导入书籍
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        {recent && (
          <button type="button" className="continueBook" onClick={() => read(recent)}>
            <BookOpen />
            继续阅读<strong>{recent.title}</strong>
            <progress max={100} value={recent.progress} />
            {recent.progress}%
          </button>
        )}
        <div className="shelfTabs">
          {["全部书籍", "最近阅读", "我的收藏", "已读完"].map((f) => (
            <button type="button" key={f} aria-pressed={filter === f} onClick={() => choose(f)}>
              {f}
            </button>
          ))}
          <div>
            <Search />
            <input
              aria-label="搜索书名"
              placeholder="搜索书名"
              type="search"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </div>
        </div>
        {busy && <p role="status">正在整理书架…</p>}
        {!busy && !visible.length && (
          <div className="emptyShelf">
            <BookOpen />
            <h3>{books.length ? "没有匹配的书籍" : "从第一本书开始"}</h3>
            {!books.length && (
              <>
                <p>支持 PDF、EPUB、TXT 和 Markdown，文件保存在当前浏览器。</p>
                <button type="button" onClick={() => file.current?.click()}>
                  选择本地文件
                </button>
              </>
            )}
          </div>
        )}
        <div className="bookGrid">
          {visible.map((book) => (
            <div className="bookItem" key={book.id}>
              <button
                type="button"
                className="cover"
                data-format={book.format}
                onClick={() => read(book)}
              >
                <span>{book.format}</span>
                <strong>{book.title}</strong>
                <BookOpen />
              </button>
              <div>
                <span>
                  {book.progress === 100 ? "已读完" : book.recent ? `${book.progress}%` : "未读"}
                </span>
                <button
                  type="button"
                  aria-label={`收藏 ${book.title}`}
                  aria-pressed={book.favorite}
                  onClick={async () => {
                    const changed = { ...book, favorite: !book.favorite };
                    try {
                      await (await library()).put("books", changed);
                      replace(changed);
                    } catch {
                      warn("收藏保存失败");
                    }
                  }}
                >
                  <Heart />
                </button>
                <button
                  type="button"
                  aria-label={`删除 ${book.title}`}
                  onClick={async () => {
                    if (!confirm(`从本机删除《${book.title}》及其阅读进度、书签和笔记？`)) return;
                    try {
                      await storeBook(book);
                      set((old) => old.filter((b) => b.id !== book.id));
                    } catch {
                      warn("删除失败，请重试");
                    }
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
