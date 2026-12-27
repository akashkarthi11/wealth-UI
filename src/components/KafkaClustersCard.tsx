"use client";

import { FormEvent, ReactNode, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import type { ConnectionInfo, KafkaClusterInfo, KafkaClustersInfo } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import pick from "./AddAccountForm.module.css";
import ConfirmDialog from "./ConfirmDialog";
import StateMessage from "./StateMessage";
import ConnectionRow from "./ConnectionRow";
import { providerName } from "./StandbyDatabaseCard";
import styles from "./KafkaClustersCard.module.css";

const MECHANISMS = ["SCRAM-SHA-256", "SCRAM-SHA-512", "PLAIN"] as const;
const MAIN = "main";
const MAX_EXTRA = 5;
const STATUS_TEXT: Record<ConnectionInfo["status"], string> = { UP: "Connected", DOWN: "Not answering", OFF: "Off", NOT_CONFIGURED: "Not set" };

interface Draft {
  name: string;
  servers: string;
  mechanism: string;
  username: string;
  password: string;
  caPath: string;
  enabled: boolean;
  isNew: boolean;
}

const blank = (): Draft => ({ name: "", servers: "", mechanism: "SCRAM-SHA-256", username: "", password: "", caPath: "", enabled: true, isNew: true });
const tone = (status: ConnectionInfo["status"]) => (status === "UP" ? styles.up : status === "DOWN" ? styles.down : "");

// The overview at the top of the Kafka card: every Kafka (the deployed one first), an add form, and the Kafka each purpose is sent to. A blank password keeps the saved one.
export default function KafkaClustersCard({ main, deployed }: { main: ConnectionInfo; deployed?: ReactNode }) {
  const { data, loading, error, reload } = useApi<KafkaClustersInfo>(ENDPOINTS.kafkaClusters.get, {});
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  if (loading && !data) return <div className={styles.wrap}><StateMessage kind="loading" text="Checking the Kafka list…" /></div>;
  if (error || !data) return <div className={styles.wrap}><StateMessage kind="error" text={error || "The Kafka list could not be loaded."} onRetry={reload} /></div>;

  async function send(endpoint: string, body: unknown, done: string) {
    setBusy(true);
    setMessage(null);
    const result = await apiPost<KafkaClustersInfo>(endpoint, body);
    setBusy(false);
    if (result.ok) {
      setMessage({ ok: true, text: done });
      setDraft(null);
      reload();
    } else {
      setMessage({ ok: false, text: result.error });
    }
  }

  const edit = (cluster: KafkaClusterInfo) =>
    setDraft({ name: cluster.name, servers: cluster.servers, mechanism: cluster.mechanism, username: cluster.username, password: "", caPath: cluster.caPath, enabled: cluster.enabled, isNew: false });

  const change = (patch: Partial<Draft>) => {
    setDraft((now) => (now ? { ...now, ...patch } : now));
    setMessage(null);
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft || busy) return;
    const body = {
      name: draft.name.trim(),
      servers: draft.servers.trim(),
      mechanism: draft.mechanism,
      username: draft.username.trim(),
      password: draft.password === "" ? null : draft.password,
      caPath: draft.caPath.trim(),
      enabled: draft.enabled,
    };
    void send(ENDPOINTS.kafkaClusters.save, body, "Saved. The Kafka answered the test.");
  };

  const choices = [MAIN, ...data.clusters.map((cluster) => cluster.name)];
  const full = data.clusters.length >= MAX_EXTRA;

  return (
    <div className={styles.wrap}>
      <div className={styles.head}>
        <h4 className={styles.title}>Connected Kafka</h4>
        <button type="button" className={styles.small} disabled={busy || full || draft !== null} onClick={() => setDraft(blank())}>+ Add a Kafka</button>
      </div>
      <p className={styles.sub}>{full ? `The limit of ${MAX_EXTRA} extra Kafka is reached.` : "Add another Kafka, then choose below which Kafka each kind of event goes to."}</p>

      <ul className={styles.list}>
        {deployed ? <li className={styles.rowItem}>{deployed}</li> : null}
        {data.clusters.map((cluster) => (
          <li key={cluster.name} className={styles.rowItem}>
            <ConnectionRow
              id={`kafka-${cluster.name}`}
              name={cluster.name}
              note={`Kafka, ${cluster.mechanism}`}
              value={cluster.servers}
              statusText={STATUS_TEXT[cluster.status]}
              up={cluster.status === "UP"}
              enabled={cluster.enabled}
              switchEndpoint={ENDPOINTS.kafkaClusters.save}
              switchBody={{ name: cluster.name, servers: cluster.servers, mechanism: cluster.mechanism, username: cluster.username, password: null, caPath: cluster.caPath }}
              offNote="Inactive: this Kafka is not used."
              onChanged={reload}
            >
              <div className={styles.rowButtons}>
                <button type="button" className={styles.small} disabled={busy} onClick={() => edit(cluster)}>Edit</button>
                <button type="button" className={`${styles.small} ${styles.danger}`} disabled={busy} onClick={() => setRemoving(cluster.name)}>Remove</button>
              </div>
            </ConnectionRow>
          </li>
        ))}
        {data.clusters.length === 0 ? <li className={styles.empty}>No extra Kafka yet.</li> : null}
      </ul>

      {draft ? (
        <form className={styles.form} onSubmit={save} noValidate>
          <label htmlFor="kafka-x-name">
            <span className={pick.label}>Name (lowercase letters, numbers, dashes)</span>
            <input id="kafka-x-name" className={pick.input} type="text" value={draft.name} maxLength={30} disabled={!draft.isNew} onChange={(event) => change({ name: event.target.value })} />
          </label>
          <label htmlFor="kafka-x-mech">
            <span className={pick.label}>Login type</span>
            <select id="kafka-x-mech" className={pick.input} value={draft.mechanism} onChange={(event) => change({ mechanism: event.target.value })}>
              {MECHANISMS.map((mechanism) => <option key={mechanism} value={mechanism}>{mechanism}</option>)}
            </select>
          </label>
          <label htmlFor="kafka-x-servers" className={styles.full}>
            <span className={pick.label}>Server address (host:port, comma between several)</span>
            <input id="kafka-x-servers" className={pick.input} type="text" value={draft.servers} maxLength={300} placeholder="broker.example.com:9092" onChange={(event) => change({ servers: event.target.value })} />
          </label>
          <label htmlFor="kafka-x-user">
            <span className={pick.label}>Username</span>
            <input id="kafka-x-user" className={pick.input} type="text" autoComplete="off" value={draft.username} maxLength={100} onChange={(event) => change({ username: event.target.value })} />
          </label>
          <label htmlFor="kafka-x-pass">
            <span className={pick.label}>Password {draft.isNew ? "" : "(blank keeps the saved one)"}</span>
            <input id="kafka-x-pass" className={pick.input} type="password" autoComplete="new-password" value={draft.password} maxLength={200} onChange={(event) => change({ password: event.target.value })} />
          </label>
          <label htmlFor="kafka-x-ca" className={styles.full}>
            <span className={pick.label}>Certificate file on the server (optional, only for a private certificate)</span>
            <input id="kafka-x-ca" className={pick.input} type="text" value={draft.caPath} maxLength={200} placeholder="/etc/wealth/ca.pem" onChange={(event) => change({ caPath: event.target.value })} />
          </label>
          <label htmlFor="kafka-x-on" className={`${styles.check} ${styles.full}`}>
            <input id="kafka-x-on" type="checkbox" checked={draft.enabled} onChange={(event) => change({ enabled: event.target.checked })} /> Use this Kafka
          </label>
          <div className={styles.formActions}>
            <span className={pick.label}>Saving tests the connection first; nothing is saved if it does not answer.</span>
            <span className={styles.rowButtons}>
              <button type="button" className={styles.small} disabled={busy} onClick={() => setDraft(null)}>Cancel</button>
              <button type="submit" className={styles.small} disabled={busy || !draft.name.trim() || !draft.servers.trim()}>{busy ? "Testing…" : "Test and save"}</button>
            </span>
          </div>
        </form>
      ) : null}

      <div className={styles.head}>
        <h4 className={styles.title}>Where events go</h4>
      </div>
      <p className={styles.sub}>Pick the Kafka for each kind of event. The topic must already exist on that Kafka.</p>
      <ul className={styles.purposes}>
        {data.purposes.map((purpose) => (
          <li key={purpose.purpose} className={styles.purpose}>
            <span className={styles.purposeName}>
              {purpose.purpose}
              {purpose.wired ? null : <span className={styles.later}>Not used yet</span>}
              <span className={styles.topic}>{purpose.topic}</span>
            </span>
            <select
              aria-label={`Kafka for ${purpose.purpose}`}
              className={pick.input}
              value={purpose.cluster || MAIN}
              disabled={busy}
              onChange={(event) => void send(ENDPOINTS.kafkaClusters.purpose, { purpose: purpose.purpose, cluster: event.target.value }, "Saved.")}
            >
              {choices.map((choice) => <option key={choice} value={choice}>{choice === MAIN ? providerName(main.url) : choice}</option>)}
            </select>
          </li>
        ))}
      </ul>
      {removing ? (
        <ConfirmDialog
          title={`Remove the Kafka ${removing}?`}
          confirmLabel="Remove"
          danger
          onConfirm={() => { const name = removing; setRemoving(""); void send(ENDPOINTS.kafkaClusters.remove, { name }, "Removed. Its purposes use the deployed Kafka again."); }}
          onCancel={() => setRemoving("")}
        >
          <p>Its saved address and login are deleted. Events sent to it use the deployed Kafka again.</p>
        </ConfirmDialog>
      ) : null}
      {message ? <p className={`${styles.message} ${message.ok ? styles.up : styles.down}`} role="status">{message.text}</p> : null}
    </div>
  );
}
