export function dateKey(now = new Date()) {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}
export function monthView(store: Pick<Storage, "getItem">, month: string) {
  const [year, m] = month.split("-").map(Number);
  const count = new Date(year, m, 0).getDate();
  const days = Array.from(
    { length: count },
    (_, i) => !!store.getItem(`dengyu:${month}-${String(i + 1).padStart(2, "0")}`),
  );
  return { month, days, count: days.filter(Boolean).length, full: days.every(Boolean) };
}
export function sign(store: Pick<Storage, "getItem" | "setItem">, now = new Date()) {
  const key = dateKey(now),
    month = key.slice(0, 7);
  const added = !store.getItem(`dengyu:${key}`);
  if (added) store.setItem(`dengyu:${key}`, now.toISOString());
  const view = monthView(store, month);
  return { added, view, celebrate: added && view.full && now.getDate() === view.days.length };
}
