import type { Book, Content } from "./books";

export type Archive = {
  created: number;
  records: Record<string, string>;
  migrated: boolean;
  items: { book: Book; content: Content }[];
};

const magic = "TOMATO/1\n";
const prefix = magic.length + 4 + 32;
const maxHeader = 64 * 1024 * 1024;
const chunk = 8 * 1024 * 1024;
const decode = new TextDecoder("utf-8", { fatal: true });
export const snapshot = "tomato-space-v1";
const dated = /^(tomato-footprints|dengyu|dengyu-visit):(\d{4}-\d\d-\d\d)$/;
export function owned(key: string) {
  return (
    key === snapshot || key === "tomato-profile-v1" || key === "dengyu-season" || dated.test(key)
  );
}
export function validDate(date: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(date) &&
    Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date
  );
}
function check(ok: unknown): asserts ok {
  if (!ok) throw Error("备份不完整或内容损坏");
}
function integer(value: number) {
  return Number.isSafeInteger(value) && value >= 0;
}
function fraction(n: number) {
  return Number.isFinite(n) && n >= 0 && n <= 1;
}
function validateBook(book: Book, content: Content) {
  check(
    typeof book.id === "string" &&
      book.id &&
      book.id !== "excerpt-migrated" &&
      typeof book.title === "string" &&
      typeof book.favorite === "boolean" &&
      integer(book.recent) &&
      integer(book.page) &&
      integer(book.pages) &&
      book.page < book.pages &&
      fraction(book.offset) &&
      integer(book.progress) &&
      book.progress <= 100,
  );
  if (book.marks !== undefined) {
    check(Array.isArray(book.marks));
    const ids = new Set<string>();
    for (const mark of book.marks) {
      check(
        typeof mark.id === "string" &&
          mark.id &&
          !ids.has(mark.id) &&
          integer(mark.page) &&
          mark.page < book.pages &&
          integer(mark.start) &&
          fraction(mark.offset) &&
          typeof mark.note === "string" &&
          typeof mark.quote === "string" &&
          ["gold", "mint", "sky", "line"].includes(mark.color),
      );
      ids.add(mark.id);
    }
  }
  if (book.format === "PDF") check(content instanceof Blob && content.size);
  else if (book.format === "EPUB")
    check(
      Array.isArray(content) &&
        content.length === book.pages &&
        content.every((part) => typeof part === "string" && part.length),
    );
  else
    check(
      ["TXT", "MD"].includes(book.format) &&
        book.pages === 1 &&
        typeof content === "string" &&
        content.length,
    );
}
function validate(data: Archive) {
  check(
    integer(data.created) &&
      data.created > 0 &&
      data.created <= 8640000000000000 &&
      typeof data.migrated === "boolean" &&
      typeof data.records?.[snapshot] === "string",
  );
  for (const [key, value] of Object.entries(data.records)) {
    check(owned(key) && typeof value === "string");
    const date = dated.exec(key)?.[2];
    if (date) check(validDate(date));
    if (key.startsWith("dengyu:")) check(new Date(value).toISOString() === value);
    if (key.startsWith("dengyu-visit:")) check(value === "1");
  }
  const ids = new Set<string>();
  for (const { book, content } of data.items) {
    validateBook(book, content);
    check(!ids.has(book.id));
    ids.add(book.id);
  }
}
async function digest(blob: Blob) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
}
// Keep PDF bytes out of JSON and bound the memory used for each hash.
async function hashes(blob: Blob, copy?: Blob[]) {
  const result: string[] = [];
  for (let offset = 0; offset < blob.size; offset += chunk) {
    const buffer = await blob.slice(offset, offset + chunk).arrayBuffer();
    const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", buffer));
    if (copy) copy.push(new Blob([buffer]));
    result.push(Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(""));
  }
  return result;
}
export async function pack(data: Archive) {
  validate(data);
  const parts: Blob[] = [];
  const items = [];
  for (const { book, content } of data.items) {
    const part = content instanceof Blob ? content : new Blob([JSON.stringify(content)]);
    parts.push(part);
    items.push({ book, size: part.size, hashes: await hashes(part) });
  }
  const header = new Blob([JSON.stringify({ ...data, items })]);
  check(header.size <= maxHeader);
  const size = new DataView(new ArrayBuffer(4));
  size.setUint32(0, header.size);
  return new Blob([magic, size, await digest(header), header, ...parts], {
    type: "application/octet-stream",
  });
}
export async function unpack(file: Blob): Promise<Archive> {
  const start = new Uint8Array(await file.slice(0, prefix).arrayBuffer());
  check(start.length === prefix && decode.decode(start.slice(0, magic.length)) === magic);
  const length = new DataView(start.buffer).getUint32(magic.length);
  let offset = prefix + length;
  check(length <= maxHeader && offset <= file.size);
  const header = file.slice(prefix, offset);
  check((await digest(header)).every((byte, i) => byte === start[magic.length + 4 + i]));
  const meta = JSON.parse(decode.decode(await header.arrayBuffer()));
  check(Array.isArray(meta.items));
  const data: Archive = {
    created: meta.created,
    records: meta.records,
    migrated: meta.migrated,
    items: [],
  };
  for (const { book, size, hashes: expected } of meta.items) {
    check(integer(size) && size > 0 && offset + size <= file.size);
    const part = file.slice(offset, offset + size, "application/pdf");
    offset += size;
    // A slice of a user-selected File can retain a reference to its path in IDB.
    // Store independent bytes so moving or deleting the backup never breaks a PDF.
    const parts: Blob[] = [];
    check(JSON.stringify(await hashes(part, parts)) === JSON.stringify(expected));
    const content =
      book.format === "PDF"
        ? new Blob(parts, { type: "application/pdf" })
        : JSON.parse(decode.decode(await new Blob(parts).arrayBuffer()));
    data.items.push({ book, content });
  }
  check(offset === file.size);
  validate(data);
  return data;
}
