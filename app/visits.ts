const visitKey = "tomato-visit-day";
let recording = false;

export async function countVisit() {
  if (
    recording ||
    document.hidden ||
    navigator.doNotTrack === "1" ||
    ("globalPrivacyControl" in navigator && navigator.globalPrivacyControl)
  )
    return;
  const day = new Date().toISOString().slice(0, 10);
  recording = true;
  try {
    const previous = localStorage.getItem(visitKey);
    if (previous === day) return;
    localStorage.setItem(visitKey, day);
    try {
      const result = await fetch("/api/account", {
        method: "POST",
        credentials: "omit",
        referrerPolicy: "origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "visit", first: previous === null }),
        signal: AbortSignal.timeout(8000),
      });
      if (result.status !== 204) throw Error();
    } catch {
      if (localStorage.getItem(visitKey) === day) {
        if (previous === null) localStorage.removeItem(visitKey);
        else localStorage.setItem(visitKey, previous);
      }
    }
  } catch {
    // Storage may be disabled. Skip counting rather than tracking by other means.
  } finally {
    recording = false;
  }
}
