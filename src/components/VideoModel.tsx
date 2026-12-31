"use client";

import { type ChangeEvent, type DragEvent, useRef, useState } from "react";

import type { CharacterAnswer, VideoCharacter } from "@/lib/types";

import Button from "./Button";
import kit from "./Kit.module.css";
import ai from "./VideoAi.module.css";
import shared from "./VideoChannels.module.css";
import styles from "./VideoCharacters.module.css";

const PIECE = 1024 * 1024;
const FILE_MAX = 30 * PIECE;
const MADE = [["other", "Another free tool"], ["meshy", "Meshy (free plan)"], ["own", "I made it myself"]] as const;

type Call = (name: string, data: Record<string, unknown>) => Promise<{ ok: boolean; data: CharacterAnswer | null; error: string }>;

const size = (bytes: number) => (bytes < PIECE ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / PIECE).toFixed(1)} MB`);
const nameOf = (file: string) => {
  const dot = file.lastIndexOf(".");
  const stem = file.slice(0, dot).replace(/[^A-Za-z0-9 _()+.,'-]+/g, " ").replace(/\s+/g, " ").trim().replace(/^[^A-Za-z0-9]+/, "").slice(0, 55) || "model";
  return `${stem}${file.slice(dot).toLowerCase()}`;
};

function base64(part: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(part);
  });
}

// The owner's ready 3D model of one form; the designer laptop starts from it.
export default function VideoModel({ one, form, call, onChange }: { one: VideoCharacter; form: number; call: Call; onChange: () => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const stop = useRef(false);
  const [sending, setSending] = useState<{ form: number; name: string; size: number; percent: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [credit, setCredit] = useState<string | null>(null);
  const model = one.models?.find((each) => each.form === form);
  const latest = one.versions[one.versions.length - 1];
  const late = model && latest && (latest.state === "check" || latest.state === "approved") && model.at > latest.at;

  async function run(name: string, data: Record<string, unknown>) {
    setBusy(true);
    const result = await call(name, { id: one.id, ...data });
    setNote((result.ok ? result.data?.note : result.error) || "");
    await onChange();
    setBusy(false);
  }

  async function send(file: File | undefined) {
    if (!file || busy) return;
    if (!/\.(glb|fbx)$/i.test(file.name) || !file.size || file.size > FILE_MAX) return setNote("Only a .glb or .fbx file of at most 30 MB.");
    const name = nameOf(file.name);
    stop.current = false;
    setBusy(true);
    setNote("");
    let why = "";
    try {
      for (let offset = 0; offset < file.size && !stop.current; offset += PIECE) {
        setSending({ form, name, size: file.size, percent: Math.round((offset / file.size) * 100) });
        const result = await call("model", { id: one.id, form, name, size: file.size, offset, bytes: await base64(file.slice(offset, offset + PIECE)) });
        if (!result.ok || !result.data?.ok) {
          why = (result.ok ? result.data?.note : result.error) || "The file was not accepted.";
          break;
        }
      }
    } catch {
      why = "The file could not be read.";
    }
    if (stop.current) await call("unmodel", { id: one.id, form });
    await onChange();
    setSending(null);
    setBusy(false);
    setNote(why || (stop.current ? "Cancelled." : `${name} is added.`));
  }

  const picked = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    void send(file);
  };
  const dropped = (event: DragEvent) => {
    event.preventDefault();
    void send(event.dataTransfer.files[0]);
  };

  return (
    <div className={styles.more} onDragOver={(event) => event.preventDefault()} onDrop={dropped}>
      <p><b>3D model</b> <span className={kit.note}>optional. The designer laptop starts from it instead of building a face and body from nothing.</span></p>
      <input ref={input} type="file" accept=".glb,.fbx" hidden onChange={picked} />
      {sending ? (
        <>
          <p className={kit.note}>{sending.name} · {size(sending.size)} · {sending.percent}% sent. Keep this page open.</p>
          <progress className={styles.bar} value={sending.percent} max={100} aria-label={`${sending.name}: ${sending.percent}% sent`} />
          <p className={ai.row}><Button small look="quiet" onClick={() => { stop.current = true; }}>Cancel</Button></p>
        </>
      ) : model ? (
        <>
          <p className={ai.row}>
            <span><b>✓ {model.name}</b> <span className={kit.note}>{size(model.size)}</span></span>
            <Button small onClick={() => input.current?.click()} disabled={busy}>Replace</Button>
            <Button small look="quiet" onClick={() => void run("unmodel", { form })} disabled={busy}>Remove</Button>
          </p>
          <label className={shared.field}>
            <span className={kit.label}>Made with</span>
            <select className={kit.input} value={model.madeWith} disabled={busy} onChange={(event) => { setCredit(null); void run("model-made", { form, madeWith: event.target.value, credit: "" }); }}>
              {MADE.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          {model.madeWith === "other" ? (
            <label className={shared.field}>
              <span className={kit.label}>Credit line for video descriptions (if the tool asks for one)</span>
              <input className={kit.input} maxLength={200} value={credit ?? model.credit} disabled={busy} placeholder="3D model made with …" onChange={(event) => setCredit(event.target.value)}
                onBlur={() => { if (credit !== null && credit.trim() !== model.credit) void run("model-made", { form, madeWith: "other", credit }); }} />
            </label>
          ) : null}
          {model.credit ? <p className={kit.note}>Videos with {one.name} get the line “{model.credit}” in the description.</p> : null}
          {late ? (
            <>
              <p className={kit.note}>Added after version {latest.version} was built, so version {latest.version} does not use it.</p>
              <p className={ai.row}><Button small look="primary" disabled={busy} onClick={() => void run("changes", { text: `Use the 3D model the owner added for ${form === 1 ? "the Normal form" : `form ${form}`}. Keep everything else.` })}>Build version {latest.version + 1} with this model</Button></p>
            </>
          ) : null}
        </>
      ) : (
        <div className={styles.drop}>
          <p>Drop a .glb or .fbx file here</p>
          <Button small look="primary" onClick={() => input.current?.click()} disabled={busy}>Upload model</Button>
          <p className={kit.note}>One file, at most 30 MB. Use only a model you made or may use on YouTube. Without it the laptop builds the model itself.</p>
        </div>
      )}
      <p className={kit.note} role="status">{note}</p>
    </div>
  );
}
