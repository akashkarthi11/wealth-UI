"use client";

import { FormEvent, useMemo, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatStamp } from "@/lib/format";
import type { GmailStatementResult, StatementFile, StatementHistoryRow } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import form from "./AddAccountForm.module.css";
import { AdvisorIcon as SparkIcon, DownloadIcon } from "./icons";
import Panel from "./Panel";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import StatementAccept from "./StatementAccept";
import styles from "./StatementHistory.module.css";
import PageHead from "./PageHead";

const MAX_BYTES = 3_000_000;
const STATUS_LABEL: Record<string, string> = { opened: "Opened", locked: "Locked", failed: "Failed" };
const ORIGIN_LABEL: Record<string, string> = { gmail: "Received in Gmail", upload: "Uploaded" };
const STATUS_FILTERS: Array<[string, string]> = [["all", "All"], ["opened", "Opened"], ["locked", "Locked"], ["failed", "Failed"]];
const ORIGIN_FILTERS: Array<[string, string]> = [["all", "All sources"], ["gmail", "Received in Gmail"], ["upload", "Uploaded"]];

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

// "Opened. 12 transaction rows: 8 added to Transactions, 2 already there, 1 read before, 1 to check on To review."
function outcome(result: GmailStatementResult): { ok: boolean; text: string } {
  if (result.opened === 0) return { ok: false, text: "Still locked. Type its password, or save your PAN, date of birth and name letters in Connections." };
  if ((result.rows ?? 0) > 0) return { ok: true, text: `Opened. ${plural(result.rows ?? 0, "transaction row", "transaction rows")} waiting${(result.aiStatements ?? 0) > 0 ? " (read by AI, personal details hidden first)" : ""}: tap Accept on the statement below to save them.` };
  const rows = (result.stored ?? 0) + (result.matched ?? 0) + (result.review ?? 0) + (result.repeated ?? 0);
  if (rows === 0) return { ok: true, text: "Opened. No transaction rows were found in it." };
  const parts = [`${result.stored ?? 0} added to Transactions`, `${result.matched ?? 0} already there`, `${result.repeated ?? 0} read before`];
  if ((result.review ?? 0) > 0) parts.push(`${result.review} to check on To review`);
  return { ok: true, text: `Opened. ${plural(rows, "transaction row", "transaction rows")}: ${parts.join(", ")}.` };
}

// The first few figures of an opened statement, as small chips, for reference only.
function FigureChips({ row }: { row: StatementHistoryRow }) {
  const entries = Object.entries(row.figures ?? {}).slice(0, 3);
  if (entries.length === 0) return <small>No figures found</small>;
  return (
    <span className={styles.figs}>
      {entries.map(([label, value]) => (
        <span key={label} className={styles.fig}>{label}<b>{value}</b></span>
      ))}
    </span>
  );
}

function UploadForm({ onDone }: { onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState("");
  const [keep, setKeep] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setMessage({ ok: false, text: "The file is too big. Choose a PDF under 3 MB." });
      return;
    }
    setBusy(true);
    setMessage(null);
    const data = toBase64(await file.arrayBuffer());
    const response = await apiPost<GmailStatementResult>(ENDPOINTS.gmail.statementUpload, { fileName: file.name, data, password: password || undefined, keep });
    setBusy(false);
    if (!response.ok || !response.data) {
      setMessage({ ok: false, text: response.error });
      return;
    }
    setMessage(outcome(response.data));
    setPassword("");
    onDone();
  }

  return (
    <form className={styles.upForm} onSubmit={submit} aria-label="Upload a statement">
      <label className={`${styles.drop} ${file ? styles.dropHas : ""}`}>
        <span className={styles.dropIcon} aria-hidden="true"><DownloadIcon /></span>
        <span className={styles.dropText}>
          <b>{file ? file.name : "Choose a statement PDF"}</b>
          <small>{file ? `${Math.max(1, Math.round(file.size / 1024))} KB · click to change` : "PDF only, up to 3 MB. Click to browse."}</small>
        </span>
        <input id="statement-file" className={styles.fileInput} type="file" accept="application/pdf,.pdf" aria-label="Statement PDF" onChange={(event) => { setFile(event.target.files?.[0] ?? null); setMessage(null); }} />
      </label>
      <div className={styles.upSide}>
        <label className={form.label} htmlFor="statement-password">Password (only if the PDF is locked)</label>
        <input id="statement-password" className={form.input} type="password" autoComplete="off" maxLength={100} value={password} onChange={(event) => setPassword(event.target.value)} />
        <label className={styles.keep}>
          <input type="checkbox" checked={keep} onChange={(event) => setKeep(event.target.checked)} /> Keep this password for next time (only saved when it opens the file)
        </label>
      </div>
      <div className={styles.upFoot}>
        <p className={styles.upHint}>The file is opened once and never stored. Its transaction rows wait below until you accept the statement.</p>
        {message ? <p className={message.ok ? styles.ok : form.error} role="status">{message.text}</p> : null}
        <button type="submit" className={form.primary} disabled={!file || busy}>{busy ? "Opening…" : "Upload statement"}</button>
      </div>
    </form>
  );
}

// Saves the statement's PDF to the computer: fetched from Gmail when asked (the app keeps no copy), so only a statement received in Gmail can be downloaded.
export function DownloadButton({ row }: { row: StatementHistoryRow }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function download() {
    setBusy(true);
    setError("");
    const response = await apiPost<StatementFile>(ENDPOINTS.gmail.statementDownload, { id: row.id });
    setBusy(false);
    if (!response.ok || !response.data) {
      setError(response.error);
      return;
    }
    const bytes = Uint8Array.from(atob(response.data.data), (char) => char.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = response.data.fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <button type="button" className={styles.link} onClick={download} disabled={busy} aria-label={`Download ${row.name}`}><DownloadIcon /> {busy ? "Fetching…" : "Download PDF"}</button>
      {error ? <small className={form.error} role="status">{error}</small> : null}
    </>
  );
}

// For an opened Gmail statement that gave no transaction rows (read before the AI reader existed, or the AI was off): fetches the PDF from Gmail again and sends its text, personal details hidden, to the AI
// agent. The rows it finds wait for Accept like any other. Nothing is saved to Transactions here.
export function AiReadButton({ row, onDone }: { row: StatementHistoryRow; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function read() {
    setBusy(true);
    setMessage(null);
    const response = await apiPost<GmailStatementResult>(ENDPOINTS.gmail.statementAi, { id: row.id });
    setBusy(false);
    if (!response.ok || !response.data) {
      setMessage({ ok: false, text: response.error });
      return;
    }
    const rows = response.data.rows ?? 0;
    if (rows > 0) {
      setMessage({ ok: true, text: `${(response.data.aiStatements ?? 0) > 0 ? "The AI found" : "Found"} ${plural(rows, "transaction row", "transaction rows")}. They wait for your Accept.` });
      onDone();
    } else {
      setMessage({ ok: false, text: "No rows found. The AI may be switched off in Connections (ai-agent) or busy, or the statement has none." });
    }
  }

  return (
    <>
      <button type="button" className={styles.link} onClick={read} disabled={busy} aria-label={`Read ${row.name} again (known layouts first, then the AI)`}><SparkIcon /> {busy ? "Reading…" : "Read again"}</button>
      {message ? <small className={message.ok ? styles.ok : form.error} role="status">{message.text}</small> : null}
    </>
  );
}

export function RetryForm({ row, onDone }: { row: StatementHistoryRow; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [keep, setKeep] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const response = await apiPost<GmailStatementResult>(ENDPOINTS.gmail.statementRetry, { id: row.id, password, keep });
    setBusy(false);
    if (!response.ok || !response.data) {
      setMessage({ ok: false, text: response.error });
      return;
    }
    const result = outcome(response.data);
    setMessage(result);
    setPassword("");
    if (result.ok) onDone();
  }

  if (!open) return <button type="button" className={styles.link} onClick={() => setOpen(true)}>Try a password</button>;
  return (
    <form className={styles.retry} onSubmit={submit} aria-label={`Try a password for ${row.name}`}>
      <input className={form.input} type="password" autoComplete="off" maxLength={100} placeholder="Password for this file" aria-label="Password for this file" value={password} onChange={(event) => setPassword(event.target.value)} />
      <label className={styles.keep}><input type="checkbox" checked={keep} onChange={(event) => setKeep(event.target.checked)} /> Keep it</label>
      <button type="submit" className={form.primary} disabled={!password || busy}>{busy ? "Opening…" : "Open"}</button>
      {message ? <p className={message.ok ? styles.ok : form.error} role="status">{message.text}</p> : null}
    </form>
  );
}

// Every statement received in Gmail or uploaded, newest first: opened, locked (the saved passwords did not open it) or failed. A locked one can be opened again with a typed password.
export default function StatementHistory() {
  const list = useApi<StatementHistoryRow[]>(ENDPOINTS.gmail.statementHistory);
  const [status, setStatus] = useState("all");
  const [origin, setOrigin] = useState("all");
  // On a phone the upload form folds behind a button; on a wide screen it is always shown.
  const [uploadOpen, setUploadOpen] = useState(false);
  const rows = useMemo(() => (list.data ?? []).filter((row) => (status === "all" || row.status === status) && (origin === "all" || row.origin === origin)), [list.data, status, origin]);
  // How many statements are in each state (for the filter chips), with all of them under "all".
  const counts = useMemo(() => {
    const all = list.data ?? [];
    const by = (key: string) => (key === "all" ? all.length : all.filter((row) => row.status === key).length);
    return Object.fromEntries(STATUS_FILTERS.map(([value]) => [value, by(value)])) as Record<string, number>;
  }, [list.data]);

  return (
    <Stack>
      <PageHead title="Statements" sub="Every statement received in Gmail or uploaded. Rows are saved to Transactions only after you accept a statement." />
      <div className={`${styles.upload} ${uploadOpen ? styles.uploadOpen : ""}`}>
        <button type="button" className={styles.uploadBtn} onClick={() => setUploadOpen((now) => !now)} aria-expanded={uploadOpen}>
          <span>Upload a statement</span>
          <span aria-hidden="true">{uploadOpen ? "−" : "+"}</span>
        </button>
        <div className={styles.uploadPanel}>
          <Panel title="Upload a statement" hint="Choose a statement PDF from your computer. It is read with the details saved in Connections and the password you type.">
            <UploadForm onDone={list.reload} />
          </Panel>
        </div>
      </div>
      <Panel title="Statement history" hint="Every statement received in Gmail or uploaded, newest first. Rows are saved to Transactions only after you accept a statement.">
        <div className={styles.filterBar}>
          <div className={styles.chips} role="group" aria-label="Filter by state">
            {STATUS_FILTERS.map(([value, label]) => (
              <button key={value} type="button" className={`${styles.chip} ${status === value ? styles.chipOn : ""}`} aria-pressed={status === value} onClick={() => setStatus(value)}>
                {label}
                {list.data ? <small>{counts[value] ?? 0}</small> : null}
              </button>
            ))}
          </div>
          <div className={styles.chips} role="group" aria-label="Filter by source">
            {ORIGIN_FILTERS.map(([value, label]) => (
              <button key={value} type="button" className={`${styles.chip} ${origin === value ? styles.chipOn : ""}`} aria-pressed={origin === value} onClick={() => setOrigin(value)}>{label}</button>
            ))}
          </div>
        </div>
        {list.loading && !list.data ? <StateMessage kind="loading" text="Loading your statements…" /> : null}
        {!list.loading && list.error && !list.data ? <StateMessage kind="error" text={list.error} onRetry={list.reload} /> : null}
        {!list.loading && !list.error && rows.length === 0 ? <StateMessage kind="empty" text={(list.data ?? []).length === 0 ? "No statements yet. Read statements in Connections, or upload one above." : "No statement matches these filters."} /> : null}
        {rows.length > 0 ? (
          <ul className={styles.cards}>
            {rows.map((row) => (
              <li key={row.id} className={styles.card}>
                <span className={`${styles.tile} ${styles[row.status] ?? ""}`} aria-hidden="true">PDF</span>
                <div className={styles.cardMain}>
                  <b>{row.name.replace(/_/g, " ")}</b>
                  {row.fileName ? <small>{row.fileName}</small> : null}
                  <small>{ORIGIN_LABEL[row.origin] ?? row.origin} · received {formatStamp(row.receivedAt)}{row.readAt ? ` · last tried ${formatStamp(row.readAt)}` : ""}</small>
                  {row.status === "opened" ? <FigureChips row={row} /> : null}
                </div>
                <div className={styles.cardSide}>
                  <span className={`${styles.badge} ${styles[row.status] ?? ""}`}>{STATUS_LABEL[row.status] ?? row.status}</span>
                  {row.origin === "gmail" ? <DownloadButton row={row} /> : null}
                  {row.status === "locked" && row.origin === "gmail" ? <RetryForm row={row} onDone={list.reload} /> : null}
                  {row.status === "opened" && row.origin === "gmail" && (row.rowCount ?? 0) === 0 ? <AiReadButton row={row} onDone={list.reload} /> : null}
                  {row.status === "locked" && row.origin === "upload" ? <small>Upload it again with its password.</small> : null}
                </div>
                {row.status === "opened" ? (
                  <div className={styles.cardFoot}>
                    <StatementAccept id={row.id} label={`${row.name} ${row.fileName ?? ""}`} rowCount={row.rowCount ?? 0} acceptedAt={row.acceptedAt} cardPayments={Boolean(row.figures?.["Card payments"])} onDone={list.reload} />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </Panel>
    </Stack>
  );
}
