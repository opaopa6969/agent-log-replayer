// A local file boundary. Never serialize a session, a broker event, or a copy with fields deleted.
export type Utterance = { role: "user" | "assistant"; lines: string[] };

export function detailPath(id: string): string {
  if (!id || id.length > 256 || id === "." || id === ".." || /[/\\]/.test(id)) {
    throw new Error("invalid session");
  }
  return "/api/sessions/" + encodeURIComponent(id);
}

export function conversation(detail: unknown, selected: string): Utterance[] {
  const value = detail as { sessionId?: string; messages?: unknown[] } | null;
  if (!value || !selected || value.sessionId !== selected || !Array.isArray(value.messages)) {
    throw new Error("session changed");
  }
  const result: Utterance[] = [];
  let bytes = 0, count = 0;
  for (const item of value.messages) {
    if (!item || typeof item !== "object") continue;
    const { role, text } = item as { role?: unknown; text?: unknown };
    if ((role !== "user" && role !== "assistant") || typeof text !== "string" || !text.trim()) continue;
    bytes += new TextEncoder().encode(text).length;
    const lines = text.split(/\r\n?|\n|\u2028|\u2029/u);
    count += lines.length;
    if (bytes > 4 * 1024 * 1024 || count > 20000) throw new Error("review too large");
    result.push({ role, lines });
  }
  return result;
}

export function excerpt(messages: Utterance[], included: ReadonlySet<string>) {
  return messages.flatMap(({ role, lines }, i) => {
    const text = lines.filter((_, j) => included.has(i + "/" + j)).join("\n");
    return text.trim() ? [{ role, text }] : [];
  });
}

export function toJSONL(records: ReturnType<typeof excerpt>) {
  return records.map(({ role, text }) => JSON.stringify({ role, text }) + "\n").join("");
}
