"use client";

import { useEffect, useState } from "react";

import { ENDPOINTS } from "@/lib/constants";
import type { ConnectionInfo } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { DB_SWITCHED } from "./ConnectionCard";
import styles from "./ConnectionCard.module.css";
import ConnectionRow from "./ConnectionRow";
import StateMessage from "./StateMessage";
import TestPanel from "./TestPanel";

const STATUS_TEXT: Record<ConnectionInfo["status"], string> = { UP: "Answering", DOWN: "Not answering", NOT_CONFIGURED: "Not configured", OFF: "Inactive" };

// The service name is read from the host: the name before the domain ending (neon.tech gives Neon, aivencloud.com gives Aiven). No provider is written into the code.
export function providerName(address?: string): string {
  const host = (address ?? "").split(":")[0];
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return "BFF server";
  const parts = (address ?? "").split(":")[0].split(".");
  const label = (parts.length >= 2 ? parts[parts.length - 2] : parts[0] ?? "").replace(/cloud$/i, "");
  return label ? label.charAt(0).toUpperCase() + label.slice(1) : "Standby";
}

interface RowProps {
  id: string;
  name: string;
  note: string;
  address: string;
  login: string;
  status: ConnectionInfo["status"];
  enabled: boolean;
  extraBody?: Record<string, string>;
  onChanged: () => void;
}

// One standby: a row with its own switch; open it to test the connection.
function StandbyRow({ id, name, note, address, login, status, enabled, extraBody, onChanged }: RowProps) {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  function test() {
    setChecking(true);
    setResult(null);
    onChanged();
    setTimeout(() => {
      setChecking(false);
      setResult("Checked just now. The state shown above is the answer.");
    }, 1500);
  }

  return (
    <ConnectionRow id={id} name={name} note={note} value={`${address} · ${login}`} statusText={STATUS_TEXT[status]} up={status === "UP"} enabled={enabled} switchEndpoint={ENDPOINTS.environment.postgresStandby.active} switchBody={extraBody} offNote="Inactive: this standby is not refreshed and the BSS will not switch to it by itself." onChanged={onChanged}>
      <TestPanel detail={`Address ${address}, sign-in ${login}. The password stays on the server.`} status={status} enabled={enabled} checking={checking} result={result} onTest={test} />
    </ConnectionRow>
  );
}

// The standby databases next to the main one: each is read only, has its own switch and can be tested. They are set on the server.
export default function StandbyDatabaseCard() {
  const { data, loading, error, reload } = useApi<ConnectionInfo>(ENDPOINTS.environment.postgresStandby.get, {});
  useEffect(() => {
    window.addEventListener(DB_SWITCHED, reload);
    return () => window.removeEventListener(DB_SWITCHED, reload);
  }, [reload]);
  if (loading && !data) return <div className={styles.item}><StateMessage kind="loading" text="Checking the standby databases…" /></div>;
  if (error || !data) return <div className={styles.item}><StateMessage kind="error" text={error || "The standby databases could not be checked."} onRetry={reload} /></div>;

  return (
    <div>
      {data.url ? (
        <StandbyRow id="standby-first" name={providerName(data.url)} note={data.customised ? "In use now, read only: the main database is not answering" : "Read-only copy of the main database"} address={data.url} login={data.username ?? ""} status={data.status} enabled={data.enabled !== false} onChanged={reload} />
      ) : null}
      {data.secondUrl ? (
        <StandbyRow id="standby-second" name={providerName(data.secondUrl)} note={data.secondServing ? "In use now, read only: the main database and the other standby are not answering" : "Read-only copy, used when the other standby does not answer"} address={data.secondUrl} login={data.secondUsername ?? ""} status={data.secondStatus ?? "NOT_CONFIGURED"} enabled={data.secondEnabled !== false} extraBody={{ key: "second" }} onChanged={reload} />
      ) : null}
    </div>
  );
}
