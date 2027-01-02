"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";

import Button from "./Button";
import Chip, { type ChipTone } from "./Chip";
import kit from "./Kit.module.css";
import own from "./VideoMaking.module.css";

const REFRESH_MS = 20000;
const SENDING_MS = 5000;

interface Shot { n: number; seconds: number; who: string[]; form: number; action: string; say: string; quality?: "low" | "high" }
interface ShotPart { n: number; state: "waiting" | "rendering" | "sent" | "failed"; laptop: string; bytes: number; tries: number; note: string }
interface ShotJob { id: string; status: "open" | "joined"; parts: number; videoBytes: number; note: string; list: ShotPart[] }
interface ShotCast { id: string; name: string; aiRefs: number; forms: string[]; on: boolean }
interface ShotLimits { shots: number; secondsMin: number; secondsMax: number; action: number; say: number; who: number }
interface ShotModal { state: "ready" | "starting" | "working" | "problem"; starts: boolean; note: string; leftCents: number; costCents: number; minutes: number }
interface ShotView { modal?: ShotModal; auto?: boolean; autoNote?: string; ideaId: string; aiVideo: boolean; fps: number; lengthSeconds: number; voice: boolean; canWrite: boolean; seconds: number; shots: Shot[]; cast: ShotCast[]; limits: ShotLimits; job?: ShotJob }
interface Answer<T> { ok: boolean; note?: string | null; data?: T }
interface Piece { bytes?: string; size?: number }
interface Texts { title: string; description: string; tags: string[]; thumbnailText: string; texts: Record<string, { title: string; description: string }> }
interface Sent { sending?: boolean; note?: string; ok?: boolean; link?: string; failed?: string[]; advice?: string[]; publicAtIndia?: string }
// How the upload of a planned video stands, as the list of videos tells it.
export interface MakeUpload { state: string; by: string; note: string; sending: boolean }

const ask = <T,>(call: string, data: Record<string, unknown>) => apiPost<Answer<T>>(ENDPOINTS.videoIdeas.renderCloud, { call, data });
const timeOf = (seconds: number): string => (seconds < 60 ? `${seconds} seconds` : `${Math.floor(seconds / 60)} min${seconds % 60 ? ` ${seconds % 60} s` : ""}`);
const PART: Record<ShotPart["state"], { word: string; tone?: ChipTone }> = { waiting: { word: "Waiting" }, rendering: { word: "Being made", tone: "pos" }, sent: { word: "Here", tone: "pos" }, failed: { word: "Failed", tone: "neg" } };

// What Modal does for this video: its time and price before the start, then how it stands.
function modalLine(modal: ShotModal, job: ShotJob | undefined, count: number): string {
  const open = job?.status === "open" && job.list.some((one) => one.state === "waiting" || one.state === "rendering");
  const money = (cents: number): string => `$${(cents / 100).toFixed(2)}`;
  if (job && !open) return "";
  if (open && modal.state === "working") return "Modal is on and makes the shots one after the other.";
  if (open && modal.state === "starting") return "Modal is starting. The first shot begins in a few minutes.";
  if (!modal.starts) return `Modal does not start now${modal.note ? `: ${modal.note}` : ". Look at Render laptops."}`;
  if (open) return `Modal starts by itself two minutes after no laptop took a shot, when it is allowed under "Film on".${modal.note ? ` Last time: ${modal.note}` : ""}`;
  return count === 0 ? "" : `Modal makes the shots when no laptop does: about ${timeOf(modal.minutes * 60)} and ${money(modal.costCents)} of its free credit for these shots. ${money(modal.leftCents)} is left this month.`;
}

// One shot's clip, fetched in pieces only when the owner asks to watch it.
function ShotClip({ ideaId, n }: { ideaId: string; n: number }) {
  const [src, setSrc] = useState("");
  const [state, setState] = useState("");
  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);

  async function load() {
    setState("Getting the clip…");
    const pieces: BlobPart[] = [];
    for (let offset = 0, size = 1; offset < size; ) {
      const result = await ask<Piece>("shots-clip", { ideaId, n, offset });
      const piece = result.ok && result.data?.ok ? result.data.data : undefined;
      if (!piece?.bytes || !piece.size) return setState("The clip did not arrive. Try again.");
      const bytes = Uint8Array.from(atob(piece.bytes), (letter) => letter.charCodeAt(0));
      pieces.push(bytes);
      offset += bytes.length;
      size = piece.size;
    }
    setState("");
    setSrc(URL.createObjectURL(new Blob(pieces, { type: "video/mp4" })));
  }

  if (src) return <video className={own.clip} src={src} controls autoPlay playsInline aria-label={`Clip of shot ${n}`} />;
  return <><Button small onClick={() => void load()} disabled={state.startsWith("Getting")}>Watch clip</Button>{state ? <span className={kit.note} role="status">{state}</span> : null}</>;
}

// The shots of an AI video: the app's AI writes them, the owner changes them and starts the video; while it is made each shot shows where it stands.
export function Shots({ video, onChanged, onClose }: { video: { id: string; title: string }; onChanged: () => void; onClose: () => void }) {
  const [view, setView] = useState<ShotView | null>(null);
  const [shots, setShots] = useState<Shot[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const edited = useRef(false);
  // How the job stood at the last look, so the list above is refreshed when it moves on.
  const stood = useRef("?");

  const call = useCallback(async (name: string, data: Record<string, unknown> = {}, quiet = false): Promise<boolean> => {
    if (!quiet) { setBusy(name); setNote(""); }
    const result = await ask<ShotView>(name, { ideaId: video.id, ...data });
    const got = result.ok ? result.data?.data : undefined;
    if (!quiet) setBusy("");
    if (!got?.limits) {
      if (!quiet) setNote((result.ok ? result.data?.note : result.error) || "That did not work. Try again.");
      return false;
    }
    setView(got);
    // A quiet refresh never overwrites what the owner is typing.
    if (!quiet || !edited.current) { setShots(got.shots); setDirty(false); edited.current = false; }
    const stands = got.job ? `${got.job.status}:${got.job.list.map((one) => one.state[0]).join("")}` : "";
    if (!quiet) { setNote(result.data?.note || ""); onChanged(); } else if (stood.current !== stands && stood.current !== "?") onChanged();
    stood.current = stands;
    return Boolean(result.data?.ok);
  }, [video.id, onChanged]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void call("shots-view", {}, true);
    const timer = setInterval(() => void call("shots-view", {}, true), REFRESH_MS);
    return () => clearInterval(timer);
  }, [call]);

  if (!view) return <p className={kit.note}>{note || "Getting the shots…"}</p>;
  const { limits, cast, job } = view;
  const working = busy !== "";
  const change = (index: number, patch: Partial<Shot>) => { edited.current = true; setDirty(true); setShots((all) => all.map((one, at) => (at === index ? { ...one, ...patch } : one))); };
  const add = () => { edited.current = true; setDirty(true); setShots((all) => [...all, { n: all.length + 1, seconds: 5, who: [], form: 1, action: "", say: "" }]); };
  const drop = (index: number) => { edited.current = true; setDirty(true); setShots((all) => all.filter((_, at) => at !== index).map((one, at) => ({ ...one, n: at + 1 }))); };
  const total = shots.reduce((sum, one) => sum + one.seconds, 0);
  const usable = shots.length > 0 && shots.every((one) => one.action.trim().length > 0 && one.action.length <= limits.action && one.say.length <= limits.say);
  const noRefs = cast.filter((one) => one.aiRefs === 0 && shots.some((shot) => shot.who.includes(one.id))).map((one) => one.name);
  const failed = job?.list.filter((one) => one.state === "failed").length ?? 0;
  const here = job?.list.filter((one) => one.state === "sent").length ?? 0;
  const save = () => call("shots-save", { shots: shots.map(({ seconds, who, form, action, say, quality }) => ({ seconds, who, form, action: action.trim(), say: say.trim(), quality: quality === "high" ? "high" : "low" })) });

  return (
    <div data-shots={video.id}>
      {!view.aiVideo ? <p className={kit.note}>This video is not set to be made as an AI video. Choose AI video under Change first.</p> : null}
      <p className={own.row}>
        <b>{shots.length === 0 ? "No shots yet" : `${shots.length} shots · ${timeOf(total)}`}</b>
        <span className={own.sum}>{view.fps} pictures a second{view.lengthSeconds ? ` · wanted length ${timeOf(view.lengthSeconds)}` : ""}</span>
      </p>
      {job ? (
        <p className={own.line} role="status">
          {job.status === "joined" ? `All ${job.parts} clips are joined. ${job.note}` : `${here} of ${job.parts} clips are here.${failed ? ` ${failed} failed three times and wait for you.` : ""} ${job.note}`}
        </p>
      ) : (
        <p className={own.row}>
          <Button disabled={working || !view.canWrite || !view.aiVideo} onClick={() => { if (shots.length === 0 || window.confirm("Write all shots again? The shots you have now are replaced.")) void call("shots-write"); }}>{busy === "shots-write" ? "Writing… (up to a minute)" : shots.length ? "Write again with AI" : "Write the shots with AI"}</Button>
          <span className={own.sum}>{view.canWrite ? "The app's AI cuts the story into shots of 5 seconds. You can change every one." : "The app's AI is not set up. Write the shots yourself."}</span>
        </p>
      )}
      {view.modal && view.aiVideo && modalLine(view.modal, job, view.shots.length) ? <p className={kit.note} data-modal>{modalLine(view.modal, job, view.shots.length)}</p> : null}
      <div className={own.f}>
        <span className={kit.label}>Voice</span>
        <span className={kit.pills} role="group" aria-label="Voice">
          {[true, false].map((on) => <button key={String(on)} type="button" className={kit.pill} aria-pressed={view.voice === on} disabled={working} onClick={() => void call("shots-voice", { voice: on })}>{on ? "On" : "Off"}</button>)}
        </span>
        <small>{view.voice ? "A computer voice says each shot's line. It is added when the clips are joined." : "The video is joined without sound."}</small>
      </div>
      <div className={own.f}>
        <span className={kit.label}>Make by itself</span>
        <span className={kit.pills} role="group" aria-label="Make by itself">
          {[true, false].map((on) => <button key={String(on)} type="button" className={kit.pill} aria-pressed={Boolean(view.auto) === on} disabled={working || !view.aiVideo} onClick={() => { if (!on || window.confirm("Make this video by itself? The app writes the shots, has the clips made, joins them and uploads the video to YouTube as Private. It goes public at the time the app sets, without asking you again.")) void call("shots-auto", { auto: on }); }}>{on ? "On" : "Off"}</button>)}
        </span>
        <small data-auto>{view.auto ? `The app takes one step every few minutes.${view.autoNote ? ` Last step: ${view.autoNote}` : ""}` : view.autoNote ? `Off. Last step: ${view.autoNote}` : "You press each step yourself: write the shots, start, upload."}</small>
      </div>
      {shots.map((shot, index) => {
        const part = job?.list.find((one) => one.n === shot.n);
        const first = cast.find((one) => one.id === shot.who[0]);
        return (
          <div key={index} className={own.shot} data-shot={shot.n}>
            <div className={own.row}>
              <b>Shot {shot.n}</b>
              <label className={own.pair}>
                <select className={kit.input} aria-label={`Seconds of shot ${shot.n}`} value={shot.seconds} disabled={working} onChange={(event) => change(index, { seconds: Number(event.target.value) })}>
                  {Array.from({ length: limits.secondsMax - limits.secondsMin + 1 }, (_, at) => at + limits.secondsMin).map((one) => <option key={one} value={one}>{one} s</option>)}
                </select>
              </label>
              <label className={own.pair}>
                <select className={kit.input} aria-label={`Model for shot ${shot.n}`} value={shot.quality === "high" ? "high" : "low"} disabled={working} onChange={(event) => change(index, { quality: event.target.value === "high" ? "high" : "low" })}>
                  <option value="low">Simple scene</option>
                  <option value="high">Hard scene: better model</option>
                </select>
              </label>
              {part ? <Chip tone={PART[part.state].tone}>{PART[part.state].word}{part.state === "rendering" && part.laptop ? ` on ${part.laptop}` : ""}</Chip> : null}
              {part?.state === "sent" ? <ShotClip ideaId={video.id} n={shot.n} /> : null}
              {part && part.state !== "rendering" ? <Button small disabled={working || dirty} onClick={() => { if (window.confirm(`Make shot ${shot.n} again? Its clip is removed and a laptop makes a new one.`)) void call("shots-remake", { n: shot.n }); }}>Make again</Button> : null}
              {!job ? <Button small disabled={working} onClick={() => drop(index)}>Remove</Button> : null}
            </div>
            {part?.note ? <p className={own.sum}>{part.state === "failed" ? "Why it failed: " : ""}{part.note}</p> : null}
            {cast.length > 0 ? (
              <span className={own.picks} role="group" aria-label={`Characters in shot ${shot.n}`}>
                {cast.map((one) => {
                  const on = shot.who.includes(one.id);
                  return <label key={one.id} className={own.tick}><input type="checkbox" checked={on} disabled={working || (!on && shot.who.length >= limits.who)} onChange={() => change(index, { who: on ? shot.who.filter((id) => id !== one.id) : [...shot.who, one.id], form: 1 })} /> {one.name}{one.aiRefs === 0 ? " (no AI image)" : ""}</label>;
                })}
                {first && first.forms.length > 1 ? (
                  <select className={kit.input} aria-label={`Form of ${first.name} in shot ${shot.n}`} value={shot.form} disabled={working} onChange={(event) => change(index, { form: Number(event.target.value) })}>
                    {first.forms.map((name, at) => <option key={name} value={at + 1}>{first.name}: {name}</option>)}
                  </select>
                ) : null}
              </span>
            ) : null}
            <textarea className={`${kit.input} ${own.area}`} aria-label={`What is seen in shot ${shot.n}`} placeholder="What is seen: the place, the light, who does what, how the camera moves" rows={2} maxLength={limits.action} value={shot.action} disabled={working} onChange={(event) => change(index, { action: event.target.value })} />
            <input className={kit.input} aria-label={`What the voice says in shot ${shot.n}`} placeholder="What the voice says (may be empty)" maxLength={limits.say} value={shot.say} disabled={working} onChange={(event) => change(index, { say: event.target.value })} />
          </div>
        );
      })}
      {noRefs.length > 0 ? <p className={kit.note}>{noRefs.join(", ")}: no reference image is ticked for AI video. Tick one on the Characters tab before you start.</p> : null}
      <p className={own.row}>
        {!job && shots.length < limits.shots ? <Button disabled={working} onClick={add}>Add a shot</Button> : null}
        <Button look={dirty ? "primary" : undefined} disabled={working || !dirty || !usable} onClick={() => void save()}>{busy === "shots-save" ? "Saving…" : "Save shots"}</Button>
        {!job || job.status === "joined" ? <Button look={dirty || job ? undefined : "primary"} disabled={working || dirty || shots.length === 0 || !view.aiVideo || noRefs.length > 0} onClick={() => { if (!job || window.confirm("Make the whole video again? The joined video and all its clips are removed.")) void call("shots-start"); }}>{job ? "Make the whole video again" : "Start the AI video"}</Button> : null}
        {job && failed > 0 ? <Button disabled={working} onClick={() => void call("shots-retry")}>Send the failed shots again</Button> : null}
        {job && (job.status === "joined" || here === job.parts) ? <Button disabled={working} onClick={() => void call("shots-rejoin")}>Join again</Button> : null}
        {job ? <Button disabled={working} onClick={() => { if (window.confirm("Stop this AI video? The clips made so far are removed.")) void call("shots-stop"); }}>Stop</Button> : null}
        <Button disabled={working} onClick={onClose}>Close</Button>
      </p>
      <p className={kit.note} role="status">{note}{!job && shots.length > 0 && !note ? ` A laptop with an NVIDIA card makes about one shot at a time; ${shots.length} shots can take hours.` : ""}</p>
    </div>
  );
}

// Upload to YouTube from the app: the texts, then the joined video goes up as Private with the public time the app sets.
export function Publish({ video, upload, onChanged, onClose }: { video: { id: string; title: string }; upload?: MakeUpload; onChanged: () => void; onClose: () => void }) {
  const [texts, setTexts] = useState<Texts>({ title: video.title, description: "", tags: [], thumbnailText: "", texts: {} });
  const [tagLine, setTagLine] = useState("");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState(upload?.note ?? "");
  const [failed, setFailed] = useState<string[]>([]);
  const [sending, setSending] = useState(Boolean(upload?.sending));
  const [link, setLink] = useState("");
  const opened = upload?.state === "open";

  useEffect(() => {
    if (!sending) return undefined;
    const timer = setInterval(async () => {
      const result = await ask<Sent>("publish-state", { ideaId: video.id });
      const got = result.ok ? result.data?.data : undefined;
      if (!got) return;
      setNote(got.note ?? "");
      if (!got.sending) {
        setSending(false);
        setLink(got.link ?? "");
        onChanged();
      }
    }, SENDING_MS);
    return () => clearInterval(timer);
  }, [sending, video.id, onChanged]);

  async function write() {
    setBusy("text");
    setNote("");
    const result = await ask<Texts>("publish-text", { ideaId: video.id });
    const got = result.ok && result.data?.ok ? result.data.data : undefined;
    setBusy("");
    setNote((result.ok ? result.data?.note : result.error) || "");
    if (got) { setTexts(got); setTagLine(got.tags.join(", ")); setFailed([]); }
  }

  async function start() {
    setBusy("start");
    setNote("");
    setFailed([]);
    const tags = tagLine.split(",").map((one) => one.trim()).filter(Boolean);
    const result = await ask<Sent>("publish-start", { ideaId: video.id, title: texts.title.trim(), description: texts.description.trim(), tags, thumbnailText: texts.thumbnailText.trim(), texts: texts.texts });
    setBusy("");
    setNote((result.ok ? result.data?.note : result.error) || "");
    setFailed(result.data?.data?.failed ?? []);
    if (result.ok && result.data?.ok) { setSending(true); onChanged(); }
  }

  async function giveUp() {
    setBusy("stop");
    const result = await ask<Sent>("publish-stop", { ideaId: video.id });
    setBusy("");
    setNote((result.ok ? result.data?.note : result.error) || "");
    if (result.ok && result.data?.ok) onChanged();
  }

  const working = busy !== "" || sending;
  const others = Object.keys(texts.texts);
  return (
    <div data-publish={video.id}>
      {link ? <p className={own.line}>The video is on YouTube: <a href={link} target="_blank" rel="noreferrer">{link}</a></p> : null}
      {opened && !sending ? <p className={own.line}>This upload was started before and stopped. Press Upload to carry on with the texts it has.</p> : null}
      {!opened && !link ? (
        <>
          <p className={own.row}>
            <Button disabled={working} onClick={() => void write()}>{busy === "text" ? "Writing…" : "Write the texts with AI"}</Button>
            <span className={own.sum}>Title, description, tags and thumbnail words. Read them before you upload.</span>
          </p>
          <label className={own.f}><span className={kit.label}>Title</span><input className={kit.input} name="title" maxLength={100} value={texts.title} disabled={working} onChange={(event) => setTexts({ ...texts, title: event.target.value })} /><small>{texts.title.length} letters; 65 or fewer show in full.</small></label>
          <label className={own.f}><span className={kit.label}>Description</span><textarea className={`${kit.input} ${own.area}`} name="description" rows={6} value={texts.description} disabled={working} onChange={(event) => setTexts({ ...texts, description: event.target.value })} /><small>Ends with 3 or 4 hashtags. The channel&apos;s own line is added by the app.</small></label>
          <label className={own.f}><span className={kit.label}>Tags</span><input className={kit.input} name="tags" value={tagLine} disabled={working} onChange={(event) => setTagLine(event.target.value)} /><small>8 to 13 tags, with a comma between them.</small></label>
          <label className={own.f}><span className={kit.label}>Thumbnail words</span><input className={kit.input} name="thumbnailText" maxLength={200} value={texts.thumbnailText} disabled={working} onChange={(event) => setTexts({ ...texts, thumbnailText: event.target.value })} /><small>3 to 5 words. The app uploads no thumbnail picture: YouTube picks one, and you can set your own in YouTube Studio.</small></label>
          {others.length > 0 ? <p className={own.sum}>Also written for: {others.join(", ")}.</p> : null}
        </>
      ) : null}
      {failed.length > 0 ? <ul className={own.fails}>{failed.map((one) => <li key={one}>{one}</li>)}</ul> : null}
      <p className={own.row}>
        {link ? null : <Button look="primary" disabled={working || (!opened && (!texts.title.trim() || !texts.description.trim()))} onClick={() => void start()}>{sending ? "Sending…" : busy === "start" ? "Checking…" : "Upload to YouTube"}</Button>}
        {opened && !sending && upload?.by === "The app" ? <Button disabled={working} onClick={() => void giveUp()}>Give up this upload</Button> : null}
        <Button disabled={busy !== ""} onClick={onClose}>Close</Button>
      </p>
      <p className={kit.note} role="status">{note}{!note && !link ? "It goes up as Private. The app sets the day and time it becomes public, as for every video." : ""}</p>
    </div>
  );
}
