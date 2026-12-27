"use client";

import { useEffect, useState } from "react";

import { ENDPOINTS } from "@/lib/constants";
import type { ConnectionInfo } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { DB_SWITCHED } from "./ConnectionCard";
import ConnectionRow from "./ConnectionRow";
import { providerName } from "./StandbyDatabaseCard";
import TestPanel from "./TestPanel";

const STATUS_TEXT: Record<ConnectionInfo["status"], string> = { UP: "Answering", DOWN: "Not answering", NOT_CONFIGURED: "Not configured", OFF: "Inactive" };

// The second Redis, set on the server: a row with its own Active / Inactive switch. It is used while the first Redis is inactive.
export default function SecondRedisCard() {
  const { data, reload } = useApi<ConnectionInfo>(ENDPOINTS.environment.redis.get, {});
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  useEffect(() => {
    window.addEventListener(DB_SWITCHED, reload);
    return () => window.removeEventListener(DB_SWITCHED, reload);
  }, [reload]);
  if (!data || !data.secondUrl) return null;

  const status = data.secondStatus ?? "NOT_CONFIGURED";
  const enabled = data.secondEnabled !== false;
  function test() {
    setChecking(true);
    setResult(null);
    reload();
    setTimeout(() => {
      setChecking(false);
      setResult("Checked just now. The state shown above is the answer.");
    }, 1500);
  }

  return (
    <ConnectionRow
      id="redis-second"
      name={providerName(data.secondUrl)}
      note={data.secondServing ? "Redis, in use now: the other Redis is inactive" : "Redis, used while the other Redis is inactive"}
      value={`${data.secondUrl}${data.secondUsername ? ` · ${data.secondUsername}` : ""}`}
      statusText={STATUS_TEXT[status]}
      up={status === "UP"}
      enabled={enabled}
      switchEndpoint={ENDPOINTS.environment.redis.active}
      switchBody={{ key: "second" }}
      offNote="Inactive: this Redis is not used."
      onChanged={reload}
    >
      <TestPanel detail={`Address ${data.secondUrl}. The password stays on the server.`} status={status} enabled={enabled} checking={checking} result={result} onTest={test} />
    </ConnectionRow>
  );
}
