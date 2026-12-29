import React, { useEffect, useRef, useState } from "react";
import { conversation, detailPath, excerpt, toJSONL, type Utterance } from "../review.js";
import "./review.css";

const pageSize = 20;

export function ReviewExport({ sessionId }: { sessionId: string }): React.ReactElement {
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const [messages, setMessages] = useState<Utterance[]>([]);
  const [chosen, setChosen] = useState(new Set<string>());
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [preview, setPreview] = useState(false);
  const output = excerpt(messages, chosen);

  useEffect(() => () => request.current?.abort(), []);

  function reset() {
    request.current?.abort();
    setMessages([]);
    setChosen(new Set());
    setPage(0);
    setPreview(false);
  }

  async function open() {
    reset();
    dialog.current?.showModal();
    const controller = new AbortController();
    request.current = controller;
    setStatus("発言を読み込んでいます…");
    try {
      const response = await fetch(detailPath(sessionId), {
        signal: controller.signal, cache: "no-store", redirect: "error", mode: "same-origin",
      });
      if (!response.ok) throw new Error("detail failed");
      const rows = conversation(await response.json(), sessionId);
      if (controller.signal.aborted) return;
      setMessages(rows);
      setStatus(rows.length ? "" : "書き出せる会話がありません。");
    } catch {
      if (!controller.signal.aborted) setStatus("会話を開けません。セッションとサイズを確認してください。");
    }
  }

  function choose(keys: string[], enabled: boolean) {
    setChosen(prev => {
      const next = new Set(prev);
      for (const key of keys) {
        if (enabled) next.add(key);
        else next.delete(key);
      }
      return next;
    });
  }

  function download() {
    if (!preview || !output.length) return;
    const link = document.createElement("a");
    const url = URL.createObjectURL(new Blob([toJSONL(output)], { type: "application/x-ndjson;charset=utf-8" }));
    link.href = url;
    link.download = "conversation.jsonl";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    dialog.current?.close();
  }

  return (
    <div className="review-export">
      <button onClick={open}>会話を選んで書き出す</button>
      <dialog ref={dialog} aria-labelledby="review-title" onClose={reset}>
        <header>
          <h2 id="review-title">{preview ? "ファイルに含まれる会話" : "持ち出す行を選ぶ"}</h2>
          <button onClick={() => dialog.current?.close()}>閉じる</button>
        </header>
        <p>Volta Cluster の「ログを振り返る」で開ける JSONL を手元に保存します。共有は行いません。引用や秘密情報も確認してください。</p>
        {status && <p role="status">{status}</p>}
        {preview ? output.map((m, i) =>
          <section key={i}><strong>{m.role === "user" ? "あなた" : "エージェント"}</strong><pre>{m.text}</pre></section>
        ) : messages.slice(page * pageSize, (page + 1) * pageSize).map(({ role, lines }, index) => {
          const i = page * pageSize + index;
          const keys = lines.map((_, j) => i + "/" + j);
          const all = keys.every(key => chosen.has(key));
          const some = keys.some(key => chosen.has(key));
          return <fieldset key={i}>
            <legend>{i + 1} · {role === "user" ? "あなた" : "エージェント"}</legend>
            {!all && <button onClick={() => choose(keys, true)}>発言をすべて選ぶ</button>}
            {some && <button onClick={() => choose(keys, false)}>発言を外す</button>}
            {lines.map((text, j) => <label key={j}>
              <input type="checkbox" checked={chosen.has(keys[j])}
                onChange={e => choose([keys[j]], e.currentTarget.checked)} />
              <span dir="auto">{text || "（空行）"}</span>
            </label>)}
          </fieldset>;
        })}
        {!preview && messages.length > pageSize && <nav>
          <button disabled={!page} onClick={() => setPage(page - 1)}>前へ</button>
          {page + 1} / {Math.ceil(messages.length / pageSize)}
          <button disabled={(page + 1) * pageSize >= messages.length} onClick={() => setPage(page + 1)}>次へ</button>
        </nav>}
        <footer>
          <span aria-live="polite">{output.length} 発言</span>
          <button className={preview ? "" : "primary"} onClick={() => { setPreview(!preview); dialog.current?.scrollTo(0, 0); }} disabled={!output.length}>
            {preview ? "選び直す" : "内容を確認する"}
          </button>
          {preview ? <button className="primary" onClick={download}>JSONL を保存</button>
            : <button onClick={() => setChosen(new Set())} disabled={!chosen.size}>全解除</button>}
        </footer>
      </dialog>
    </div>
  );
}
