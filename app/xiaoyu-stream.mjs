// Render bursts in small batches without delaying the network reader.
export function pacedAnswer(signal, render, reducedMotion = false) {
  let text = "";
  let shown = "";
  let timer;
  let batch = 1;
  let done;
  function cancel() {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
    done?.();
  }
  function tick() {
    timer = undefined;
    if (signal.aborted) return;
    const tail = Array.from(text.slice(shown.length));
    const count = Math.max(batch, Math.ceil(tail.length / 10));
    shown += tail.slice(0, count).join("");
    render(shown);
    if (shown !== text) timer = setTimeout(tick, 32);
    else if (done) cancel();
  }
  signal.addEventListener("abort", cancel, { once: true });
  return {
    append(part) {
      if (signal.aborted || done || !part) return;
      text += part;
      if (reducedMotion) {
        shown = text;
        render(text);
      } else if (!timer) {
        if (!shown) tick();
        else timer = setTimeout(tick, 32);
      }
    },
    finish() {
      // Bound the remaining animation to about 0.5 s even for buffered responses.
      batch = Math.ceil((text.length - shown.length) / 16);
      if (!timer || signal.aborted) return cancel();
      return new Promise((resolve) => {
        done = resolve;
      });
    },
  };
}

// Workers AI native SSE and OpenAI-compatible chat deltas.
export async function readAnswer(body, append) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "",
    received = false,
    finished = false;
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += done ? "\n" : value;
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (!data) continue;
        if (data === "[DONE]") {
          if (!received) throw Error("empty");
          return;
        }
        const event = JSON.parse(data);
        if (event.error) throw Error("model");
        const choice = event.choices?.[0];
        const delta = choice?.delta?.content ?? event.response;
        if (typeof delta === "string" && delta) {
          if (delta.trim()) received = true;
          append(delta);
        }
        const reason = choice?.finish_reason ?? event.finish_reason;
        if (reason === "length") throw Error("length");
        if (reason === "stop") finished = true;
      }
      if (done) {
        if (!received || !finished) throw Error("incomplete");
        return;
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}
