import { type DBSchema, openDB } from "idb";
import { scopeKey } from "./cloud";
import { decodeText, type Mark } from "./reading-state";
import { newId } from "./study-state";

export type Book = {
  id: string;
  title: string;
  format: "PDF" | "EPUB" | "TXT" | "MD";
  page: number;
  pages: number;
  offset: number;
  progress: number;
  recent: number;
  favorite: boolean;
  marks?: Mark[];
};
export type Content = Blob | string | string[];
interface Library extends DBSchema {
  books: { key: string; value: Book };
  files: { key: string; value: Content };
}
function connect() {
  return openDB<Library>(scopeKey("tomato-reading"), 1, {
    upgrade(db) {
      db.createObjectStore("books", { keyPath: "id" });
      db.createObjectStore("files");
    },
  });
}
let connection: ReturnType<typeof connect> | undefined;
export const library = () => (connection ??= connect());
export function makeBook(title: string, format: Book["format"]): Book {
  return {
    id: newId(),
    title,
    format,
    page: 0,
    pages: 1,
    offset: 0,
    progress: 0,
    recent: 0,
    favorite: false,
  };
}
// Keep the original snapshot intact, but never re-import a deleted excerpt.
export async function migrateExcerpt(text: string) {
  if (!text) return;
  const db = await library();
  const tx = db.transaction(["books", "files"], "readwrite");
  const files = tx.objectStore("files");
  if (!(await files.getKey("excerpt-migrated"))) {
    if (!(await files.getKey("legacy"))) {
      await tx.objectStore("books").put({ ...makeBook("阅读摘录", "TXT"), id: "legacy" });
      await files.put(text, "legacy");
    }
    await files.put("yes", "excerpt-migrated");
  }
  await tx.done;
}
export async function storeBook(book: Book, content?: Content) {
  const db = await library();
  const tx = db.transaction(["books", "files"], "readwrite");
  if (content === undefined) {
    await Promise.all([
      tx.objectStore("books").delete(book.id),
      tx.objectStore("files").delete(book.id),
      tx.done,
    ]);
  } else {
    await Promise.all([
      tx.objectStore("books").put(book),
      tx.objectStore("files").put(content, book.id),
      tx.done,
    ]);
  }
}
export async function pdfDocument(blob: Blob) {
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = "/pdf-worker.mjs";
  const task = pdf.getDocument({ data: await blob.arrayBuffer() });
  try {
    return await task.promise;
  } catch (error) {
    await task.destroy();
    throw error;
  }
}

async function epub(file: File) {
  const { unzip, strFromU8 } = await import("fflate");
  let size = 0;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const files = await new Promise<Record<string, Uint8Array>>((resolve, reject) => {
    unzip(
      bytes,
      {
        filter: (entry) => {
          if (!/\.(xml|opf|xhtml|html|htm)$/i.test(entry.name)) return false;
          size += entry.originalSize;
          return size <= 64 * 1024 * 1024;
        },
      },
      (error, data) => (error ? reject(error) : resolve(data)),
    );
  });
  if (size > 64 * 1024 * 1024) throw Error("EPUB 正文过大");
  function xml(path: string) {
    const data = files[path];
    if (!data) throw Error("EPUB 文件不完整");
    const doc = new DOMParser().parseFromString(strFromU8(data), "application/xml");
    if (doc.querySelector("parsererror")) throw Error("EPUB 章节格式异常");
    return doc;
  }
  const path = xml("META-INF/container.xml").querySelector("rootfile")?.getAttribute("full-path");
  if (!path) throw Error("缺少 EPUB 目录");
  const manifest = xml(path);
  const items = new Map(
    Array.from(manifest.querySelectorAll("manifest item"), (item) => [
      item.id,
      item.getAttribute("href"),
    ]),
  );
  const sections: string[] = [];
  for (const ref of manifest.querySelectorAll("spine itemref")) {
    const href = items.get(ref.getAttribute("idref") ?? "");
    if (!href) continue;
    const url = new URL(href, new URL(path, "https://book.local/"));
    const chapter = xml(decodeURIComponent(url.pathname.slice(1)));
    const body = chapter.querySelector("body");
    if (!body) continue;
    for (const node of body.querySelectorAll("script,style,svg")) node.remove();
    for (const node of body.querySelectorAll("p,div,li,h1,h2,h3,h4,h5,br,blockquote,tr"))
      node.after("\n");
    const text = body.textContent?.trim().replace(/\n\s*\n/g, "\n\n");
    if (text) sections.push(text);
  }
  if (!sections.length) throw Error("未找到可阅读的 EPUB 文字");
  return { title: manifest.getElementsByTagNameNS("*", "title")[0]?.textContent?.trim(), sections };
}

export async function importBook(file: File) {
  const ext = file.name.split(".").pop()?.toUpperCase();
  const format = ext === "MARKDOWN" ? "MD" : ext;
  if (format !== "TXT" && format !== "MD" && format !== "PDF" && format !== "EPUB")
    throw Error("不支持的文件格式");
  const book = makeBook(file.name.replace(/\.[^.]+$/, ""), format);
  let content: Content;
  if (format === "PDF") {
    const doc = await pdfDocument(file);
    book.pages = doc.numPages;
    await doc.loadingTask.destroy();
    content = file;
  } else if (format === "EPUB") {
    const { title, sections } = await epub(file);
    book.title = title || book.title;
    content = sections;
    book.pages = sections.length;
  } else {
    content = decodeText(await file.arrayBuffer());
    if (!content.trim()) throw Error("文档为空");
  }
  await storeBook(book, content);
  return book;
}
