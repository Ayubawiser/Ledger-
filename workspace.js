const KEY = "retail-ledger-workspaces-v1";
export function readWorkspaces() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null");
    if (raw && Array.isArray(raw.items) && raw.items.length) return raw;
  } catch (e) { /* migrate below */ }
  return { activeId: "default", items: [{ id: "default", name: "My shop", createdAt: new Date().toISOString() }] };
}
export function writeWorkspaces(value) {
  localStorage.setItem(KEY, JSON.stringify(value));
  return value;
}
export function upsertWorkspace(item) {
  const r = readWorkspaces();
  const items = r.items.some((x) => x.id === item.id) ? r.items.map((x) => x.id === item.id ? { ...x, ...item } : x) : [...r.items, item];
  return writeWorkspaces({ ...r, items });
}
export function setActiveWorkspace(id) {
  const r = readWorkspaces();
  if (!r.items.some((x) => x.id === id)) throw new Error("Business not found on this device.");
  return writeWorkspaces({ ...r, activeId: id });
}
