export function dateKey(now = new Date()) {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}
// Local calendar dates are compared as UTC midnights so DST cannot shorten a day.
export function visitIsland(
  store: Pick<Storage, "getItem" | "setItem" | "key" | "length">,
  today: string,
) {
  const key = `dengyu-visit:${today}`;
  if (!store.getItem(key)) store.setItem(key, "1");
  const days = new Set<number>();
  const current = Date.parse(today) / 86400000;
  let first = current;
  for (let i = 0; i < store.length; i++) {
    const name = store.key(i);
    const date = name?.match(/^dengyu(?:-visit)?:(\d{4}-\d{2}-\d{2})$/)?.[1];
    if (!name || !date || date > today || !store.getItem(name)) continue;
    const n = Date.parse(date) / 86400000;
    if (!Number.isInteger(n)) continue;
    days.add(n);
    first = Math.min(first, n);
  }
  let streak = 0;
  while (days.has(current - streak)) streak++;
  return { age: current - first + 1, streak };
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

export function lightCount(store: Pick<Storage, "key" | "length" | "getItem">, today: string) {
  let count = 0;
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (!key?.startsWith("dengyu:")) continue;
    const date = key.slice(7);
    if (
      /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      date <= today &&
      Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().slice(0, 10) === date &&
      store.getItem(key)
    )
      count++;
  }
  return count;
}
export function rewards(count: number) {
  return {
    flowers: count >= 7,
    boat: count >= 30,
    statue: count >= 100,
    anniversary: count >= 365,
  };
}
export function holiday(today: string) {
  const day = today.slice(5);
  if (day === "01-01" || day === "12-31") return "新年灯笼";
  if (day === "12-24" || day === "12-25") return "冬夜星树";
  return "";
}
