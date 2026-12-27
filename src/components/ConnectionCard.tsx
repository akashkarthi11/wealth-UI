"use client";

import { FormEvent, ReactNode, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { splitConnectionString, type ConnectionKind } from "@/lib/connectionString";
import { ENDPOINTS } from "@/lib/constants";
import type { ConnectionInfo } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import ConfirmDialog from "./ConfirmDialog";
import Field from "./Field";
import { LinkIcon, LockIcon, UserIcon } from "./icons";

import styles from "./ConnectionCard.module.css";
import StateMessage from "./StateMessage";
import kafkaStyles from "./KafkaClustersCard.module.css";

// Sent after a database switch, so the main and standby rows both refresh.
export const DB_SWITCHED = "wealth-db-switched";

const STATUS_TEXT: Record<ConnectionInfo["status"], string> = { UP: "Working", DOWN: "Needs attention", NOT_CONFIGURED: "Not set up", OFF: "Switched off" };
const MAX_ROWS = 5;
const DEFAULT_REFRESH = 10;
const REFRESH_MIN = 5;
const REFRESH_MAX = 60;
const MAX_PORT_DIGITS = 5;

// text: one box with the full address. urlparts: a web address split into Scheme, Host and Port. hostport: a Host box and a Port box.
// hostports: a list of Host and Port rows (for example Kafka brokers).
export type AddressMode = "text" | "urlparts" | "hostport" | "hostports";

interface ConnectionEndpoints {
  get: string;
  update: string;
  reset: string;
  // The Active / Inactive switch (Redis and Kafka only): when given, the card shows the switch under its row.
  active?: string;
  // The data refresh time (Kafka only): a number box in the open card.
  refresh?: string;
}

interface ConnectionCardProps {
  title: string;
  // What this address is, in one line.
  hint: string;
  endpoints: ConnectionEndpoints;
  mode?: AddressMode;
  // Also show Username and Password (the data services). A blank password keeps the current one.
  credentials?: boolean;
  // Offer a box to paste a full connection string, which is split into the fields (Postgres, Redis, Kafka).
  paste?: ConnectionKind;
  // An example for the empty box, and the box label (text mode).
  label?: string;
  example?: string;
  // What switching to Inactive does, shown after the switch is turned off.
  offNote?: string;
  // Content shown at the top of the open card, built from the saved setting (the Kafka list).
  extra?: (info: ConnectionInfo) => ReactNode;
  // Heading shown under the extra content, above the main settings form.
  extraHeading?: string;
}

interface Row {
  host: string;
  port: string;
}

const emptyRow = (): Row => ({ host: "", port: "" });

// "a:1,b:2" to rows; the port is what follows the last colon.
function toRows(value: string): Row[] {
  const rows = value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const at = part.lastIndexOf(":");
      return at < 0 ? { host: part, port: "" } : { host: part.slice(0, at), port: part.slice(at + 1) };
    });
  return rows.length > 0 ? rows : [emptyRow()];
}

// "http://host:8080" into its parts; anything that is not a web address gives an empty host.
function parseWebAddress(value: string): { scheme: string; row: Row } {
  try {
    const url = new URL(value);
    return { scheme: url.protocol === "https:" ? "https" : "http", row: { host: url.hostname, port: url.port } };
  } catch {
    return { scheme: "http", row: emptyRow() };
  }
}

const isBlank = (row: Row) => !row.host.trim() && !row.port.trim();
const isComplete = (row: Row) => Boolean(row.host.trim()) && Boolean(row.port.trim());
const toValue = (rows: Row[]) => rows.filter((row) => !isBlank(row)).map((row) => `${row.host.trim()}:${row.port.trim()}`).join(",");

// One address: the current one is shown, the admin can change it (saved only if it answers UP) or go back to the deployed one.
export default function ConnectionCard(props: ConnectionCardProps) {
  const { title, hint, endpoints } = props;
  const { data, loading, error, reload } = useApi<ConnectionInfo>(endpoints.get, {});
  const [open, setOpen] = useState(false);
  const isDatabase = endpoints.get.includes("/postgres/");
  useEffect(() => {
    if (!isDatabase) return;
    window.addEventListener(DB_SWITCHED, reload);
    return () => window.removeEventListener(DB_SWITCHED, reload);
  }, [isDatabase, reload]);
  const panelId = `connection-panel-${title.replace(/\W+/g, "-").toLowerCase()}`;

  if (loading && !data) return <div className={styles.item}><StateMessage kind="loading" text={`Checking ${title}…`} /></div>;
  if (error || !data) return <div className={styles.item}><StateMessage kind="error" text={error || `${title} could not be loaded.`} onRetry={reload} /></div>;
  const value = [data.url || "Not set", data.username].filter(Boolean).join("  ·  ");
  return (
    <section className={`${styles.item} ${open ? styles.open : ""}`}>
      <div className={styles.head}>
      <button type="button" className={styles.summary} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((now) => !now)}>
        <span className={styles.name}>
          <b>{title}</b>
          <small>{hint}</small>
        </span>
        <span className={styles.value} title={value}>{value}</span>
        <span className={`${styles.status} ${data.status === "UP" ? styles.up : data.status === "DOWN" ? styles.down : ""}`}>{STATUS_TEXT[data.status]}</span>
        <span className={styles.edit}>{open ? "Close" : "Edit"}</span>
      </button>
      {endpoints.active ? <ActiveSwitch endpoint={endpoints.active} name={title} enabled={data.enabled !== false} offNote={props.offNote} onChanged={reload} /> : <span className={styles.switchSpacer} aria-hidden="true" />}
      </div>
      {/* Kept mounted while closed, so what was typed is not lost. The key carries what is saved, so the fields start from it after a change or a reset. */}
      <div id={panelId} hidden={!open}>
        {props.extra ? props.extra(data) : null}
        {props.extra ? <h4 className={kafkaStyles.editorTitle}>{props.extraHeading ?? "Main settings"}</h4> : null}
        {endpoints.refresh ? <RefreshTime endpoint={endpoints.refresh} seconds={data.refreshSeconds ?? DEFAULT_REFRESH} onChanged={reload} /> : null}
        <Editor key={`${data.url}|${data.status}`} {...props} info={data} onChanged={reload} />

      </div>
    </section>
  );
}

// How old a cached read may get before the server refreshes it (5 to 60 seconds). Saved at once; a restart returns to 10.
function RefreshTime({ endpoint, seconds, onChanged }: { endpoint: string; seconds: number; onChanged: () => void }) {
  const [text, setText] = useState(String(seconds));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const value = Number(text);
  const valid = Number.isInteger(value) && value >= REFRESH_MIN && value <= REFRESH_MAX;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || busy || value === seconds) return;
    setBusy(true);
    setMessage(null);
    const result = await apiPost<ConnectionInfo>(endpoint, { refreshSeconds: value });
    setBusy(false);
    setMessage(result.ok ? { ok: true, text: "Saved. Cached numbers are refreshed after this many seconds." } : { ok: false, text: result.error });
    if (result.ok) onChanged();
  }

  return (
    <form className={styles.body} onSubmit={save} noValidate>
      <label className={styles.label} htmlFor="refresh-time">Data refresh time (seconds)</label>
      <input
        id="refresh-time"
        className={styles.input}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={text}
        onChange={(event) => { setText(event.target.value.replace(/\D/g, "").slice(0, 2)); setMessage(null); }}
      />
      <div className={styles.actions}>
        {message ? <span className={message.ok ? styles.ok : styles.error} role="status">{message.text}</span> : <span className={styles.hintText}>From {REFRESH_MIN} to {REFRESH_MAX}. After this age the server refreshes the totals.</span>}
        <span className={styles.buttons}>
          <button type="submit" className={styles.primary} disabled={busy || !valid || value === seconds}>{busy ? "Saving…" : "Save"}</button>
        </span>
      </div>
    </form>
  );
}

// The Active / Inactive switch, always visible under the row. Inactive: the BSS does not use the service.
// Turning off asks first. Only the main database returns to Active after a BSS restart; the others are kept.
export function ActiveSwitch({ endpoint, enabled, name, offNote, onChanged, extraBody }: { endpoint: string; enabled: boolean; name?: string; offNote?: string; onChanged: () => void; extraBody?: Record<string, unknown> }) {
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const isMainDatabase = endpoint === ENDPOINTS.environment.postgres.active;

  async function toggle() {
    const turnOn = !enabled;
    setAsking(false);
    setBusy(true);
    setMessage(null);
    const result = await apiPost<ConnectionInfo>(endpoint, { enabled: turnOn, ...extraBody });
    setBusy(false);
    setMessage(result.ok ? { ok: true, text: turnOn ? "Working: this service is in use." : (offNote ?? "Switched off: this service is not used.") } : { ok: false, text: result.error });
    onChanged();
    window.dispatchEvent(new Event(DB_SWITCHED));
  }

  return (
    <>
    <div className={styles.switchCell}>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={enabled ? "Working. Turn off" : "Switched off. Turn on"}
        className={`${styles.switch} ${enabled ? styles.switchOn : ""}`}
        onClick={() => (enabled ? setAsking(true) : void toggle())}
        disabled={busy}
        title={isMainDatabase ? "Turns this service on or off. A restart of the BSS returns it to Active." : "Turns this service on or off. The setting is kept after a restart."}
      >
        <span className={styles.track} aria-hidden="true"><i className={styles.thumb} /></span>
        <span className={styles.switchText}>{busy ? "Saving…" : enabled ? "Working" : "Switched off"}</span>
      </button>
    </div>
      {asking ? (
        <ConfirmDialog
          title={isMainDatabase ? "Turn off the live database?" : `Turn off ${name ?? "this service"}?`}
          confirmLabel="Turn off"
          danger
          reasonLabel={isMainDatabase ? "Reason for turning it off" : undefined}
          typedWord={isMainDatabase ? "OFF" : undefined}
          onConfirm={() => void toggle()}
          onCancel={() => setAsking(false)}
        >
          {isMainDatabase ? <p>Nothing can be saved until it is back on.</p> : null}
          {offNote ? <p>{offNote}</p> : null}
          <p>{isMainDatabase ? "A restart of the BSS returns it to Active." : "This stays off after a restart until you switch it on."}</p>
        </ConfirmDialog>
      ) : null}
      {message ? <span className={`${styles.switchMessage} ${message.ok ? styles.ok : styles.error}`} role="status">{message.text}</span> : null}
    </>
  );
}

function Editor({ title, hint, endpoints, mode = "text", credentials = false, paste, label = "Address", example, info, onChanged }: ConnectionCardProps & { info: ConnectionInfo; onChanged: () => void }) {
  const [text, setText] = useState(info.url);
  const [scheme, setScheme] = useState(() => parseWebAddress(info.url).scheme);
  const [rows, setRows] = useState<Row[]>(() => (mode === "urlparts" ? [parseWebAddress(info.url).row] : toRows(info.url)));
  const [username, setUsername] = useState(info.username ?? "");
  const [password, setPassword] = useState("");
  const [pasted, setPasted] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const split = mode !== "text";
  const urlParts = mode === "urlparts";
  const webValue = `${scheme}://${rows[0].host.trim()}${rows[0].port.trim() ? `:${rows[0].port.trim()}` : ""}`;
  const value = urlParts ? (rows[0].host.trim() ? webValue : "") : split ? toValue(rows) : text.trim();
  const complete = urlParts ? Boolean(rows[0].host.trim()) : split ? rows.every((row) => isBlank(row) || isComplete(row)) : true;
  const loginChanged = credentials && (username.trim() !== (info.username ?? "") || password !== "");
  const canSave = !busy && (value !== info.url || loginChanged) && value !== "" && complete;

  const touch = () => setMessage(null);

  // Fills the fields from a full connection string. The string itself is not kept; what cannot be changed here is named.
  function fillFromString(text: string) {
    if (!paste) return;
    setShowPaste(false);
    const parts = splitConnectionString(paste, text);
    setPasted("");
    if (!parts) {
      setMessage({ ok: false, text: "That does not look like a connection string for this service." });
      return;
    }
    setRows(parts.hosts.map((one) => ({ ...one })));
    if (credentials) {
      setUsername(parts.username);
      setPassword(parts.password);
    }
    const kept = parts.ignored.length > 0 ? ` Kept as deployed: ${parts.ignored.join(", ")}.` : "";
    setMessage({ ok: true, text: `Split into the fields below. Check them, then save.${kept}` });
  }
  const editRow = (index: number, change: Partial<Row>) => {
    touch();
    setRows((now) => now.map((row, i) => (i === index ? { ...row, ...change } : row)));
  };

  async function send(endpoint: string, body: unknown, done: string) {
    setBusy(true);
    setMessage(null);
    const result = await apiPost<ConnectionInfo>(endpoint, body);
    setBusy(false);
    if (result.ok) {
      setMessage({ ok: true, text: done });
      onChanged();
    } else {
      setMessage({ ok: false, text: result.error });
    }
  }

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (canSave) {
      const body: { url: string; username?: string; password?: string } = { url: value };
      if (credentials && username.trim() !== (info.username ?? "")) body.username = username.trim();
      if (credentials && password !== "") body.password = password;
      void send(endpoints.update, body, "Saved. These settings are used now.");
    }
  };
  const reset = () => void send(endpoints.reset, {}, "Back to the deployed setting.");

  // Asks the server to check the setting in use now (not what is typed): the same probe that shows the status above, with how long it took.
  async function test() {
    setBusy(true);
    setMessage(null);
    const started = performance.now();
    const result = await apiPost<ConnectionInfo>(endpoints.get, {});
    setBusy(false);
    if (!result.ok) {
      setMessage({ ok: false, text: result.error });
      return;
    }
    const took = `${Math.round(performance.now() - started)} ms`;
    const status = result.data?.status;
    if (status === "UP") {
      setMessage({ ok: true, text: `Working (${took}). This tested the saved setting.` });
    } else if (status === "NOT_CONFIGURED") {
      setMessage({ ok: false, text: "Not set up: there is nothing to test yet." });
    } else {
      setMessage({ ok: false, text: `Needs attention (${took}). Check the address, the login and that the service is running.` });
    }
    if (!(value !== info.url || loginChanged)) onChanged();
  }

  const id = `connection-${title.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <form className={styles.body} onSubmit={save} noValidate>
      {paste && !showPaste ? (
        <button type="button" className={styles.pasteLink} onClick={() => setShowPaste(true)}>Paste a full connection string instead</button>
      ) : null}
      {paste && showPaste ? (
        <div className={styles.paste}>
          <Field
            id={`${id}-paste`}
            label="Paste a full connection string"
            type="password"
            autoComplete="off"
            icon={<LinkIcon />}
            value={pasted}
            onChange={setPasted}
            onPaste={(event) => {
              event.preventDefault();
              fillFromString(event.clipboardData.getData("text"));
            }}
            help="It is split into the fields below and not kept. Or type the parts yourself."
          />
          <button type="button" className={styles.splitButton} onClick={() => fillFromString(pasted)} disabled={!pasted.trim()}>Split</button>
        </div>
      ) : null}

      {split ? (
        <div className={styles.rows}>
          {rows.map((row, index) => (
            <div key={index} className={styles.row}>
              {urlParts ? (
                <div className={styles.schemeBox}>
                  <label className={styles.label} htmlFor={`${id}-scheme`}>Scheme</label>
                  <select
                    id={`${id}-scheme`}
                    className={styles.input}
                    value={scheme}
                    onChange={(event) => {
                      touch();
                      setScheme(event.target.value);
                    }}
                  >
                    <option value="http">http</option>
                    <option value="https">https</option>
                  </select>
                </div>
              ) : null}
              <div className={styles.hostBox}>
                <label className={styles.label} htmlFor={`${id}-host-${index}`}>{mode === "hostports" ? `Broker ${index + 1} host` : "Host"}</label>
                <input
                  id={`${id}-host-${index}`}
                  className={styles.input}
                  type="text"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={example}
                  value={row.host}
                  onChange={(event) => editRow(index, { host: event.target.value.replace(/\s+/g, "") })}
                />
              </div>
              <div className={styles.portBox}>
                <label className={styles.label} htmlFor={`${id}-port-${index}`}>Port</label>
                <input
                  id={`${id}-port-${index}`}
                  className={styles.input}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={row.port}
                  onChange={(event) => editRow(index, { port: event.target.value.replace(/\D/g, "").slice(0, MAX_PORT_DIGITS) })}
                />
              </div>
              {mode === "hostports" && rows.length > 1 ? (
                <button
                  type="button"
                  className={styles.remove}
                  onClick={() => {
                    touch();
                    setRows((now) => now.filter((_, i) => i !== index));
                  }}
                  aria-label={`Remove broker ${index + 1}`}
                >
                  ×
                </button>
              ) : null}
            </div>
          ))}
          {mode === "hostports" && rows.length < MAX_ROWS ? (
            <button
              type="button"
              className={styles.add}
              onClick={() => {
                touch();
                setRows((now) => [...now, emptyRow()]);
              }}
            >
              + Add another broker
            </button>
          ) : null}
        </div>
      ) : (
        <>
          <label className={styles.label} htmlFor={id}>{label}</label>
          <input
            id={id}
            className={styles.input}
            type="text"
            inputMode="url"
            placeholder={example}
            autoComplete="off"
            spellCheck={false}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              touch();
            }}
          />
        </>
      )}

      {credentials ? (
        <div className={styles.login}>
          <Field id={`${id}-username`} label="Username" type="text" autoComplete="off" icon={<UserIcon />} value={username} onChange={(next) => { setUsername(next); touch(); }} />
          <Field
            id={`${id}-password`}
            label="Password"
            type="password"
            autoComplete="new-password"
            icon={<LockIcon />}
            value={password}
            onChange={(next) => { setPassword(next); touch(); }}
            help={info.passwordSet ? "A password is set. Leave empty to keep it." : "No password is set."}
          />
        </div>
      ) : null}

      <p className={styles.default}>
        Deployed setting: <code>{info.defaultUrl || "not set"}</code>
        {info.customised ? <b className={styles.custom}> · changed</b> : null}
      </p>
      <div className={styles.actions}>
        {message ? <span className={message.ok ? styles.ok : styles.error} role="status">{message.text}</span> : <span />}
        <span className={styles.buttons}>
          <button type="button" className={styles.secondary} onClick={test} disabled={busy}>{busy ? "Working…" : "Test connection"}</button>
          <button type="button" className={styles.secondary} onClick={reset} disabled={busy || !info.customised}>Reset to default</button>
          <button type="submit" className={styles.primary} disabled={!canSave}>{busy ? "Checking…" : "Check and save"}</button>
        </span>
      </div>
    </form>
  );
}
