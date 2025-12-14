import "dotenv/config";
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { z } from "zod";
import { randomUUID } from "crypto";
import { createSession, getSession, appendTranscript } from "./db.js";

const app = new Hono();

app.get("/health", (c) => c.json({ ok: true }));

// セッション作成
app.post("/sessions", (c) => {
  const id = randomUUID();
  createSession(id);
  return c.json({ id });
});

// セッション取得（状態確認）
app.get("/sessions/:id", (c) => {
  const id = c.req.param("id");
  const row = getSession(id);
  if (!row) return c.json({ error: "not found" }, 404);

  return c.json({
    id: row.id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    step: row.step,
    status: row.status,
    confidence: row.confidence,
    hypotheses: JSON.parse(row.hypotheses_json),
    want: JSON.parse(row.want_json),
    report: JSON.parse(row.report_json),
    transcript: JSON.parse(row.transcript_json),
  });
});

// ユーザーがログ/状況を追加
app.post("/sessions/:id/messages", async (c) => {
  const id = c.req.param("id");
  const row = getSession(id);
  if (!row) return c.json({ error: "not found" }, 404);
  if (row.status === "done")
    return c.json({ error: "session already done" }, 400);

  const Body = z.object({
    content: z.string().min(1),
  });
  const body = Body.parse(await c.req.json());

  appendTranscript(id, { role: "user", content: body.content });

  return c.json({ ok: true });
});

const port = Number(process.env.PORT ?? 8787);
serve({ fetch: app.fetch, port });
console.log(`listening on http://localhost:${port}`);
