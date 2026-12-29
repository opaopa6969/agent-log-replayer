import { describe, it, expect } from "vitest";
import { conversation, detailPath, excerpt, toJSONL } from "../frontend/src/review.js";

describe("Replayer の手元用 JSONL", () => {
  it("確認した話者と表示行だけを含み、元のメッセージに手を加えない", () => {
    const original = {
      sessionId: "personal", projectPath: "/private", securityFlags: ["flag"],
      messages: [
        { role: "user", text: "開発の相談\r\n内輪話\n続き", toolUses: ["secret"] },
        { role: "system", text: "hidden" },
        { role: "tool", text: "result" },
        { role: "assistant", thinking: ["internal"] },
        { role: "assistant", text: "答え\u2028引用を除外", toolResults: ["output"] },
      ],
    };
    const before = JSON.stringify(original);
    const data = conversation(original, "personal");
    expect(toJSONL(excerpt(data, new Set()))).toBe("");
    const output = toJSONL(excerpt(data, new Set(["0/0", "0/2", "1/0"])));
    expect(output).toBe('{"role":"user","text":"開発の相談\\n続き"}\n{"role":"assistant","text":"答え"}\n');
    expect(JSON.stringify(original)).toBe(before);
  });

  it("別セッション、壊れた形式、大きすぎるセッションを取り込まない", () => {
    const detail = { sessionId: "x", messages: [] };
    expect(() => conversation(detail, "y")).toThrow();
    for (const data of [null, {}, { sessionId: "x", messages: "message" }]) {
      expect(() => conversation(data, "x")).toThrow();
    }
    for (const text of ["行\n".repeat(20000), "文".repeat(1500000)]) {
      expect(() => conversation({ ...detail, messages: [{ role: "user", text }] }, "x")).toThrow();
    }
  });

  it("会話以外と不正な識別子を読まず、引用符やマークアップはデータとして渡す", () => {
    for (const id of ["", ".", "..", "../a", "a/b", "a\\b"]) expect(() => detailPath(id)).toThrow();
    expect(detailPath("a #?%")).toBe("/api/sessions/a%20%23%3F%25");
    const text = '<script>"</script>';
    const messages = [null, { role: "assistant", text: [{}] }, { role: "user", text }];
    const data = conversation({ sessionId: "x", messages }, "x");
    expect(JSON.parse(toJSONL(excerpt(data, new Set(["0/0"]))))).toEqual({ role: "user", text });
  });
});
