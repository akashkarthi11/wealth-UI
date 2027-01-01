"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay } from "@/lib/format";

import Button from "./Button";
import Chip, { type ChipTone } from "./Chip";
import kit from "./Kit.module.css";
import Panel from "./Panel";
import ticks from "./VideoCharacters.module.css";
import own from "./VideoMaking.module.css";

const REFRESH_MS = 20000;
const MB = 1024 * 1024;

export type MakeWay = "cartoon" | "ai_video" | "explainer";
export type MakeState = "waiting" | "writing" | "late" | "starts" | "filming" | "device_off" | "sound" | "joining" | "join_failed" | "collecting" | "joined" | "uploading";
export interface MakeDevice { id: string; name: string; online: boolean }
export interface MakeChannel { id: string; title: string; cartoon: boolean; aiVideo: boolean }
interface MakeShare { laptop: string; state: string; parts: number }
interface MakeJob { id: string; parts: number; sent: number; filming: number; shares: MakeShare[]; videoBytes: number; joinedAt: string | null; canWatch: boolean }
export interface MakeVideo {
  id: string; channelId: string; channel: string; title: string; format: string; plannedOn: string | null; ways: MakeWay[]; makeAs: MakeWay; filmOn: string[]; devicesGone: number;
  deviceOff: boolean; filmAt: string | null; joinIn: "app" | "maker"; aiMark: boolean; aiMarkFixed: boolean; state: MakeState; job?: MakeJob;
}
interface MakeData { channels?: MakeChannel[]; devices?: MakeDevice[]; videos?: MakeVideo[]; watchMax?: number }
interface MakeAnswer { ok: boolean; note?: string | null; data?: MakeData & { bytes?: string; size?: number } }
export interface MakeChoice { makeAs: string; filmOn: string[]; filmAt: string; joinIn: "app" | "maker"; aiMark: boolean }

export const WAY_TEXT: Record<MakeWay, string> = { cartoon: "Cartoon", ai_video: "AI video", explainer: "Explainer" };
const FORMAT_TEXT: Record<string, string> = { long: "Long", short: "Short" };

// "Mon, 4 Jan, 22:00" from an India time written as 2027-01-04T22:00.
export const makeWhen = (at: string | null): string => (at ? `${formatDay(at.slice(0, 10))}, ${at.slice(11, 16)}` : "");

// The devices of a video in a few words: "any free device", one name, or "2 devices".
export function makeDevices(video: MakeVideo, devices: MakeDevice[]): string {
  if (video.filmOn.length === 0) return video.devicesGone > 0 ? "device removed" : "any free device";
  if (video.filmOn.length === 1) return devices.find((one) => one.id === video.filmOn[0])?.name ?? "1 device";
  return `${video.filmOn.length} devices`;
}

// The choices for every planned video, the owner's devices and channels. `missing` is true while the server is older than this screen.
export function useMaking(refresh = false) {
  const [view, setView] = useState<MakeData | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const call = useCallback(async (name: string, data: Record<string, unknown> = {}): Promise<boolean> => {
    const result = await apiPost<MakeAnswer>(ENDPOINTS.videoIdeas.renderCloud, { call: name, data });
    const got = result.ok ? result.data?.data : undefined;
    if (!got?.videos) {
      if (name === "make-view") setMissing(true);
      else setNote(result.error || "That did not work. Try again.");
      return false;
    }
    setMissing(false);
    setView(got);
    if (name !== "make-view") setNote(result.data?.note || "");
    return Boolean(result.data?.ok);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void call("make-view");
    if (!refresh) return undefined;
    const timer = setInterval(() => void call("make-view"), REFRESH_MS);
    return () => clearInterval(timer);
  }, [call, refresh]);

  const run = useCallback(async (name: string, data: Record<string, unknown>): Promise<boolean> => {
    setBusy(true);
    setNote("");
    const ok = await call(name, data);
    setBusy(false);
    return ok;
  }, [call]);

  return { view, missing, busy, note, run };
}

type Making = ReturnType<typeof useMaking>;

// The choices of one planned video: how it is made, when filming may start, where the parts are joined, which devices film it, and the AI mark.
export function MakeChoices({ video, devices, busy, note, onSave, onClose }: { video: MakeVideo; devices: MakeDevice[]; busy: boolean; note?: string; onSave: (choice: MakeChoice) => Promise<boolean>; onClose?: () => void }) {
  const [makeAs, setMakeAs] = useState<MakeWay>(video.makeAs);
  const [filmOn, setFilmOn] = useState<string[]>(video.filmOn);
  const [timed, setTimed] = useState(Boolean(video.filmAt));
  const [filmAt, setFilmAt] = useState(video.filmAt ?? "");
  const [joinIn, setJoinIn] = useState(video.joinIn);
  const [aiMark, setAiMark] = useState(video.aiMark);
  const ai = makeAs === "ai_video";
  const mark = ai || aiMark;
  const start = timed ? filmAt : "";
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id));
  const changed = makeAs !== video.makeAs || !same(filmOn, video.filmOn) || start !== (video.filmAt ?? "") || joinIn !== video.joinIn || mark !== video.aiMark || video.devicesGone > 0;
  const id = `make-${video.id}`;

  return (
    <div data-make={video.id}>
      <div className={own.set}>
        <label className={own.f}>
          <span className={kit.label}>Make as</span>
          {video.ways.length > 1 ? (
            <select className={kit.input} name="makeAs" value={makeAs} disabled={busy} onChange={(event) => setMakeAs(event.target.value as MakeWay)}>
              {video.ways.map((way) => <option key={way} value={way}>{WAY_TEXT[way]}</option>)}
            </select>
          ) : <b>{WAY_TEXT[video.makeAs]}</b>}
          <small>{video.ways.length > 1 ? "This channel makes both." : video.ways.length === 1 ? "The only way this channel has on." : "The channel has Cartoon and AI video off."}</small>
        </label>
        <div className={own.f}>
          <label className={kit.label} htmlFor={`${id}-start`}>Start filming</label>
          <select className={kit.input} id={`${id}-start`} name="start" value={timed ? "timed" : "now"} disabled={busy} onChange={(event) => setTimed(event.target.value === "timed")}>
            <option value="now">As soon as it is written</option>
            <option value="timed">At a day and time</option>
          </select>
          {timed ? <input className={kit.input} type="datetime-local" name="filmAt" aria-label="Day and time filming may start, India time" value={filmAt} disabled={busy} onChange={(event) => setFilmAt(event.target.value.slice(0, 16))} /> : null}
          <small>{timed ? "India time. No device gets a part before it." : "Devices take parts when the scenes arrive."}</small>
        </div>
        <label className={own.f}>
          <span className={kit.label}>Join the parts</span>
          <select className={kit.input} name="joinIn" value={joinIn} disabled={busy} onChange={(event) => setJoinIn(event.target.value === "app" ? "app" : "maker")}>
            <option value="app">In the app</option>
            <option value="maker">On the maker laptop</option>
          </select>
          <small>{joinIn === "app" ? "The app joins the parts with the sound and shows the video on Render laptops." : "The maker laptop collects the parts and joins them, as before."}</small>
        </label>
      </div>
      <div className={own.f} role="group" aria-label="Film on">
        <span className={kit.label}>Film on</span>
        <span className={own.picks}>
          <label className={ticks.tick}><input type="checkbox" name="any" checked={filmOn.length === 0} disabled={busy} onChange={() => setFilmOn([])} /> Any free device</label>
          {devices.map((device) => (
            <label key={device.id} className={ticks.tick}>
              <input type="checkbox" name="device" value={device.id} checked={filmOn.includes(device.id)} disabled={busy} onChange={(event) => setFilmOn((now) => (event.target.checked ? [...now, device.id] : now.filter((one) => one !== device.id)))} /> {device.name}{device.online ? "" : " (off now)"}
            </label>
          ))}
        </span>
        <small>{devices.length === 0 ? "You have no render laptop yet. Add one on Render laptops." : "Tick one, two or more. Each films different parts of the video."}{video.devicesGone > 0 ? " A device ticked before was cut or removed: save again to drop it." : ""}</small>
      </div>
      <div className={own.f}>
        <span className={kit.label}>AI mark on YouTube</span>
        <span className={kit.pills} role="group" aria-label="AI mark on YouTube">
          {[true, false].map((on) => (
            <button key={String(on)} type="button" className={kit.pill} aria-pressed={mark === on} disabled={busy || ai} onClick={() => setAiMark(on)}>{on ? "On" : "Off"}</button>
          ))}
        </span>
        <small>{ai ? "Always on for an AI video: YouTube is told it is AI-made." : "YouTube needs it only when AI-made content looks real. A cartoon does not need it."}</small>
      </div>
      <p className={own.row}>
        <Button look="primary" disabled={busy || !changed || (timed && filmAt.length !== 16)} onClick={() => void onSave({ makeAs: video.ways.length > 1 ? makeAs : "", filmOn, filmAt: start, joinIn, aiMark: mark }).then((ok) => { if (ok && onClose) onClose(); })}>{busy ? "Saving…" : "Save choices"}</Button>
        {onClose ? <Button onClick={onClose} disabled={busy}>Cancel</Button> : null}
        <span className={kit.note} role="status">{note}</span>
      </p>
    </div>
  );
}

const STATE: Record<MakeState, { word: string; tone?: ChipTone }> = {
  waiting: { word: "Waiting for its day" },
  writing: { word: "Writing" },
  late: { word: "Late: not written yet", tone: "warn" },
  starts: { word: "Starts" },
  filming: { word: "Filming", tone: "pos" },
  device_off: { word: "Device is off", tone: "neg" },
  sound: { word: "Waiting for the sound", tone: "warn" },
  joining: { word: "Joining", tone: "pos" },
  join_failed: { word: "Not joined here", tone: "neg" },
  collecting: { word: "Filmed" },
  joined: { word: "Joined here", tone: "pos" },
  uploading: { word: "Uploading" },
};

const partsOf = (count: number): string => `${count} ${count === 1 ? "part" : "parts"}`;

function shareLine(job: MakeJob): string {
  const by = new Map<string, number>();
  for (const share of job.shares) if (share.state === "sent") by.set(share.laptop, (by.get(share.laptop) ?? 0) + share.parts);
  const filmed = [...by].map(([laptop, parts]) => `${laptop} has filmed ${partsOf(parts)}`).join(", ");
  const now = job.shares.filter((share) => share.state === "rendering").map((share) => share.laptop).join(", ");
  return [filmed ? `${filmed}.` : "", now ? `Filming now: ${now}.` : ""].filter(Boolean).join(" ");
}

function stateLine(video: MakeVideo, devices: MakeDevice[]): string {
  const job = video.job;
  const names = devices.filter((one) => video.filmOn.includes(one.id)).map((one) => one.name).join(", ");
  switch (video.state) {
    case "writing": return "The maker laptop has taken it and is writing it.";
    case "late": return `Filming was set for ${makeWhen(video.filmAt)}, but the maker laptop has not sent the scenes yet. Filming starts by itself when they arrive.`;
    case "starts": return `It is written. Filming starts ${makeWhen(video.filmAt)}.`;
    case "filming": return job ? `${job.sent} of ${partsOf(job.parts)} filmed. ${shareLine(job) || "No device has taken a part yet."}` : "";
    case "device_off": return names ? `Not online now: ${names}. The video waits for ${video.filmOn.length > 1 ? "one of them" : "it"}.` : "The device ticked for it was cut or removed. Pick another.";
    case "sound": return job ? `All ${partsOf(job.parts)} are here. The maker laptop has not sent the sound yet.` : "";
    case "joining": return "All parts are here. The app is joining them with the sound.";
    case "join_failed": return "The app could not join the parts. The maker laptop joins them instead.";
    case "collecting": return "All parts are filmed. The maker laptop collects and joins them.";
    case "joined": return job ? `${partsOf(job.parts)} joined in the app${job.joinedAt ? ` at ${job.joinedAt.slice(11, 16)}` : ""}. ${Math.max(1, Math.round(job.videoBytes / MB))} MB. The maker laptop sends it to YouTube.` : "";
    case "uploading": return "It is going to YouTube.";
    default: return video.filmAt ? `Nothing has started. Filming may start ${makeWhen(video.filmAt)}.` : "Nothing has started yet.";
  }
}

// A video joined in the app, fetched in pieces and played or saved from the screen.
function Watch({ video }: { video: MakeVideo }) {
  const [address, setAddress] = useState("");
  const [got, setGot] = useState(-1);
  const [problem, setProblem] = useState("");
  const alive = useRef(true);
  const job = video.job;

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  useEffect(() => () => { if (address) URL.revokeObjectURL(address); }, [address]);

  async function fetchAll(): Promise<string> {
    if (address || !job) return address;
    setProblem("");
    setGot(0);
    const pieces: BlobPart[] = [];
    for (let offset = 0, size = 1; offset < size; ) {
      const result = await apiPost<MakeAnswer>(ENDPOINTS.videoIdeas.renderCloud, { call: "make-video", data: { jobId: job.id, offset } });
      const text = result.ok && result.data?.ok ? result.data.data?.bytes : undefined;
      if (!alive.current) return "";
      if (!text) {
        setGot(-1);
        setProblem((result.ok ? result.data?.note : result.error) || "The video could not be fetched. Try again.");
        return "";
      }
      const bytes = Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
      pieces.push(bytes);
      offset += bytes.length;
      size = result.data?.data?.size ?? 0;
      setGot(offset);
    }
    const made = URL.createObjectURL(new Blob(pieces, { type: "video/mp4" }));
    setAddress(made);
    setGot(-1);
    return made;
  }

  async function save() {
    const from = await fetchAll();
    if (!from) return;
    const link = document.createElement("a");
    link.href = from;
    link.download = `${video.title.replace(/[^\p{L}\p{N} _-]+/gu, "").trim() || "video"}.mp4`;
    link.click();
  }

  if (!job?.canWatch) return <p className={own.sum}>This video is too large to watch here. The maker laptop has it.</p>;
  return (
    <>
      {address ? <video className={own.player} src={address} controls playsInline /> : null}
      <p className={own.row}>
        {address ? null : <Button look="primary" disabled={got >= 0} onClick={() => void fetchAll()}>Watch</Button>}
        <Button disabled={got >= 0} onClick={() => void save()}>Download</Button>
        <span className={kit.note} role="status">{got >= 0 ? `Fetching ${Math.round(got / MB)} of ${Math.max(1, Math.round(job.videoBytes / MB))} MB…` : problem}</span>
      </p>
    </>
  );
}

// Render laptops: every planned video that is not on YouTube yet, where it stands, and its devices, start time and joining.
export function VideosWaiting({ making }: { making: Making }) {
  const [openId, setOpenId] = useState("");
  const { view, missing, busy, note, run } = making;
  if (missing || !view) return null;
  const videos = view.videos ?? [];
  const devices = view.devices ?? [];
  const filming = videos.filter((one) => one.state === "filming").length;
  const next = videos.filter((one) => one.filmAt && ["waiting", "writing", "starts"].includes(one.state)).map((one) => one.filmAt as string).sort()[0];
  const hint = videos.length === 0 ? undefined : [`${videos.length} to make`, filming ? `${filming} filming now` : "", next ? `next start ${makeWhen(next)}` : ""].filter(Boolean).join(" · ");
  return (
    <Panel title="Videos waiting" hint={hint}>
      {videos.length === 0 ? <p className={kit.note}>No planned video is waiting. Approve an idea on Ideas and it shows here.</p> : videos.map((video) => {
        const state = STATE[video.state] ?? STATE.waiting;
        const job = video.job;
        return (
          <div key={video.id} className={own.item} data-video={video.id} data-state={video.state}>
            <div className={own.top}>
              <div>
                <b>{video.title}</b>
                <small>{[video.channel, video.plannedOn ? `public ${formatDay(video.plannedOn)}` : "no day yet", FORMAT_TEXT[video.format] ?? video.format, WAY_TEXT[video.makeAs]].join(" · ")}</small>
              </div>
              <Chip tone={state.tone}>{video.state === "starts" ? `Starts ${makeWhen(video.filmAt)}` : state.word}</Chip>
            </div>
            <p className={own.line}>{stateLine(video, devices)}</p>
            {job && video.state !== "joined" ? <div className={own.bar} role="progressbar" aria-label="Parts filmed" aria-valuemin={0} aria-valuemax={job.parts} aria-valuenow={job.sent}><i style={{ width: `${job.parts ? Math.round((job.sent / job.parts) * 100) : 0}%` }} /></div> : null}
            {video.state === "joined" ? <Watch video={video} /> : null}
            {openId === video.id ? (
              <div className={own.box}>
                <MakeChoices video={video} devices={devices} busy={busy} note={note} onSave={(choice) => run("make-save", { ideaId: video.id, ...choice })} onClose={() => setOpenId("")} />
              </div>
            ) : (
              <p className={own.row}>
                <span className={own.sum}>Film on: {makeDevices(video, devices)} · Start: {video.filmAt ? makeWhen(video.filmAt) : "when written"} · Join: {video.joinIn === "app" ? "in the app" : "on the maker laptop"}{video.aiMark ? " · AI mark" : ""}</span>
                <Button onClick={() => setOpenId(video.id)} disabled={busy}>Change</Button>
              </p>
            )}
          </div>
        );
      })}
      {openId ? null : <p className={kit.note} role="status">{note}</p>}
    </Panel>
  );
}

// Channel settings: whether this channel's videos may be made as AI video. Saved at once, apart from the form's Save.
export function ChannelAiVideo({ channelId }: { channelId: string }) {
  const { view, missing, busy, note, run } = useMaking();
  const channel = view?.channels?.find((one) => one.id === channelId);
  if (missing || !channel) return null;
  return (
    <div className={own.f} data-ai-video={channelId}>
      <span className={kit.label}>Videos can be AI video</span>
      <span className={kit.pills} role="group" aria-label="Videos can be AI video">
        {[false, true].map((on) => (
          <button key={String(on)} type="button" className={kit.pill} aria-pressed={channel.aiVideo === on} disabled={busy} onClick={() => void run("make-channel", { channelId, aiVideo: on })}>{on ? "On" : "Off"}</button>
        ))}
      </span>
      <small>Clips made by an AI video model from written shots. Saved at once. With Cartoon on as well, you choose for each planned video. An AI video always gets YouTube&apos;s AI mark.</small>
      <span className={kit.note} role="status">{note}</span>
    </div>
  );
}
