"use client";

import { FormEvent, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatStamp } from "@/lib/format";
import type { Provider } from "@/lib/types";

import cardStyles from "./ConnectionCard.module.css";
import Field from "./Field";
import { LockIcon, RefreshIcon } from "./icons";
import styles from "./ProviderCard.module.css";

const PRIORITY_MAX = 99;
const BROKER = "angel-one";
export const AGENT_CHOICE_PREFIX = "ai-agent-";
export const sameAddress = (a: string, b: string) => a.trim().replace(/\/+$/, "").toLowerCase() === b.trim().replace(/\/+$/, "").toLowerCase();

function statusOf(provider: Provider): { text: string; tone: "up" | "down" | "idle" } {
  if (provider.status === "ok") return { text: "Connected", tone: "up" };
  if (provider.status === "failed") return { text: "Failed", tone: "down" };
  return { text: "Not tested", tone: "idle" };
}

// One third-party service as a compact row; its form opens under it: address, API key (kept encrypted, never shown), on/off, priority, Test connection.
// open and onToggle let the list keep one row open at a time; without them the row keeps its own state.
export default function ProviderCard({ provider, onChanged, open: openFromList, onToggle, inUseAgent }: { provider: Provider; onChanged: () => void; open?: boolean; onToggle?: () => void; inUseAgent?: Provider }) {
  const [ownOpen, setOwnOpen] = useState(false);
  const agentChoice = provider.provider.startsWith(AGENT_CHOICE_PREFIX) && inUseAgent !== undefined;
  const open = openFromList ?? ownOpen;
  const toggle = onToggle ?? (() => setOwnOpen((now) => !now));
  const status = statusOf(provider);
  const panelId = `provider-${provider.provider}`;
  return (
    <section className={`${cardStyles.item} ${open ? cardStyles.open : ""}`}>
      <div className={cardStyles.head}>
      <button type="button" className={cardStyles.summary} aria-expanded={open} aria-controls={panelId} onClick={toggle}>
        <span className={cardStyles.name}>
          <b>{provider.label}</b>
          <small>{provider.provider} · priority {provider.priority}</small>
        </span>
        <span className={cardStyles.value}>{provider.keySet ? `key ••••${provider.keyHint ?? ""} · ` : "no key · "}{provider.baseUrl}</span>
        <span className={`${cardStyles.status} ${status.tone === "up" ? cardStyles.up : status.tone === "down" ? cardStyles.down : ""}`}>{status.text}</span>
        <span className={cardStyles.edit}>{open ? "Close" : "Edit"}</span>
      </button>
      {agentChoice ? <UseAgent agent={provider} inUse={inUseAgent} onChanged={onChanged} /> : <ProviderSwitch provider={provider} onChanged={onChanged} />}
      </div>
      {/* Kept mounted while closed, so what was typed is not lost; the key carries what is saved, so the fields start from it after a save. */}
      <div id={panelId} hidden={!open}>
        <Editor
          key={`${provider.label}|${provider.baseUrl}|${provider.enabled}|${provider.priority}|${provider.keyHint}|${provider.autoFetch}|${(provider.extraSet ?? []).join(",")}`}
          provider={provider}
          onChanged={onChanged}
        />
      </div>
    </section>
  );
}

// The Active / Inactive switch for every service, in the row and always using what is saved (not unsaved edits).
function ProviderSwitch({ provider, onChanged }: { provider: Provider; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const broker = provider.provider === BROKER;

  // Saves the same settings with only the on/off switch flipped; an empty key and no login values keep what is stored.
  async function toggle() {
    const turnOn = !provider.enabled;
    setBusy(true);
    setMessage(null);
    const body = {
      provider: provider.provider,
      label: provider.label,
      baseUrl: provider.baseUrl,
      apiKey: "",
      enabled: turnOn,
      priority: provider.priority,
      ...(broker ? { extra: {}, autoFetch: provider.autoFetch } : {}),
    };
    const result = await apiPost<Provider>(ENDPOINTS.admin.providersSave, body);
    setBusy(false);
    setMessage(result.ok ? { ok: true, text: turnOn ? "Active: this service is in use." : "Inactive: this service is not used." } : { ok: false, text: result.error });
    onChanged();
  }

  return (
    <>
      <div className={cardStyles.switchCell}>
        <button
          type="button"
          role="switch"
          aria-checked={provider.enabled}
          aria-label={provider.enabled ? "Active. Turn off" : "Inactive. Turn on"}
          className={`${cardStyles.switch} ${provider.enabled ? cardStyles.switchOn : ""}`}
          onClick={toggle}
          disabled={busy}
          title="Turns this service on or off with the saved settings"
        >
          <span className={cardStyles.track} aria-hidden="true"><i className={cardStyles.thumb} /></span>
          <span className={cardStyles.switchText}>{busy ? "Saving…" : provider.enabled ? "Active" : "Inactive"}</span>
        </button>
      </div>
      {message ? <span className={`${cardStyles.switchMessage} ${message.ok ? cardStyles.ok : cardStyles.error}`} role="status">{message.text}</span> : null}
    </>
  );
}

// Puts an agent in use: the in-use row takes its address and (on the BSS) its saved key.
export function switchAgent(inUse: Provider, agent: Provider) {
  return apiPost<Provider>(ENDPOINTS.admin.providersSave, { provider: inUse.provider, label: inUse.label, baseUrl: agent.baseUrl, apiKey: "", copyKeyFrom: agent.provider, enabled: true, priority: inUse.priority });
}

// "Use this agent": the in-use row (ai-agent) takes this agent's address and its saved key; the BSS follows that row. Switching back is the same click on the other agent.
function UseAgent({ agent, inUse, onChanged }: { agent: Provider; inUse?: Provider; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const current = Boolean(inUse && inUse.enabled && sameAddress(inUse.baseUrl, agent.baseUrl));

  async function use() {
    if (!inUse) return;
    setBusy(true);
    setMessage(null);
    const result = await switchAgent(inUse, agent);
    setBusy(false);
    setMessage(result.ok ? { ok: true, text: `Now using ${agent.label}. Press Test connection on it to check.` } : { ok: false, text: result.error });
    onChanged();
  }

  return (
    <>
      <div className={cardStyles.switchCell}>
        {current ? (
          <span className={`${cardStyles.status} ${cardStyles.up}`}>In use</span>
        ) : (
          <button type="button" className={cardStyles.secondary} onClick={use} disabled={busy || !agent.keySet || !inUse} title={agent.keySet ? "Make the app use this AI agent" : "Save a key for this agent first"}>
            {busy ? "Switching…" : "Use this agent"}
          </button>
        )}
      </div>
      {message ? <span className={`${cardStyles.switchMessage} ${message.ok ? cardStyles.ok : cardStyles.error}`} role="status">{message.text}</span> : null}
    </>
  );
}

// The broker's manual refresh, one compact line under its row; it uses what is saved, not unsaved edits.
function FetchLine({ provider, onChanged }: { provider: Provider; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function fetchNow() {
    setBusy(true);
    setMessage(null);
    const result = await apiPost<Provider>(ENDPOINTS.admin.providersFetch, { provider: provider.provider });
    setBusy(false);
    setMessage(result.ok ? { ok: true, text: `Fetched: ${result.data?.lastFetchNote ?? "done"}.` } : { ok: false, text: result.error });
    onChanged();
  }

  return (
    <div className={styles.fetchRow}>
      <button type="button" className={styles.fetchButton} onClick={fetchNow} disabled={busy} title="Fetches with the saved settings, not unsaved edits">
        <RefreshIcon />
        {busy ? "Fetching…" : "Fetch now"}
      </button>
      {message ? (
        <span className={message.ok ? cardStyles.ok : cardStyles.error} role="status">{message.text}</span>
      ) : (
        <span className={styles.checked}>{provider.lastFetchAt ? `Last fetch ${formatStamp(provider.lastFetchAt)}: ${provider.lastFetchNote ?? ""}` : "No fetch yet."}</span>
      )}
    </div>
  );
}

function Editor({ provider, onChanged }: { provider: Provider; onChanged: () => void }) {
  const [label, setLabel] = useState(provider.label);
  const [baseUrl, setBaseUrl] = useState(provider.baseUrl);
  const [apiKey, setApiKey] = useState("");
  const [enabled, setEnabled] = useState(provider.enabled);
  const [priority, setPriority] = useState(String(provider.priority));
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [autoFetch, setAutoFetch] = useState(provider.autoFetch);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const broker = provider.provider === BROKER;
  const entered = Object.fromEntries(Object.entries(extra).filter(([, value]) => value.trim() !== ""));

  const changed =
    label.trim() !== provider.label ||
    baseUrl.trim() !== provider.baseUrl ||
    apiKey !== "" ||
    enabled !== provider.enabled ||
    priority !== String(provider.priority) ||
    Object.keys(entered).length > 0 ||
    autoFetch !== provider.autoFetch;
  const valid = label.trim() !== "" && baseUrl.trim() !== "" && Number(priority) >= 1 && Number(priority) <= PRIORITY_MAX;

  async function run(kind: string, endpoint: string, body: unknown, done: string) {
    setBusy(kind);
    setMessage(null);
    const result = await apiPost<Provider>(endpoint, body);
    setBusy("");
    if (result.ok) {
      setMessage({ ok: true, text: done });
      onChanged();
    } else {
      setMessage({ ok: false, text: result.error });
    }
    return result;
  }

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!changed || !valid || busy) return;
    const body = { provider: provider.provider, label: label.trim(), baseUrl: baseUrl.trim(), apiKey, enabled, priority: Number(priority), ...(broker ? { extra: entered, autoFetch } : {}) };
    void run("save", ENDPOINTS.admin.providersSave, body, "Saved.");
  };

  async function test() {
    const result = await run("test", ENDPOINTS.admin.providersTest, { provider: provider.provider }, "");
    if (result.ok) {
      setMessage(result.data?.status === "ok" ? { ok: true, text: "Connected: the service answered." } : { ok: false, text: "Failed: the service did not accept the request. Check the address and the key." });
    }
  }

  async function remove() {
    const result = await run("remove", ENDPOINTS.admin.providersRemove, { provider: provider.provider }, "Removed.");
    if (!result.ok) setConfirmRemove(false);
  }

  const id = `provider-${provider.provider}`;
  return (
    <form className={cardStyles.body} onSubmit={save} noValidate>
      <div className={styles.grid}>
        <div>
          <label className={cardStyles.label} htmlFor={`${id}-label`}>Name</label>
          <input id={`${id}-label`} className={cardStyles.input} type="text" autoComplete="off" value={label} onChange={(event) => { setLabel(event.target.value); setMessage(null); }} />
        </div>
        <div className={styles.priority}>
          <label className={cardStyles.label} htmlFor={`${id}-priority`}>Priority</label>
          <input
            id={`${id}-priority`}
            className={cardStyles.input}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={priority}
            onChange={(event) => { setPriority(event.target.value.replace(/\D/g, "").slice(0, 2)); setMessage(null); }}
          />
        </div>
      </div>
      <label className={cardStyles.label} htmlFor={`${id}-url`}>Address</label>
      <input id={`${id}-url`} className={cardStyles.input} type="text" inputMode="url" autoComplete="off" spellCheck={false} value={baseUrl} onChange={(event) => { setBaseUrl(event.target.value); setMessage(null); }} />
      {broker ? <p className={styles.checked}>Angel One is a per-user connection: each user saves their own login in Connections &gt; Mine and fetches in To review &gt; From Angel One. Only the address and the switches are set here. The price history below is the one common thing here.</p> : <div className={styles.keyRow}>
        <Field
          id={`${id}-key`}
          label="API key"
          type="password"
          autoComplete="new-password"
          icon={<LockIcon />}
          value={apiKey}
          onChange={(next) => { setApiKey(next); setMessage(null); }}
          help={provider.keySet ? `A key is saved (ends ${provider.keyHint ?? "…"}). Leave empty to keep it.` : "No key saved. It is stored encrypted and never shown again."}
        />
      </div>}
      <label className={styles.switch}>
        <input type="checkbox" checked={enabled} onChange={(event) => { setEnabled(event.target.checked); setMessage(null); }} />
        <span>Use this provider</span>
      </label>
      <p className={styles.checked}>
        {provider.checkedAt ? `Last tested ${formatStamp(provider.checkedAt)}.` : "Not tested since it was last changed."}
        {changed ? " Save your changes before testing." : ""}
      </p>
      <div className={cardStyles.actions}>
        {message ? <span className={message.ok ? cardStyles.ok : cardStyles.error} role="status">{message.text}</span> : <span />}
        <span className={cardStyles.buttons}>
          {confirmRemove ? (
            <>
              <button type="button" className={styles.danger} onClick={remove} disabled={Boolean(busy)}>{busy === "remove" ? "Removing…" : "Yes, remove"}</button>
              <button type="button" className={cardStyles.secondary} onClick={() => setConfirmRemove(false)}>Keep</button>
            </>
          ) : (
            <button type="button" className={cardStyles.secondary} onClick={() => setConfirmRemove(true)} disabled={Boolean(busy)}>Remove</button>
          )}
          <button type="button" className={cardStyles.secondary} onClick={test} disabled={Boolean(busy) || changed}>{busy === "test" ? "Testing…" : "Test connection"}</button>
          <button type="submit" className={cardStyles.primary} disabled={Boolean(busy) || !changed || !valid}>{busy === "save" ? "Saving…" : "Save"}</button>
        </span>
      </div>
    </form>
  );
}
