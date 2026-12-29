"use client";

import { type FormEvent, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay } from "@/lib/format";
import type { RenderDone, RenderLaptop, RenderView } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import Button from "./Button";
import Chip from "./Chip";
import kit from "./Kit.module.css";
import PageHead from "./PageHead";
import Panel from "./Panel";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import styles from "./VideoAi.module.css";
import { VideoParts } from "./VideoChannelBar";
import shared from "./VideoChannels.module.css";

const NAME_MAX = 40;
const REFRESH_MS = 20000;
const CAN = ["Download the video kit", "Start a video and collect its parts", "Take a waiting part, render it and send it back", "Report its own health"];
const CANNOT = ["See banks, investments or money data", "Upload or publish a video", "Change your ideas, channels or guides", "Add another laptop"];

// The message the owner pastes into Claude on the new laptop.
const messageFor = (name: string, key: string): string => `Set up this laptop as my render laptop "${name}".
The steps are on my own website:
${window.location.origin}/cartoon-kit/second-laptop.md
Read that page and follow its steps. I approve downloading the files it names from my website and installing FFmpeg from npm.
Site: ${window.location.origin}
Render key: ${key}
If anything is blocked, stop and tell me. Do not work around it.`;

const when = (at: string | null | undefined): string => (at ? `${formatDay(at.slice(0, 10))}, ${at.slice(11, 16)}` : "");
const megabytes = (bytes: number): string => `${Math.round(bytes / 1048576)} MB`;
const doneText = (done: RenderDone): string =>
  `${done.title}: part ${done.part} of ${done.parts}, ${done.state === "sent" ? `sent ${megabytes(done.bytes)}` : done.bytes ? `sending, ${megabytes(done.bytes)} so far` : "rendering"} · ${when(done.at)}`;

// The laptop's last health report in one line.
function healthLine(laptop: RenderLaptop): string {
  const health = laptop.health ?? {};
  const parts = [health.os, health.gpu, health.node ? `Node ${health.node}` : "", health.chrome ? `Chrome ${health.chrome}` : "", health.ffmpeg ? `FFmpeg ${health.ffmpeg}` : "", health.freeGb ? `${health.freeGb} GB free` : ""];
  return parts.filter(Boolean).join(" · ");
}

function usedLine(laptop: RenderLaptop): string {
  if (laptop.cut) return `Cut on ${formatDay(laptop.revokedAt?.slice(0, 10))}`;
  return `Made ${formatDay(laptop.createdAt?.slice(0, 10))} · ${laptop.lastUsedAt ? `last used ${when(laptop.lastUsedAt)}` : "not used yet"}`;
}

function LaptopRow({ laptop, busy, onCut, onRemove }: { laptop: RenderLaptop; busy: boolean; onCut: () => void; onRemove: () => void }) {
  const [sure, setSure] = useState<"" | "cut" | "remove">("");
  const [open, setOpen] = useState(false);
  const health = healthLine(laptop);
  return (
    <li data-cut={laptop.cut}>
      <div>
        <b>{laptop.name}</b>
        <small>ends in {laptop.hint}</small>
        <small>{usedLine(laptop)}</small>
        {!laptop.cut && health ? <small>{health}</small> : null}
      </div>
      <span className={styles.row}>
        {laptop.cut ? <Chip>Cut</Chip> : <Chip tone={laptop.online ? undefined : "warn"}>{laptop.online ? "Online" : "Offline"}</Chip>}
        {sure ? (
          <>
            <Button small look="danger" onClick={() => { const chosen = sure; setSure(""); (chosen === "cut" ? onCut : onRemove)(); }} disabled={busy}>{sure === "cut" ? "Yes, cut it" : "Yes, remove it"}</Button>
            <Button small look="quiet" onClick={() => setSure("")} disabled={busy}>Keep it</Button>
          </>
        ) : (
          <>
            {laptop.cut ? null : <Button small onClick={() => setOpen((now) => !now)}>What it did</Button>}
            {laptop.cut ? null : <Button small look="danger" onClick={() => setSure("cut")} disabled={busy}>Cut key</Button>}
            <Button small look="quiet" onClick={() => setSure("remove")} disabled={busy}>Remove</Button>
          </>
        )}
      </span>
      {sure === "cut" ? <p className={kit.note}>That laptop is refused from now on, and a part it has not finished goes to another laptop. A cut key cannot be turned on again.</p> : null}
      {sure === "remove" ? <p className={kit.note}>The laptop, its key and its history are deleted for good. A part it has not finished goes to another laptop.</p> : null}
      {open && !laptop.cut ? <p className={kit.note}>{laptop.did.length ? laptop.did.map((done) => <span key={`${done.at}-${done.part}`}>{doneText(done)}<br /></span>) : "Nothing yet."}</p> : null}
    </li>
  );
}

// Render laptops: the named laptops that help render videos, their health and what each did.
export default function VideoRenderLaptops() {
  const { data, loading, error, reload } = useApi<RenderView>(ENDPOINTS.videoIdeas.renderLaptops);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [made, setMade] = useState<{ name: string; key: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const timer = setInterval(reload, REFRESH_MS);
    return () => clearInterval(timer);
  }, [reload]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const wanted = name.trim();
    if (busy || !wanted) return;
    setBusy(true);
    setNote("");
    const result = await apiPost<RenderView>(ENDPOINTS.videoIdeas.createRenderLaptop, { name: wanted });
    setBusy(false);
    const key = result.ok ? result.data?.data?.newKey : undefined;
    if (key) {
      setMade({ name: wanted, key });
      setAdding(false);
      setName("");
      setCopied(false);
      reload();
      return;
    }
    setNote(result.ok ? result.data?.note || "The laptop was not added. Try again." : result.error || "The laptop was not added. Try again.");
  }

  async function cut(laptop: RenderLaptop) {
    setBusy(true);
    setNote("");
    const result = await apiPost<RenderView>(ENDPOINTS.videoIdeas.cutRenderLaptop, { id: laptop.id });
    setBusy(false);
    setNote(result.ok ? result.data?.note || `Cut: ${laptop.name}` : result.error || "The key was not cut. Try again.");
    if (result.ok) reload();
  }

  async function copy() {
    if (!made) return;
    try {
      await navigator.clipboard.writeText(messageFor(made.name, made.key));
      setCopied(true);
    } catch {
      setNote("Copying is not allowed here. Select the text and copy it by hand.");
    }
  }

  async function remove(laptop: RenderLaptop) {
    setBusy(true);
    setNote("");
    const result = await apiPost<RenderView>(ENDPOINTS.videoIdeas.removeRenderLaptop, { id: laptop.id });
    setBusy(false);
    setNote(result.ok ? result.data?.note || `Removed: ${laptop.name}` : result.error || "The laptop was not removed. Try again.");
    if (result.ok) reload();
  }

  if (loading && !data) return <StateMessage kind="loading" text="Reading the laptops…" />;
  if (!data?.data) return <StateMessage kind="error" text={error || "The laptops could not be loaded."} onRetry={reload} />;

  const laptops = data.data.laptops ?? [];
  const job = data.data.job;
  return (
    <Stack>
      <PageHead title="Render laptops" sub="A laptop added here helps render your videos, from any place with internet. It reaches render work only, never banks, investments or other money data.">
        <Button look="primary" onClick={() => { setNote(""); setMade(null); setAdding(true); }} disabled={busy}>New laptop</Button>
      </PageHead>
      <VideoParts on="render-laptops" />
      {adding ? (
        <Panel title="New laptop">
          <form onSubmit={(event) => void create(event)} noValidate>
            <label className={shared.field}>
              <span className={kit.label}>Name</span>
              <input className={kit.input} value={name} maxLength={NAME_MAX} autoFocus placeholder="Office laptop 2" onChange={(event) => setName(event.target.value)} />
              <small>A name you will recognise.</small>
            </label>
            <p className={shared.actions}>
              <Button look="primary" type="submit" disabled={busy || !name.trim()}>{busy ? "Creating…" : "Create"}</Button>
              <Button onClick={() => setAdding(false)} disabled={busy}>Cancel</Button>
            </p>
          </form>
        </Panel>
      ) : null}
      {made ? (
        <Panel title="Paste this into Claude on that laptop" aside={<Chip tone="warn">Shown once</Chip>}>
          <pre className={styles.pre}>{messageFor(made.name, made.key)}</pre>
          <p className={`${kit.note} ${shared.after} ${styles.wide}`}>Anyone who has the key can take render work until you cut it.</p>
          <p className={shared.actions}>
            <Button look="primary" onClick={() => void copy()}>{copied ? "Copied" : "Copy"}</Button>
            <Button onClick={() => setMade(null)}>Done</Button>
          </p>
        </Panel>
      ) : null}
      <Panel title="Laptops" hint={laptops.length ? `${laptops.filter((one) => !one.cut).length} in use` : undefined}>
        {laptops.length === 0 ? <p className={kit.note}>No laptop yet. Add this one first, then any other.</p> : (
          <ul className={styles.list}>{laptops.map((one) => <LaptopRow key={one.id} laptop={one} busy={busy} onCut={() => void cut(one)} onRemove={() => void remove(one)} />)}</ul>
        )}
        <p className={`${kit.note} ${styles.status}`} role="status">{note}</p>
      </Panel>
      {job ? (
        <Panel title="Current video" hint={`${job.list.filter((part) => part.state === "sent").length} of ${job.parts} parts sent`}>
          <p className={kit.note}>{job.title} · {job.width === 3840 ? "4K" : "1080p"}</p>
          <ul className={styles.ticks}>{job.list.map((part) => <li key={part.part}>Part {part.part}: {part.state === "waiting" ? "waiting" : `${part.state} · ${part.laptop || "a removed laptop"}`}</li>)}</ul>
        </Panel>
      ) : null}
      <div className={shared.grid}>
        <Panel title="A laptop can">
          <ul className={styles.ticks}>{CAN.map((line) => <li key={line}>{line}</li>)}</ul>
        </Panel>
        <Panel title="A laptop cannot">
          <ul className={styles.ticks} data-no="true">{CANNOT.map((line) => <li key={line}>{line}</li>)}</ul>
        </Panel>
      </div>
    </Stack>
  );
}
