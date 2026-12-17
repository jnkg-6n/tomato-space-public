import assert from "node:assert/strict";
import test from "node:test";
import { decodeText, locate, position } from "./reading-state.ts";

test("分页和分章进度在切换时连续，最后一页读到末尾才算读完", () => {
  assert.equal(position(0, 2, 1).progress, position(1, 2, 0).progress);
  assert.equal(position(1, 2, 0.5).progress, 75);
  assert.equal(position(1, 2, 0.999).progress, 99);
  assert.equal(position(1, 2, 1).progress, 100);
});
test("单篇阅读位置限制在有效范围", () => {
  assert.equal(position(0, 1, -1).offset, 0);
  assert.equal(position(0, 1, 1.1).progress, 100);
});
test("自动识别 UTF-8 与 GB18030 中文文本", () => {
  assert.equal(decodeText(new TextEncoder().encode("听雨").buffer), "听雨");
  assert.equal(decodeText(new Uint8Array([0xd6, 0xd0, 0xce, 0xc4]).buffer), "中文");
});

test("摘录优先定位原位置，正文变更后仅迁移到唯一匹配", () => {
  const mark = { start: 2, quote: "听雨" };
  assert.equal(locate("听雨听雨", mark), 2);
  assert.equal(locate("湖畔夜听雨", mark), 3);
  assert.equal(locate("听雨，听雨", mark), -1);
  assert.equal(locate("湖畔", mark), -1);
});
