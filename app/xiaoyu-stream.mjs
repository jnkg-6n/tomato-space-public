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
