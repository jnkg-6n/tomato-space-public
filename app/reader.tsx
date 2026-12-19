import { ArrowLeft, ChevronLeft, ChevronRight, PencilLine } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import { useAnnotations } from "./annotations";
import { type Book, type Content, library, pdfDocument } from "./books";
import { storage } from "./cloud";
import { recordBook } from "./footprint-state";
import { position } from "./reading-state";

function Pdf({ file, page, ready }: { file: Blob; page: number; ready: () => void }) {
  const layer = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [doc, setDoc] = useState<Awaited<ReturnType<typeof pdfDocument>>>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    let active = true;
    const promise = pdfDocument(file);
    promise.then(
      (pdf) => {
        if (active) setDoc(pdf);
      },
      () => fail(true),
    );
    return () => {
      active = false;
      void promise.then(
        (pdf) => pdf.loadingTask.destroy(),
        () => {},
      );
    };
  }, [file]);
  useEffect(() => {
    if (!doc) return;
    fail(false);
    let active = true;
    let cancel = () => {};
    async function paint() {
      const sheet = await doc?.getPage(page + 1);
      const node = canvas.current;
      if (!sheet || !node || !active) return;
      const base = sheet.getViewport({ scale: 1 });
      const viewport = sheet.getViewport({
        scale: Math.min(1800 / base.width, 3200 / base.height),
      });
      node.width = viewport.width;
      node.height = viewport.height;
      const job = sheet.render({ canvas: node, viewport });
      cancel = () => job.cancel();
      await job.promise;
      const text = layer.current;
      if (!active || !text) return;
      text.replaceChildren();
      const fit = () => {
        text.style.transform = `scale(${node.clientWidth / viewport.width})`;
      };
      const observer = new ResizeObserver(fit);
      observer.observe(node);
      cancel = () => observer.disconnect();
      try {
        const { TextLayer } = await import("pdfjs-dist");
        if (!active) return;
        text.style.setProperty("--total-scale-factor", String(viewport.scale));
        const overlay = new TextLayer({
          textContentSource: sheet.streamTextContent(),
          container: text,
          viewport,
        });
        cancel = () => {
          observer.disconnect();
          overlay.cancel();
        };
        await overlay.render();
        fit();
      } catch {
        if (active) text.replaceChildren();
      }
      if (active) ready();
    }
    paint().catch(() => {
      if (active) fail(true);
    });
    return () => {
      active = false;
      cancel();
    };
  }, [doc, page, ready]);
  return (
    <>
      {failed && <p role="alert">无法显示此页，请检查 PDF 文件。</p>}
      <div className="pageImage">
        <canvas hidden={failed} ref={canvas} aria-label={`第 ${page + 1} 页`} />
        <div className="pdfWords" ref={layer} />
      </div>
    </>
  );
}
export function Reader({
  book,
  content,
  back,
  edit,
}: {
  book: Book;
  content: Content;
  back: (b: Book) => void;
  edit: (b: Book, text: string) => void;
}) {
  const [page, go] = useState(book.page);
  const [progress, show] = useState(book.progress);
  const current = useRef({ ...book, recent: Date.now() });
  const scroll = useRef<HTMLDivElement>(null);
  const [error, warn] = useState(false);
  const [ready, setReady] = useState(!(content instanceof Blob));
  const [historyError, warnHistory] = useState(false);
  useEffect(() => {
    if (!ready) return;
    try {
      recordBook(storage(), { id: book.id, title: book.title, progress }, Date.now());
      warnHistory(false);
    } catch {
      warnHistory(true);
    }
  }, [ready, book.id, book.title, progress]);
  const [pdfReady] = useState(() => () => setReady(true));
  const [size, font] = useState(19);
  const timer = useRef<number>(0);
  const [save] = useState(() => () => {
    clearTimeout(timer.current);
    const snapshot = current.current;
    void library()
      .then((db) => db.put("books", snapshot))
      .catch(() => warn(true));
  });
  useEffect(() => {
    window.addEventListener("pagehide", save);
    return () => {
      window.removeEventListener("pagehide", save);
      save();
    };
  }, [save]);
  useEffect(() => {
    const view = scroll.current;
    if (!view || !ready) return;
    view.scrollTop = current.current.offset * (view.scrollHeight - view.clientHeight);
    save();
  }, [ready, save]);
  function turn(next: number) {
    if (next < 0 || next >= book.pages || page === next) return;
    if (content instanceof Blob) setReady(false);
    current.current = { ...current.current, ...position(next, book.pages, 0) };
    show(current.current.progress);
    if (scroll.current) scroll.current.scrollTop = 0;
    go(next);
    save();
  }
  function update(offset: number) {
    current.current = { ...current.current, ...position(page, book.pages, offset) };
    show(current.current.progress);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(save, 300);
  }
  const unit = book.format === "EPUB" ? "章" : "页";
  const { toolbar, side } = useAnnotations({
    scroll,
    page,
    ready,
    initial: book.marks,
    turn,
    unit,
    offset: () => current.current.offset,
    save: (marks) => {
      current.current = { ...current.current, marks };
      save();
    },
  });
  return (
    <div className="reader">
      {historyError && <p role="alert">阅读足迹未保存，请检查本地存储。</p>}
      <div className="readBar">
        <button
          type="button"
          onClick={() => {
            save();
            back(current.current);
          }}
        >
          <ArrowLeft />
          书架
        </button>
        <strong>{book.title}</strong>
        {toolbar}
        {typeof content === "string" && (
          <button
            type="button"
            aria-label="编辑文档"
            onClick={() => {
              save();
              edit(current.current, content);
            }}
          >
            <PencilLine />
          </button>
        )}
        <button type="button" disabled={size <= 13} onClick={() => font(size - 2)}>
          A−
        </button>
        <button type="button" disabled={size >= 31} onClick={() => font(size + 2)}>
          A+
        </button>
      </div>
      <div className="readBody">
        <div
          className="readScroll"
          ref={scroll}
          onScroll={(e) => {
            const view = e.currentTarget;
            const max = view.scrollHeight - view.clientHeight;
            if (ready && max > 0)
              update(
                Math.max(0, Math.min(1, view.scrollTop >= max - 1 ? 1 : view.scrollTop / max)),
              );
          }}
        >
          <div className="readPaper" style={{ fontSize: size, maxWidth: size * 44 }}>
            {!ready && <p>正在排版…</p>}
            {content instanceof Blob ? (
              <Pdf file={content} page={page} ready={pdfReady} />
            ) : book.format === "MD" && typeof content === "string" ? (
              <Markdown skipHtml disallowedElements={["img", "a"]} unwrapDisallowed>
                {content}
              </Markdown>
            ) : (
              <div className="plainText">
                {typeof content === "string" ? content : content[page]}
              </div>
            )}
          </div>
        </div>
        {side}
      </div>
      <div className="readBar readFoot">
        {error && <span role="alert">进度或笔记保存失败</span>}
        {book.pages > 1 && (
          <button
            type="button"
            aria-label={`上一${unit}`}
            disabled={!page}
            onClick={() => turn(page - 1)}
          >
            <ChevronLeft />
          </button>
        )}
        {book.pages > 1 && (
          <select
            aria-label="跳转章节或页码"
            value={page}
            onChange={(e) => turn(Number(e.target.value))}
          >
            {Array.from({ length: book.pages }, (_, i) => i).map((i) => (
              <option key={`page-${i + 1}`} value={i}>
                {i + 1} / {book.pages} {unit}
              </option>
            ))}
          </select>
        )}
        <progress max={100} value={progress} />
        <span>{progress}%</span>
        {page + 1 < book.pages ? (
          <button type="button" aria-label={`下一${unit}`} onClick={() => turn(page + 1)}>
            <ChevronRight />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              const node = scroll.current;
              if (node) node.scrollTop = node.scrollHeight;
              update(1);
              save();
            }}
          >
            读完
          </button>
        )}
      </div>
    </div>
  );
}
