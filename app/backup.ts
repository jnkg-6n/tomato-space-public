import { type Archive, owned, pack, snapshot, unpack, validDate } from "./backup-format";
import { library } from "./books";
import { storage } from "./cloud";
import { parseDay } from "./footprint-state";
import { seasons } from "./island/seasons";
import { parseProfile, profileKey } from "./profile-state";
import { defaults, restoreStudy, toggleTimer } from "./study-state";

function readRecords() {
  const records: Archive["records"] = {};
  const store = storage();
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (key && owned(key)) {
      const value = store.getItem(key);
      if (value !== null) records[key] = value;
    }
  }
  return records;
}
function validateRecords(records: Archive["records"]) {
  const raw = records[snapshot];
  const parsed = JSON.parse(raw);
  const study = restoreStudy(raw);
  if (
    !Object.keys(defaults).every(
      (key) =>
        ["session", "remainder", "offset", "result"].includes(key) || Object.hasOwn(parsed, key),
    ) ||
    !validDate(study.date) ||
    study.level > 100 ||
    study.end !== 0 ||
    study.scene !== parsed.scene ||
    study.sound !== parsed.sound
  )
    throw Error("学习快照异常");
  for (const [key, value] of Object.entries(records)) {
    if (key.startsWith("tomato-footprints:")) parseDay(value);
    if (key === profileKey) parseProfile(value);
    if (key === "dengyu-season" && !seasons.some((name) => name === value)) throw Error("季节异常");
  }
  return study;
}
function counts(records: Archive["records"], books: number, marks: number) {
  const study = validateRecords(records);
  const keys = Object.keys(records);
  return [
    study.plans.length,
    study.tasks.length,
    keys.filter((k) => k.startsWith("tomato-footprints:")).length,
    keys.filter((k) => k.startsWith("dengyu:")).length,
    keys.filter((k) => k.startsWith("dengyu-visit:")).length,
    books,
    marks,
    records[profileKey] ? parseProfile(records[profileKey]).memories.length : 0,
  ];
}
export async function currentCounts() {
  const books = await (await library()).getAll("books");
  const records = readRecords();
  return counts(
    records,
    books.length,
    books.reduce((n, b) => n + (b.marks?.length ?? 0), 0),
  );
}
export async function exportBackup() {
  const db = await library();
  const records = readRecords();
  const created = Date.now();
  const study = restoreStudy(records[snapshot]);
  if (study.end) {
    records[snapshot] = JSON.stringify(toggleTimer(study, Math.min(created, study.end - 1)));
  }
  validateRecords(records);
  const tx = db.transaction(["books", "files"]);
  const files = tx.objectStore("files");
  const [books, keys, contents] = await Promise.all([
    tx.objectStore("books").getAll(),
    files.getAllKeys(),
    files.getAll(),
    tx.done,
  ]);
  const values = new Map(keys.map((key, i) => [key, contents[i]]));
  const migrated = values.delete("excerpt-migrated");
  if (values.size !== books.length) throw Error("书架文件不完整");
  const items = books.map((book) => {
    const content = values.get(book.id);
    if (content === undefined) throw Error("缺少书籍原文");
    return { book, content };
  });
  return { created, blob: await pack({ created, records, items, migrated }) };
}
export async function previewBackup(file: File) {
  const data = await unpack(file);
  const totals = counts(
    data.records,
    data.items.length,
    data.items.reduce((n, { book }) => n + (book.marks?.length ?? 0), 0),
  );
  return { data, totals };
}
function replaceRecords(records: Archive["records"]) {
  for (const key of Object.keys(readRecords())) storage().removeItem(key);
  for (const [key, value] of Object.entries(records)) storage().setItem(key, value);
}
export async function restoreBackup(data: Archive) {
  validateRecords(data.records);
  const db = await library();
  if (navigator.locks) {
    const { held } = await navigator.locks.query();
    if ((held ?? []).filter((lock) => lock.name === "tomato-space-tab").length > 1)
      throw Error("请先关闭其他番茄空间标签页，再重试。");
  }
  const tx = db.transaction(["books", "files"], "readwrite");
  const books = tx.objectStore("books");
  const files = tx.objectStore("files");
  let previous: Archive["records"] | undefined;
  // Stage both stores first. Synchronous local writes can still abort the active IDB
  // transaction. If the final commit fails, put the previous local records back.
  try {
    await Promise.all([books.clear(), files.clear()]);
    for (const { book, content } of data.items) {
      await Promise.all([books.add(book), files.add(content, book.id)]);
    }
    if (data.migrated) await files.add("yes", "excerpt-migrated");
    previous = readRecords();
    replaceRecords(data.records);
    await tx.done;
  } catch {
    try {
      tx.abort();
    } catch {
      /* already aborted */
    }
    await tx.done.catch(() => {});
    if (previous) {
      try {
        replaceRecords(previous);
      } catch {
        throw Error("原记录未能完整还原，请保留备份并检查存储空间。");
      }
    }
    throw Error("恢复失败，已保留原记录。请检查存储空间和浏览器权限。");
  }
}
