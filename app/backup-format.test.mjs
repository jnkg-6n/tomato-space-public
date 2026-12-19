import assert from "node:assert/strict";
import { openAsBlob } from "node:fs";
import { mkdtemp, rmdir, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { pack, snapshot, unpack } from "./backup-format.ts";
import { initialProfile, journey, parseProfile, profileKey } from "./profile-state.ts";
import { defaults, restoreStudy, startTask, toggleTimer } from "./study-state.ts";

const mark = { id: "m", page: 0, offset: 0.3, start: 0, quote: "段落", note: "摘录", color: "sky" };
function fixture() {
  const items = ["MD", "TXT", "EPUB", "PDF"].map((format, i) => ({
    book: {
      id: format,
      title: "书籍",
      format,
      page: 0,
      pages: i === 2 ? 2 : 1,
      recent: 1,
      favorite: true,
      offset: 0.3,
      progress: 30,
      marks: [mark],
    },
    content: [
      "# 标题",
      "中文正文",
      ["第一章", "第二章"],
      new Blob(["%PDF-", new Uint8Array([0, 255])]),
    ][i],
  }));
  return {
    created: Date.now(),
    migrated: true,
    items,
    records: {
      [snapshot]: JSON.stringify({ ...defaults, date: "2026-12-17" }),
      [profileKey]: JSON.stringify({
        ...initialProfile,
        since: "2026-12-17",
        avatar: "rabbit",
        memories: [{ id: "first", text: "初雪", at: 123456, pinned: true }],
      }),
      "dengyu:2026-12-17": "2026-12-16T16:00:00.000Z",
      "dengyu-visit:2026-12-17": "1",
      "dengyu-season": "冬季",
      "tomato-footprints:2026-12-17": JSON.stringify({ entries: [], review: ["收获", "", ""] }),
    },
  };
}
test("个人资料可恢复，拒绝外链头像、异常日期和重复经历", () => {
  const raw = fixture().records[profileKey];
  const profile = parseProfile(raw);
  assert.equal(profile.memories[0].text, "初雪");
  for (const changes of [
    { avatar: "https://example.org/photo.png" },
    { since: "2026-02-29" },
    { memories: [...profile.memories, ...profile.memories] },
  ]) {
    assert.throws(() => parseProfile(JSON.stringify({ ...profile, ...changes })));
  }
});
test("主页阅读按书去重，时间轴排除未来记录，旧汇总不虚构时刻", () => {
  const book = { kind: "book", id: "book:1", at: 0, label: "阅读" };
  const day = { entries: [book], review: ["", "", ""] };
  const result = journey(
    {
      "2026-12-15": day,
      "2026-12-16": { ...day, entries: [book, { ...book, kind: "task", id: "t" }] },
      "2026-12-18": day,
    },
    "2026-12-17",
  );
  assert.equal(result.firstDay, "2026-12-15");
  assert.equal(result.read, 1);
  assert.equal(result.completed, 1);
  assert.equal(result.events.length, 3);
  assert.equal(result.events[0].at, 0);
});
test("备份往返保留学习记录、点灯、四类原文、批注和迁移标记", async () => {
  const original = fixture();
  const restored = await unpack(await pack(original));
  for (const data of [original, restored]) {
    const pdf = data.items[3];
    pdf.content = await pdf.content.arrayBuffer();
  }
  assert.deepEqual(restored, original);
});
test("空书架可恢复，不凭空生成旧摘录迁移标记", async () => {
  const data = { ...fixture(), items: [], migrated: false };
  assert.deepEqual(await unpack(await pack(data)), data);
});
test("从磁盘恢复的多块 PDF 在删除备份后仍能读取", async () => {
  const dir = await mkdtemp(join(tmpdir(), "tomato-test-"));
  const path = join(dir, "archive.tomato");
  try {
    const data = fixture();
    const pdf = new Blob(["%PDF-", new Uint8Array(8 * 1024 * 1024), "end"]);
    data.items[3].content = pdf;
    await writeFile(path, new Uint8Array(await (await pack(data)).arrayBuffer()));
    const restored = await unpack(await openAsBlob(path));
    await unlink(path);
    assert.deepEqual(await restored.items[3].content.arrayBuffer(), await pdf.arrayBuffer());
  } finally {
    await unlink(path).catch(() => {});
    await rmdir(dir);
  }
});
test("拒绝版本不匹配、头部或正文损坏、截断及尾部追加的文件", async () => {
  const file = await pack(fixture());
  const bytes = new Uint8Array(await file.arrayBuffer());
  for (const index of [7, 15, 55, bytes.length - 1]) {
    const changed = bytes.slice();
    changed[index] ^= 1;
    await assert.rejects(unpack(new Blob([changed])));
  }
  await assert.rejects(unpack(file.slice(0, -1)));
  await assert.rejects(unpack(new Blob([file, "x"])));
});
test("拒绝越界键、无效日期、重复书籍、错配原文与异常批注", async () => {
  for (const change of [
    (d) => {
      d.records.unrelated = "value";
    },
    (d) => {
      d.records["dengyu-visit:2026-02-29"] = "1";
    },
    (d) => d.items.push(d.items[0]),
    (d) => {
      d.items[2].content = ["缺章"];
    },
    (d) => {
      d.items[0].book.marks = [{ ...mark, page: 2 }];
    },
    (d) => {
      d.items[1].book.id = "excerpt-migrated";
    },
  ]) {
    const data = fixture();
    change(data);
    await assert.rejects(pack(data));
  }
});

test("旧快照可用，任务专注备份以暂停状态恢复并保留实际投入", async () => {
  const data = fixture();
  const study = restoreStudy('{"minutes":[10,5,15],"left":600}');
  const started = startTask(study, study.tasks[0], data.created - 12500);
  data.records[snapshot] = JSON.stringify(toggleTimer(started, data.created));
  const restored = restoreStudy((await unpack(await pack(data))).records[snapshot]);
  assert.equal(restored.end, 0);
  assert.equal(restored.session.taskId, study.tasks[0].id);
  assert.equal(toggleTimer(restored, data.created).end, data.created + 587500);
  assert.throws(() => restoreStudy('{"session":{"taskId":"x","taskName":42}}'));
});

test("灯屿信件与摆件随个人资料备份，拒绝无效投递日期", async () => {
  const data = fixture();
  const profile = JSON.parse(data.records[profileKey]);
  profile.island = {
    flowerSpot: 2,
    classic: true,
    letters: [
      { id: "one", written: "2026-12-19", due: "2027-01-01", text: "给明年的我", read: false },
    ],
  };
  data.records[profileKey] = JSON.stringify(profile);
  const copy = await unpack(await pack(data));
  assert.deepEqual(parseProfile(copy.records[profileKey]), profile);
  for (const due of ["2026-12-19", "2026-12-01", "2027-02-29"]) {
    profile.island.letters[0].due = due;
    assert.throws(() => parseProfile(JSON.stringify(profile)));
  }
});
