"use client";

import { ReactNode, useEffect, useState } from "react";

import { ENDPOINTS } from "@/lib/constants";
import type { ConnectionInfo, KafkaClustersInfo } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import ConnectionCard, { DB_SWITCHED } from "./ConnectionCard";
import KafkaClustersCard from "./KafkaClustersCard";
import { providerName } from "./StandbyDatabaseCard";
import styles from "./ConnectionCard.module.css";

// A generic card (Database, Cache) for the connections of one kind. Closed, it shows the one in use now; open, it lists every connection one by one.
function Group({ id, title, hint, serving, status, children }: { id: string; title: string; hint: string; serving: string; status: ConnectionInfo["status"] | "NONE"; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const up = status === "UP";
  return (
    <section className={`${styles.item} ${open ? styles.open : ""}`}>
      <div className={styles.head}>
        <button type="button" className={styles.summary} aria-expanded={open} aria-controls={id} onClick={() => setOpen((now) => !now)}>
          <span className={styles.name}>
            <b>{title}</b>
            <small>{hint}</small>
          </span>
          <span className={styles.value}>{serving}</span>
          <span className={`${styles.status} ${up ? styles.up : styles.down}`}>{status === "NONE" ? "None active" : up ? "Active" : "Not answering"}</span>
          <span className={styles.edit}>{open ? "Close" : "Open"}</span>
        </button>
      </div>
      <div id={id} hidden={!open}>{children}</div>
    </section>
  );
}

function useSwitched(reload: () => void) {
  useEffect(() => {
    window.addEventListener(DB_SWITCHED, reload);
    return () => window.removeEventListener(DB_SWITCHED, reload);
  }, [reload]);
}

export function DatabaseGroupCard({ children }: { children: ReactNode }) {
  const main = useApi<ConnectionInfo>(ENDPOINTS.environment.postgres.get, {});
  const standby = useApi<ConnectionInfo>(ENDPOINTS.environment.postgresStandby.get, {});
  useSwitched(() => { main.reload(); standby.reload(); });
  let serving = "Checking…";
  let status: ConnectionInfo["status"] | "NONE" = "NONE";
  if (main.data && standby.data) {
    if (standby.data.secondServing) { serving = `${standby.data.secondUrl} · ${providerName(standby.data.secondUrl)}`; status = standby.data.secondStatus ?? "DOWN"; }
    else if (standby.data.customised) { serving = `${standby.data.url} · ${providerName(standby.data.url)}`; status = standby.data.status; }
    else if (main.data.enabled !== false) { serving = `${main.data.url} · BFF server DB`; status = main.data.status; }
    else serving = "The main database is inactive";
  }
  return <Group id="group-database" title="Database" hint="Postgres: BFF server and standbys" serving={serving} status={status}>{children}</Group>;
}

export function CacheGroupCard({ children }: { children: ReactNode }) {
  const { data, reload } = useApi<ConnectionInfo>(ENDPOINTS.environment.redis.get, {});
  useSwitched(reload);
  let serving = "Checking…";
  let status: ConnectionInfo["status"] | "NONE" = "NONE";
  if (data) {
    if (data.enabled !== false) { serving = `${data.url} · ${providerName(data.url)}`; status = data.status; }
    else if (data.secondUrl && data.secondEnabled !== false) { serving = `${data.secondUrl} · ${providerName(data.secondUrl)}`; status = data.secondStatus ?? "DOWN"; }
    else serving = "Both Redis connections are inactive";
  }
  return <Group id="group-cache" title="Cache" hint="Redis: cache and limits" serving={serving} status={status}>{children}</Group>;
}

export function StreamGroupCard({ children }: { children?: ReactNode }) {
  const { data, reload } = useApi<ConnectionInfo>(ENDPOINTS.environment.kafka.get, {});
  const extra = useApi<KafkaClustersInfo>(ENDPOINTS.kafkaClusters.get, {});
  useSwitched(() => { reload(); extra.reload(); });
  let serving = "Checking…";
  let status: ConnectionInfo["status"] | "NONE" = "NONE";
  if (data && extra.data) {
    const running = extra.data.clusters.find((cluster) => cluster.enabled);
    if (data.enabled !== false) { serving = `${data.url} · ${providerName(data.url)}`; status = data.status; }
    else if (running) { serving = `${running.servers} · ${running.name}`; status = running.status; }
    else serving = "Every Kafka is inactive";
  }
  const deployed = data ? (
    <ConnectionCard
      title={providerName(data.url)}
      hint="Kafka, deployed"
      mode="hostports"
      credentials
      paste="kafka"
      example="broker.example.com"
      endpoints={ENDPOINTS.environment.kafka}
      offNote="Inactive: the BSS does not connect to Kafka. The same work is done by direct internal calls until it is switched on again."
    />
  ) : null;
  return <Group id="group-stream" title="Event stream" hint="Kafka clusters" serving={serving} status={status}><>{data ? <KafkaClustersCard main={data} deployed={deployed} /> : null}{children}</></Group>;
}
