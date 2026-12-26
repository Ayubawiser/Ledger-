import test from "node:test";
import assert from "node:assert/strict";

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (k) => data.has(k) ? data.get(k) : null,
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  };
}

test("workspace registry starts with a backward-compatible default business", async () => {
  globalThis.localStorage = memoryStorage();
  const w = await import("../workspace.js?default-test");
  const r = w.readWorkspaces();
  assert.equal(r.activeId, "default");
  assert.equal(r.items[0].id, "default");
});

test("workspace registry keeps separate businesses and validates active selection", async () => {
  globalThis.localStorage = memoryStorage();
  const w = await import("../workspace.js?separation-test");
  w.upsertWorkspace({ id: "biz-a", name: "Shop A", createdAt: "2026-01-01" });
  w.upsertWorkspace({ id: "biz-b", name: "Shop B", createdAt: "2026-01-02" });
  w.setActiveWorkspace("biz-b");
  const r = w.readWorkspaces();
  assert.equal(r.activeId, "biz-b");
  assert.deepEqual(r.items.map((x) => x.name), ["My shop", "Shop A", "Shop B"]);
  assert.throws(() => w.setActiveWorkspace("missing"), /Business not found/);
});
