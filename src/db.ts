import Database from "better-sqlite3";
import type { Database as DatabaseType } from "better-sqlite3";

export type SessionStatus = "running" | "done";

export type TranscriptMsg = {
  role: "user" | "assistant";
  content: string;
  createdAt: string; // ISO
};

export type SessionRow = {
  id: string;
  created_at: string;
  updated_at: string;
  step: number;
  status: SessionStatus;

  // Agent Loop状態（後で使う）
  confidence: number;
  hypotheses_json: string; // string[]
  want_json: string; // string[]
  report_json: string; // object
  transcript_json: string; // TranscriptMsg[]
};

export const db: DatabaseType = new Database("data.sqlite");

// 速度と安全のバランス（ローカル開発向け）
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  step INTEGER NOT NULL,
  status TEXT NOT NULL,
  confidence REAL NOT NULL,
  hypotheses_json TEXT NOT NULL,
  want_json TEXT NOT NULL,
  report_json TEXT NOT NULL,
  transcript_json TEXT NOT NULL
);
`);

export function createSession(id: string) {
  const now = new Date().toISOString();
  db.prepare(
    `
    INSERT INTO sessions
    (id, created_at, updated_at, step, status, confidence, hypotheses_json, want_json, report_json, transcript_json)
    VALUES
    (@id, @created_at, @updated_at, 0, 'running', 0.0, '[]', '[]', '{}', '[]')
  `
  ).run({ id, created_at: now, updated_at: now });
}

export function getSession(id: string): SessionRow | undefined {
  return db.prepare(`SELECT * FROM sessions WHERE id = ?`).get(id) as
    | SessionRow
    | undefined;
}

export function touchSession(id: string) {
  const now = new Date().toISOString();
  db.prepare(`UPDATE sessions SET updated_at = ? WHERE id = ?`).run(now, id);
}

export function updateSession(id: string, patch: Partial<SessionRow>) {
  const current = getSession(id);
  if (!current) throw new Error("session not found");

  const next: SessionRow = {
    ...current,
    ...patch,
    updated_at: new Date().toISOString(),
  };

  db.prepare(
    `
    UPDATE sessions SET
      updated_at=@updated_at,
      step=@step,
      status=@status,
      confidence=@confidence,
      hypotheses_json=@hypotheses_json,
      want_json=@want_json,
      report_json=@report_json,
      transcript_json=@transcript_json
    WHERE id=@id
  `
  ).run(next);
}

export function appendTranscript(
  id: string,
  msg: Omit<TranscriptMsg, "createdAt">
) {
  const row = getSession(id);
  if (!row) throw new Error("session not found");

  const transcript = JSON.parse(row.transcript_json) as TranscriptMsg[];
  transcript.push({ ...msg, createdAt: new Date().toISOString() });

  updateSession(id, { transcript_json: JSON.stringify(transcript) });
}
