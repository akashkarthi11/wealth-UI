"use client";

import { type ChangeEvent, type DragEvent, useRef, useState } from "react";

import type { CharacterAnswer } from "@/lib/types";

import Button from "./Button";
import Chip from "./Chip";
import kit from "./Kit.module.css";
import Panel from "./Panel";
import styles from "./VideoCharacters.module.css";

// The movements a studio needs first; any other .fbx file is listed under its own name.
export const WANTED_MOTIONS = ["Idle", "Walking", "Running", "Jump", "Talking", "Looking Around", "Stand To Sit", "Sit To Stand"];
const PIECE = 1024 * 1024;
const FILE_MAX = 5 * PIECE;

type Motion = { id: string; name: string; size: number };
type Call = (name: string, data: Record<string, unknown>) => Promise<{ ok: boolean; data: CharacterAnswer | null; error: string }>;

// "Looking Around (1).fbx" is the movement "Looking Around".
const nameOf = (file: string) => file.replace(/\.fbx$/i, "").replace(/\s*\(\d+\)$/, "").replace(/[^A-Za-z0-9 _()+.,'-]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);

function base64(part: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(part);
  });
}

export default function VideoMotions({ motions, call, onChange }: { motions: Motion[]; call: Call; onChange: () => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const found = (name: string) => motions.find((one) => one.name.toLowerCase() === name.toLowerCase());
  const others = motions.filter((one) => !WANTED_MOTIONS.some((name) => name.toLowerCase() === one.name.toLowerCase()));

  async function send(file: File): Promise<string> {
    const name = nameOf(file.name);
    if (!/\.fbx$/i.test(file.name) || !name || !file.size || file.size > FILE_MAX) return `${file.name}: only .fbx files of at most 5 MB.`;
    for (let offset = 0; offset < file.size; offset += PIECE) {
      setNote(`Adding ${name}… ${Math.round((offset / file.size) * 100)}%`);
      const result = await call("motion", { name, size: file.size, offset, bytes: await base64(file.slice(offset, offset + PIECE)) });
      if (!result.ok || !result.data?.ok) return `${file.name}: ${(result.ok ? result.data?.note : result.error) || "not accepted."}`;
    }
    return "";
  }

  async function add(files: File[]) {
    if (!files.length || busy) return;
    setBusy(true);
    const refused: string[] = [];
    let added = 0;
    for (const file of files) {
      const why = await send(file).catch(() => `${file.name}: could not be read.`);
      if (why) refused.push(why);
      else added += 1;
    }
    await onChange();
    setBusy(false);
    setNote([added ? `${added} added.` : "", ...refused].filter(Boolean).join(" "));
  }

  async function remove(one: Motion) {
    setBusy(true);
    const result = await call("unmotion", { id: one.id });
    setNote((result.ok ? result.data?.note : result.error) || "");
    await onChange();
    setBusy(false);
  }

  const picked = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    void add(files);
  };
  const dropped = (event: DragEvent) => {
    event.preventDefault();
    void add(Array.from(event.dataTransfer.files));
  };

  const tile = (name: string, one?: Motion) => (
    <li key={name} data-off={one ? undefined : "true"}>
      <b>{one ? "✓ " : ""}{name}</b>
      <small>{one ? `${Math.max(1, Math.round(one.size / 1024))} KB` : "Not added"}</small>
      {one ? <Button look="quiet" small onClick={() => void remove(one)} disabled={busy} aria-label={`Remove ${one.name}`}>Remove</Button> : null}
    </li>
  );

  const count = WANTED_MOTIONS.filter((name) => found(name)).length;
  return (
    <Panel title="Movements" hint="Walk, run, talk and more, from your Mixamo account. Every character uses them." aside={<><Chip>{count} of {WANTED_MOTIONS.length} added</Chip><Button look="primary" onClick={() => input.current?.click()} disabled={busy}>Add files</Button></>}>
      <input ref={input} type="file" accept=".fbx" multiple hidden onChange={picked} />
      <div onDragOver={(event) => event.preventDefault()} onDrop={dropped}>
        {motions.length === 0 ? (
          <div className={styles.drop}>
            <p>Drop your .fbx files here, or press Add files</p>
            <p className={kit.note}>Without them the laptop makes its own movements, and does not wait.</p>
          </div>
        ) : (
          <ul className={styles.motions}>
            {WANTED_MOTIONS.map((name) => tile(name, found(name)))}
            {others.map((one) => tile(one.name, one))}
          </ul>
        )}
      </div>
      <p className={kit.note}>On mixamo.com choose: FBX Binary, Without Skin, 30 frames a second. Pick several files at once here. Only .fbx, at most 5 MB each.</p>
      <p className={kit.note} role="status">{note}</p>
    </Panel>
  );
}
