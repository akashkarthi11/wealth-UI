"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay } from "@/lib/format";
import type { AiKeysView, CharacterAnswer, RenderDone, RenderLaptop, RenderView, VideoChannelsView } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import Button from "./Button";
import Chip from "./Chip";
import kit from "./Kit.module.css";
import PageHead from "./PageHead";
import Panel from "./Panel";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import ticks from "./VideoCharacters.module.css";
import styles from "./VideoAi.module.css";
import { VideoParts } from "./VideoChannelBar";
import { VideosWaiting, useMaking } from "./VideoMaking";
import VideoRenderCloud from "./VideoRenderCloud";
import VideoRenderAgnes from "./VideoRenderAgnes";
import VideoRenderModal from "./VideoRenderModal";
import shared from "./VideoChannels.module.css";

const NAME_MAX = 40;
const REFRESH_MS = 20000;
const CAN = ["Download the video kit", "Start a video and collect its parts", "Take a waiting part, render it and send it back", "Report its own health"];
const CANNOT = ["See banks, investments or money data", "Upload a video, unless you tick a channel for it", "Change your ideas, channels or guides", "Add another laptop"];

// What a laptop is for. A new one renders videos until the owner says otherwise.
type Jobs = { render: boolean; design: boolean };
const VIDEO_ONLY: Jobs = { render: true, design: false };

const jobCall = (name: string, data: Record<string, unknown> = {}) => apiPost<CharacterAnswer>(ENDPOINTS.videoIdeas.characters, { call: name, data });

// An AI key made together with the laptop, so one message also covers making the videos.
type Videos = { key: string; channels: string };

// The message the owner pastes into Claude on the new laptop.
function messageFor(name: string, key: string, jobs: Jobs, videos: Videos | null): string {
  const site = window.location.origin;
  const design = !jobs.design ? "" : `
I approve installing whatever free software the character work needs, such as Blender and its MPFB add-on, from its maker's own site. Do all the work yourself: ask me no questions and do not wait for my reply.
Then follow ${site}/cartoon-kit/designer-laptop.md to design my characters, and keep waiting for new ones.${jobs.render ? " Help with video renders as well." : " Do not help with video renders."}`;
  const video = !videos ? "" : `
While you wait, check every 30 minutes with "design list". When a character of ${videos.channels} is approved and that channel has an approved idea, make one episode following ${site}/cartoon-kit/character-video.md.
AI key: ${videos.key}`;
  return `Set up this laptop as my render laptop "${name}".
The steps are on my own website:
${site}/cartoon-kit/second-laptop.md
Read that page and follow its steps. I approve downloading the files it names from my website and installing FFmpeg from npm.${design}${video}
Site: ${site}
Render key: ${key}
If anything is blocked, stop and tell me. Do not work around it.`;
}

function JobTicks({ jobs, busy, onChange }: { jobs: Jobs; busy: boolean; onChange: (next: Jobs) => void }) {
  return (
    <span className={styles.row}>
      <label className={ticks.tick}><input type="checkbox" checked={jobs.render} disabled={busy} onChange={(event) => onChange({ ...jobs, render: event.target.checked })} /> Video render</label>
      <label className={ticks.tick}><input type="checkbox" checked={jobs.design} disabled={busy} onChange={(event) => onChange({ ...jobs, design: event.target.checked })} /> Character render</label>
    </span>
  );
}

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

// The video this laptop is making: its line starts with the percent done.
function VideoProgress({ name, line }: { name: string; line: string }) {
  const percent = Math.min(Number(/^(\d{1,3})%/.exec(line)?.[1] ?? 0), 100);
  return (
    <>
      <small>{percent === 100 ? "Video finished · " : "Making a video: "}{line}</small>
      {percent < 100 ? <progress className={ticks.bar} value={percent} max={100} aria-label={`${name}: video ${percent}% done`} /> : null}
    </>
  );
}

function LaptopRow({ laptop, jobs, busy, onJobs, onCut, onRemove }: { laptop: RenderLaptop; jobs?: Jobs; busy: boolean; onJobs: (next: Jobs) => void; onCut: () => void; onRemove: () => void }) {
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
        {!laptop.cut && laptop.health?.video ? <VideoProgress name={laptop.name} line={laptop.health.video} /> : null}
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
      {jobs && !laptop.cut ? <p className={kit.note}><JobTicks jobs={jobs} busy={busy} onChange={onJobs} /></p> : null}
      {sure === "cut" ? <p className={kit.note}>That laptop is refused from now on, and a part it has not finished goes to another laptop. A cut key cannot be turned on again.</p> : null}
      {sure === "remove" ? <p className={kit.note}>The laptop, its key and its history are deleted for good. A part it has not finished goes to another laptop.</p> : null}
      {open && !laptop.cut ? <p className={kit.note}>{laptop.did.length ? laptop.did.map((done) => <span key={`${done.at}-${done.part}`}>{doneText(done)}<br /></span>) : "Nothing yet."}</p> : null}
    </li>
  );
}

// Render laptops: the named laptops that help render videos, their health and what each did.
export default function VideoRenderLaptops() {
  const { data, loading, error, reload } = useApi<RenderView>(ENDPOINTS.videoIdeas.renderLaptops);
  const making = useMaking(true);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [made, setMade] = useState<{ name: string; key: string; jobs: Jobs; videos: Videos | null } | null>(null);
  const channelView = useApi<VideoChannelsView>(ENDPOINTS.videoIdeas.channels);
  const [videoFor, setVideoFor] = useState<string[]>([]);
  const [wanted, setWanted] = useState<Jobs>(VIDEO_ONLY);
  const [jobs, setJobs] = useState<Map<string, Jobs>>(new Map());
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);

  const readJobs = useCallback(async () => {
    const result = await jobCall("list");
    if (result.ok && result.data?.ok) setJobs(new Map((result.data.data?.laptops ?? []).map((one) => [one.id, { render: one.render, design: one.design }])));
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void readJobs();
    const timer = setInterval(() => {
      reload();
      void readJobs();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [reload, readJobs]);

  async function saveJobs(laptopId: string, next: Jobs): Promise<string> {
    const result = await jobCall("jobs", { laptopId, ...next });
    await readJobs();
    return result.ok && result.data?.ok ? "" : (result.ok ? result.data?.note : result.error) || "That was not saved. Try again.";
  }

  async function change(laptop: RenderLaptop, next: Jobs) {
    setBusy(true);
    setNote("");
    setNote((await saveJobs(laptop.id, next)) || `Saved: ${laptop.name}`);
    setBusy(false);
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const called = name.trim();
    if (busy || !called || (!wanted.render && !wanted.design)) return;
    setBusy(true);
    setNote("");
    const result = await apiPost<RenderView>(ENDPOINTS.videoIdeas.createRenderLaptop, { name: called });
    const key = result.ok ? result.data?.data?.newKey : undefined;
    if (key) {
      // The new laptop is the one the screen did not have yet.
      const added = result.data?.data?.laptops?.find((one) => !data?.data?.laptops?.some((old) => old.id === one.id));
      const failed = added && wanted.design ? await saveJobs(added.id, wanted) : "";
      if (failed) setNote(`${failed} Tick its jobs in the list below.`);
      else void readJobs();
      let videos: Videos | null = null;
      const chosen = (channelView.data?.channels ?? []).filter((one) => wanted.design && videoFor.includes(one.id));
      if (chosen.length) {
        const ai = await apiPost<AiKeysView>(ENDPOINTS.videoIdeas.createAiKey, { name: called, channelIds: chosen.map((one) => one.id) });
        const aiKey = ai.ok ? ai.data?.newKey : undefined;
        if (aiKey) videos = { key: aiKey, channels: chosen.map((one) => one.title).join(", ") };
        else setNote(`The laptop was added, but the video key was not made: ${(ai.ok ? ai.data?.note : ai.error) || "try again"}. Remove the laptop and add it again.`);
      }
      setBusy(false);
      setMade({ name: called, key, jobs: wanted, videos });
      setVideoFor([]);
      setWanted(VIDEO_ONLY);
      setAdding(false);
      setName("");
      setCopied(false);
      reload();
      return;
    }
    setBusy(false);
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
      await navigator.clipboard.writeText(messageFor(made.name, made.key, made.jobs, made.videos));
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
      <PageHead title="Render laptops" sub="A laptop added here renders your videos, your characters or both, from any place with internet. It reaches that work only, never banks, investments or other money data.">
        <Button look="primary" onClick={() => { setNote(""); setMade(null); setAdding(true); }} disabled={busy}>New laptop</Button>
      </PageHead>
      <VideoParts on="render-laptops" />
      <VideosWaiting making={making} />
      {adding ? (
        <Panel title="New laptop">
          <form onSubmit={(event) => void create(event)} noValidate>
            <label className={shared.field}>
              <span className={kit.label}>Name</span>
              <input className={kit.input} value={name} maxLength={NAME_MAX} autoFocus placeholder="Office laptop 2" onChange={(event) => setName(event.target.value)} />
              <small>A name you will recognise.</small>
            </label>
            <p className={kit.note}><JobTicks jobs={wanted} busy={busy} onChange={setWanted} /></p>
            {wanted.design && channelView.data?.channels.length ? (
              <p className={kit.note} role="group" aria-label="Also make videos for">
                Also make videos for:{" "}
                {channelView.data.channels.map((channel) => (
                  <label key={channel.id} className={ticks.tick}>
                    <input type="checkbox" checked={videoFor.includes(channel.id)} disabled={busy} onChange={(event) => setVideoFor((now) => (event.target.checked ? [...now, channel.id] : now.filter((id) => id !== channel.id)))} /> {channel.title}
                  </label>
                ))}
              </p>
            ) : null}
            <p className={shared.actions}>
              <Button look="primary" type="submit" disabled={busy || !name.trim() || (!wanted.render && !wanted.design)}>{busy ? "Creating…" : "Create"}</Button>
              <Button onClick={() => setAdding(false)} disabled={busy}>Cancel</Button>
            </p>
          </form>
        </Panel>
      ) : null}
      {made ? (
        <Panel title="Paste this into Claude on that laptop" aside={<Chip tone="warn">Shown once</Chip>}>
          <pre className={styles.pre}>{messageFor(made.name, made.key, made.jobs, made.videos)}</pre>
          <p className={`${kit.note} ${shared.after} ${styles.wide}`}>Anyone who has the key can take render work until you cut it.{made.videos ? ` The AI key can upload to ${made.videos.channels}: a video is private until its public time. Cut it on AI access; removing the laptop does not.` : ""}</p>
          <p className={shared.actions}>
            <Button look="primary" onClick={() => void copy()}>{copied ? "Copied" : "Copy"}</Button>
            <Button onClick={() => setMade(null)}>Done</Button>
          </p>
        </Panel>
      ) : null}
      <Panel title="Laptops" hint={laptops.length ? `${laptops.filter((one) => !one.cut).length} in use` : undefined}>
        {laptops.length === 0 ? <p className={kit.note}>No laptop yet. Add this one first, then any other.</p> : (
          <ul className={styles.list}>{laptops.map((one) => <LaptopRow key={one.id} laptop={one} jobs={jobs.get(one.id)} busy={busy} onJobs={(next) => void change(one, next)} onCut={() => void cut(one)} onRemove={() => void remove(one)} />)}</ul>
        )}
        <p className={`${kit.note} ${styles.status}`} role="status">{note}</p>
      </Panel>
      <VideoRenderCloud onChange={reload} />
      <VideoRenderModal onChange={reload} />
      <VideoRenderAgnes />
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
