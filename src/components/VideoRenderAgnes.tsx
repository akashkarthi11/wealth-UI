"use client";

import { useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";

import Button from "./Button";
import Chip from "./Chip";
import kit from "./Kit.module.css";
import Panel from "./Panel";
import styles from "./VideoAi.module.css";
import shared from "./VideoChannels.module.css";
import own from "./VideoRenderCloud.module.css";

// data is missing while the server is older than this screen.
interface AgnesAnswer { ok: boolean; note?: string | null; data?: { ready?: boolean; model?: string; accepted?: boolean } }

// Agnes AI: an outside service that makes an AI clip of a character from the server, with a key kept on the server.
export default function VideoRenderAgnes() {
  const [state, setState] = useState<AgnesAnswer["data"] | null>(null);
  const [failed, setFailed] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  async function ask(check: boolean) {
    const result = await apiPost<AgnesAnswer>(ENDPOINTS.videoIdeas.characters, { call: "agnes", data: { check } });
    if (!result.ok || !result.data?.data || typeof result.data.data.ready !== "boolean") {
      setFailed(result.error || "Agnes AI could not be loaded.");
      return;
    }
    setFailed("");
    setState(result.data.data);
    if (check) setNote(result.data.note || "");
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void ask(false);
  }, []);

  return (
    <Panel title="Agnes AI" hint="AI clips made by an outside service">
      {failed ? <p className={kit.note}>{failed}</p> : !state ? <p className={kit.note}>Reading…</p> : (
        <div className={own.account}>
          <div className={own.who}>
            <div>
              <b>Agnes AI</b>
              <small>{state.ready ? `key kept on the server · model ${state.model}` : "no key on the server"}</small>
            </div>
            <Chip tone={state.ready ? undefined : "warn"}>{state.ready ? "Ready" : "No key"}</Chip>
          </div>
          <p className={kit.note}>Makes one AI trial clip of a character, with no laptop and no Kaggle: open Characters, then AI video trial, then &quot;Make one with Agnes AI&quot;. The first image ticked for AI video is sent to Agnes AI for it.</p>
          {state.ready ? null : <p className={kit.note}>The key is put on the server by hand; it is never typed or shown here.</p>}
          <p className={shared.actions}>
            <Button small onClick={() => { setBusy(true); setNote(""); void ask(true).finally(() => setBusy(false)); }} disabled={busy || !state.ready}>{busy ? "Checking…" : "Check the key"}</Button>
          </p>
          <p className={`${kit.note} ${styles.status}`} role="status">{note}</p>
        </div>
      )}
    </Panel>
  );
}
