import assert from "node:assert/strict";
import { buildWriteObjects } from "../src/database/zoteroWebAPIWrite";

const url = "siyuan://blocks/20260101000000-abcdefg";
const item = { key: "ITEM0001", version: 7, data: { tags: [{ tag: "old", type: 1 }] } };
const link = { key: "LINK0001", version: 3, data: { itemType: "attachment", linkMode: "linked_url", title: url, url } };
const newLink = { itemType: "attachment", parentItem: "ITEM0001", linkMode: "linked_url", title: url, url };

// 没有链接时新建，其他附件和笔记不影响判断
assert.deepEqual(buildWriteObjects(item, [], { backlink: { title: url, url } }), [newLink]);
assert.deepEqual(buildWriteObjects(item, [
  { key: "PDF00001", version: 1, data: { itemType: "attachment", linkMode: "imported_file", title: "PDF" } },
  { key: "NOTE0001", version: 1, data: { itemType: "note", note: url } }
], { backlink: { title: url, url } }), [newLink]);

// 链接已存在时不重复写入，标题变化时只更新标题
assert.deepEqual(buildWriteObjects(item, [link], { backlink: { title: url, url } }), []);
assert.deepEqual(buildWriteObjects(item, [link], { backlink: { title: "note", url } }), [
  { key: "LINK0001", version: 3, title: "note" }
]);

// 标签保留原有内容，去掉空白、重复和已存在的标签
assert.deepEqual(buildWriteObjects(item, [], { tags: "old, new,new,, other " }), [
  { key: "ITEM0001", version: 7, tags: [{ tag: "old", type: 1 }, { tag: "new" }, { tag: "other" }] }
]);
assert.deepEqual(buildWriteObjects(item, [], { tags: "old" }), []);
assert.deepEqual(buildWriteObjects(item, [], {}), []);

// 同时写入时标签在前，避免添加附件后条目版本变化
assert.deepEqual(buildWriteObjects(item, [], { tags: "new", backlink: { title: url, url } }).map(o => o.key ?? "new"), ["ITEM0001", "new"]);

console.log("zoteroWebAPIWrite tests passed");
