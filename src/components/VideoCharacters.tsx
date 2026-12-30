"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay } from "@/lib/format";
import type { CharacterAnswer, CharacterVersion, RenderView, VideoChannel, VideoChannelsView, VideoCharacter } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import Button from "./Button";
import Chip from "./Chip";
import kit from "./Kit.module.css";
import PageHead from "./PageHead";
import Panel from "./Panel";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import ai from "./VideoAi.module.css";
import { VideoParts } from "./VideoChannelBar";
import shared from "./VideoChannels.module.css";
import styles from "./VideoCharacters.module.css";

const REFRESH_MS = 20000;
const IMAGE_SIDE = 1600;
const IMAGES_MAX = 3;
const KINDS = ["Girl", "Boy", "Woman", "Man", "Animal", "Robot", "Other creature"];
const SPEAKS = ["Tamil and English", "Tamil", "English"];
const STYLES = ["Soft cartoon", "Flat cartoon", "Anime", "Close to real"];
const PICTURES = [["front", "Front"], ["side", "Side"], ["face", "Face"], ["expressions", "Expressions"]] as const;
const STATE: Record<string, { text: string; tone?: "warn" }> = {
  new: { text: "Not sent", tone: "warn" }, pending: { text: "Pending", tone: "warn" }, designing: { text: "Designing" },
  check: { text: "Ready to check", tone: "warn" }, approved: { text: "Approved" }, replaced: { text: "Replaced" },
};
const FIELDS = [
  ["clothes", "Clothes", "Yellow kurta, blue jeans, red shoes"], ["colours", "Main colours", "Yellow, blue"],
  ["carries", "Always carries", "A small notebook"], ["role", "Role in your videos", "Asks the questions"],
  ["power", "Power or skill", "Sees where money goes"], ["famousFor", "Famous for", "A savings jar"],
  ["personality", "Personality", "Curious, cheerful, a little impatient"], ["line", "Favourite line", "Wait, show me the number!"],
  ["family", "Friends or family among your characters", "Kumar's daughter"], ["voice", "Voice", "Young, bright, medium speed"],
] as const;
const CAN = ["Read the character details and images you sent", "Say it has started, and how far it is", "Send back the character file, pictures and a note"];
const CANNOT = ["See banks, investments or money data", "Approve its own work", "Upload or publish a video", "Send programs that run on your other laptops"];

const call = (name: string, data: Record<string, unknown> = {}) => apiPost<CharacterAnswer>(ENDPOINTS.videoIdeas.characters, { call: name, data });

// A photo from a phone is far larger than a designer needs: at most 1600 pixels a side, as JPEG.
async function smaller(file: File): Promise<string> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, IMAGE_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const paint = canvas.getContext("2d");
  if (!paint) throw new Error("no canvas");
  paint.fillStyle = "#fff";
  paint.fillRect(0, 0, canvas.width, canvas.height);
  paint.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
}

// The test clip arrives in pieces, only when the owner asks to watch it.
function Clip({ id, version, name }: { id: string; version: number; name: string }) {
  const [src, setSrc] = useState("");
  const [state, setState] = useState("");
  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);

  async function load() {
    setState("Getting the clip…");
    const pieces: BlobPart[] = [];
    for (let offset = 0, size = 1; offset < size; ) {
      const result = await call("clip", { id, version, offset });
      const piece = result.ok && result.data?.ok ? result.data.data : undefined;
      if (!piece?.bytes || !piece.size) return setState("The clip did not arrive. Try again.");
      const bytes = Uint8Array.from(atob(piece.bytes), (letter) => letter.charCodeAt(0));
      pieces.push(bytes);
      offset += bytes.length;
      size = piece.size;
      setState(`Getting the clip… ${Math.min(100, Math.round((offset / size) * 100))}%`);
    }
    setState("");
    setSrc(URL.createObjectURL(new Blob(pieces, { type: "video/mp4" })));
  }

  if (src) return <video className={styles.clip} src={src} controls autoPlay playsInline aria-label={`Test clip of ${name}`} />;
  return (
    <p className={ai.row}>
      <Button small onClick={() => void load()} disabled={state.startsWith("Getting")}>Watch test clip</Button>
      <span className={kit.note} role="status">{state}</span>
    </p>
  );
}

// One picture, fetched on its own so the list stays small.
function Picture({ id, version, kind, label, at }: { id: string; version: number; kind: string; label: string; at: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let live = true;
    void call("file", { id, version, kind }).then((result) => {
      const file = result.ok && result.data?.ok ? result.data.data : undefined;
      if (live && file?.bytes) setSrc(`data:${file.mime};base64,${file.bytes}`);
    });
    return () => {
      live = false;
    };
  }, [id, version, kind, at]);
  return (
    <figure>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt={label} /> : <span aria-hidden="true" />}
      <figcaption>{label}</figcaption>
    </figure>
  );
}

const videoMessage = (): string => `Make one short video with my characters. Follow ${window.location.origin}/cartoon-kit/character-video.md
Do all the work yourself: ask me no questions and do not wait for my reply.
Site: ${window.location.origin}
AI key: (paste the key for the channel here)`;

function line(version: CharacterVersion): string {
  const on = formatDay(version.at.slice(0, 10));
  if (version.state === "new") return "Not sent to design yet";
  if (version.state === "pending") return "Waiting for a designer laptop";
  if (version.state === "designing") return `${version.laptop || "A laptop"} is working on it${version.progress ? `: ${version.progress}` : ""}`;
  return `${version.laptop ? `Built on ${version.laptop} · ` : ""}${on}`;
}

function CharacterRow({ one, channels, busy, act }: { one: VideoCharacter; channels: VideoChannel[]; busy: boolean; act: (name: string, data: Record<string, unknown>) => Promise<boolean> }) {
  const [changes, setChanges] = useState("");
  const [open, setOpen] = useState<"" | "improve" | "delete">("");
  const latest = one.versions[one.versions.length - 1];
  if (!latest) return null;
  const state = STATE[latest.state] ?? { text: latest.state };
  const shown = [...one.versions].reverse().find((version) => version.files.some((kind) => kind !== "model" && kind !== "clip"));
  const approved = [...one.versions].reverse().find((version) => version.state === "approved");
  const asking = latest.state === "check" || open === "improve";
  return (
    <li className={styles.one}>
      <div className={styles.head}>
        <div>
          <b>{one.name}</b>
          <small>{[one.details.kind, one.details.age].filter(Boolean).join(" · ")}</small>
          <small>Version {latest.version} · {line(latest)}</small>
          {latest.changes ? <small>Your changes: {latest.changes}</small> : null}
          {latest.note ? <small>Note from the laptop: {latest.note}</small> : null}
          {approved && approved.version !== latest.version ? <small>Version {approved.version} stays approved until you approve a newer one.</small> : null}
        </div>
        <span className={ai.row}>
          <Chip tone={state.tone}>{state.text}</Chip>
          {latest.state === "new" ? <Button small look="primary" onClick={() => void act("send", { id: one.id })} disabled={busy}>Send to design</Button> : null}
          {latest.state === "designing" ? <Button small look="quiet" onClick={() => void act("takeback", { id: one.id })} disabled={busy}>Take back</Button> : null}
          {latest.state === "approved" && open !== "improve" ? <Button small onClick={() => setOpen("improve")} disabled={busy}>Improve</Button> : null}
          {open === "delete" ? (
            <>
              <Button small look="danger" onClick={() => void act("delete", { id: one.id })} disabled={busy}>Yes, delete it</Button>
              <Button small look="quiet" onClick={() => setOpen("")} disabled={busy}>Keep it</Button>
            </>
          ) : <Button small look="quiet" onClick={() => setOpen("delete")} disabled={busy}>Delete</Button>}
        </span>
      </div>
      {one.channels && channels.length ? (
        <div className={ai.row} role="group" aria-label={`Channels that use ${one.name}`}>
          <span className={kit.label}>Used on</span>
          {channels.map((channel) => (
            <label key={channel.id} className={styles.tick}>
              <input type="checkbox" checked={one.channels?.includes(channel.id) ?? false} disabled={busy} onChange={(event) => void act("channel", { id: one.id, channelId: channel.id, on: event.target.checked })} /> {channel.title}
            </label>
          ))}
        </div>
      ) : null}
      {open === "delete" ? <p className={kit.note}>The character, every version, its pictures and its file are deleted for good.</p> : null}
      {shown ? (
        <div className={styles.views}>
          {PICTURES.filter(([kind]) => shown.files.includes(kind)).map(([kind, label]) => (
            <Picture key={`${shown.version}-${kind}`} id={one.id} version={shown.version} kind={kind} label={shown.version === latest.version ? label : `${label}, version ${shown.version}`} at={shown.at} />
          ))}
        </div>
      ) : null}
      {shown?.files.includes("clip") ? <Clip key={`${shown.version}-${shown.at}`} id={one.id} version={shown.version} name={one.name} /> : null}
      {asking ? (
        <div className={styles.more}>
          <label className={shared.field}>
            <span className={kit.label}>What should change?{latest.state === "check" ? " (only if you are not happy)" : ""}</span>
            <textarea className={`${kit.input} ${styles.text}`} value={changes} maxLength={2000} placeholder="Longer hair, softer smile" onChange={(event) => setChanges(event.target.value)} />
          </label>
          <p className={ai.row}>
            {latest.state === "check" ? <Button small look="primary" onClick={() => void act("approve", { id: one.id })} disabled={busy}>Approve</Button> : null}
            <Button small onClick={() => void act("changes", { id: one.id, text: changes.trim() }).then((done) => { if (done) { setChanges(""); setOpen(""); } })} disabled={busy || !changes.trim()}>Ask for version {latest.version + 1}</Button>
            {open === "improve" ? <Button small look="quiet" onClick={() => setOpen("")} disabled={busy}>Cancel</Button> : null}
          </p>
        </div>
      ) : null}
    </li>
  );
}

function NewCharacter({ laptops, onDone, onClose }: { laptops: { id: string; name: string }[]; onDone: (note: string) => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const text = (name: string): string => String(form.get(name) ?? "").trim();
    const images = form.getAll("images").filter((one): one is File => one instanceof File && one.size > 0);
    const details = Object.fromEntries(["kind", "age", "looks", "speaks", "style", "never", ...FIELDS.map(([name]) => name)].map((name) => [name, text(name)]));
    if (!text("name") || !details.age) return setNote("Give a name and the age it looks.");
    if (!details.looks && !images.length) return setNote("Say how it looks, or add a reference image.");
    if (images.length > IMAGES_MAX) return setNote("Choose at most 3 images.");
    if (!form.get("confirmed")) return setNote("Tick that this is your own character or that you have the right to use the images.");
    setBusy(true);
    setNote("");
    let pictures: string[];
    try {
      pictures = await Promise.all(images.map(smaller));
    } catch {
      setBusy(false);
      return setNote("One of the images could not be read. Use a JPEG or PNG.");
    }
    const made = await call("create", { name: text("name"), details, confirmed: true, laptopId: text("laptopId") });
    const id = made.ok && made.data?.ok ? made.data.data?.id : undefined;
    if (!id) {
      setBusy(false);
      return setNote((made.ok ? made.data?.note : made.error) || "The character was not saved. Try again.");
    }
    for (const [index, bytes] of pictures.entries()) {
      const sent = await call("ref", { id, n: index + 1, bytes });
      if (!sent.ok || !sent.data?.ok) {
        setBusy(false);
        return onDone(`Saved, but image ${index + 1} did not arrive, so it is not sent yet. Delete it and add it again.`);
      }
    }
    const sent = await call("send", { id });
    setBusy(false);
    onDone((sent.ok ? sent.data?.note : sent.error) || "Saved. Press Send to design.");
  }

  return (
    <Panel title="New character" hint="Only the fields marked * are needed">
      <form onSubmit={(event) => void save(event)} noValidate>
        <div className={styles.form}>
          <label className={shared.field}><span className={kit.label}>Name *</span><input className={kit.input} name="name" maxLength={40} autoFocus placeholder="Meera" /></label>
          <label className={shared.field}><span className={kit.label}>Kind *</span><select className={kit.input} name="kind">{KINDS.map((one) => <option key={one}>{one}</option>)}</select></label>
          <label className={shared.field}><span className={kit.label}>Age it looks *</span><input className={kit.input} name="age" maxLength={40} placeholder="10 years" /></label>
          <label className={`${shared.field} ${styles.wide}`}><span className={kit.label}>Reference images (up to 3; a drawing is fine)</span><input className={kit.input} type="file" name="images" accept="image/png,image/jpeg,image/webp" multiple /></label>
          <label className={`${shared.field} ${styles.wide}`}><span className={kit.label}>How it looks * (needed if there is no image)</span><textarea className={`${kit.input} ${styles.text}`} name="looks" maxLength={400} placeholder="Face, hair, skin tone, body shape, height, anything special" /></label>
          {FIELDS.map(([name, label, example]) => (
            <label key={name} className={shared.field}><span className={kit.label}>{label}</span><input className={kit.input} name={name} maxLength={400} placeholder={example} /></label>
          ))}
          <label className={shared.field}><span className={kit.label}>Speaks</span><select className={kit.input} name="speaks">{SPEAKS.map((one) => <option key={one}>{one}</option>)}</select></label>
          <label className={shared.field}><span className={kit.label}>Style</span><select className={kit.input} name="style">{STYLES.map((one) => <option key={one}>{one}</option>)}</select></label>
          <label className={`${shared.field} ${styles.wide}`}><span className={kit.label}>Never do</span><textarea className={`${kit.input} ${styles.text}`} name="never" maxLength={400} placeholder="Never angry, never gives advice" /></label>
          <label className={shared.field}>
            <span className={kit.label}>Designer laptop</span>
            <select className={kit.input} name="laptopId"><option value="">Any laptop that designs</option>{laptops.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</select>
          </label>
          <label className={`${styles.tick} ${styles.wide}`}><input type="checkbox" name="confirmed" /> This is my own character, or I have the right to use these images. It is not a film or TV character or a real person.</label>
        </div>
        <p className={shared.actions}>
          <Button look="primary" type="submit" disabled={busy}>{busy ? "Sending…" : "Send to design"}</Button>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
        </p>
        <p className={`${kit.note} ${ai.status}`} role="status">{note}</p>
      </form>
    </Panel>
  );
}

// Characters: what the owner asked a designer laptop to build, what came back, and which laptops may design.
export default function VideoCharacters() {
  const [answer, setAnswer] = useState<CharacterAnswer | null>(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const laptopView = useApi<RenderView>(ENDPOINTS.videoIdeas.renderLaptops);
  const channelView = useApi<VideoChannelsView>(ENDPOINTS.videoIdeas.channels);

  const reload = useCallback(async () => {
    const result = await call("list");
    if (result.ok && result.data?.ok) {
      setAnswer(result.data);
      setError("");
    } else {
      setError((result.ok ? result.data?.note : result.error) || "The characters could not be loaded.");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
    const timer = setInterval(() => void reload(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [reload]);

  async function act(name: string, data: Record<string, unknown>): Promise<boolean> {
    setBusy(true);
    setNote("");
    const result = await call(name, data);
    setBusy(false);
    setNote((result.ok ? result.data?.note : result.error) || "");
    await reload();
    return Boolean(result.ok && result.data?.ok);
  }

  if (!answer) return error ? <StateMessage kind="error" text={error} onRetry={() => void reload()} /> : <StateMessage kind="loading" text="Reading the characters…" />;

  const characters = answer.data?.characters ?? [];
  const jobs = new Map((answer.data?.laptops ?? []).map((one) => [one.id, one]));
  const laptops = (laptopView.data?.data?.laptops ?? []).filter((one) => !one.cut);
  return (
    <Stack>
      <PageHead title="Characters" sub="Describe a character once. Your designer laptop builds it, and you tick the channels that use it.">
        <Button look="primary" onClick={() => { setNote(""); setAdding(true); }} disabled={busy}>New character</Button>
      </PageHead>
      <VideoParts on="characters" />
      {adding ? <NewCharacter laptops={laptops.filter((one) => jobs.get(one.id)?.design)} onClose={() => setAdding(false)} onDone={(text) => { setAdding(false); setNote(text); void reload(); }} /> : null}
      <Panel title="Your characters" hint={characters.length ? `${characters.length}` : undefined}>
        {characters.length === 0 ? <p className={kit.note}>No character yet.</p> : (
          <ul className={styles.list}>{characters.map((one) => <CharacterRow key={one.id} one={one} channels={channelView.data?.channels ?? []} busy={busy} act={act} />)}</ul>
        )}
        <p className={`${kit.note} ${ai.status}`} role="status">{note || error}</p>
      </Panel>
      {characters.some((one) => one.channels?.length) ? (
        <Panel title="Make a video with them" hint="Paste into Claude on the designer laptop">
          <pre className={ai.pre}>{videoMessage()}</pre>
          <p className={kit.note}>Put a key from AI access for that channel in the last line. That key can upload to the channel: the video is private until its public time, then it shows to everyone.</p>
        </Panel>
      ) : null}
      <Panel title="Designer laptops" hint="The same keys as Render laptops">
        {laptops.length === 0 ? <p className={kit.note}>No laptop yet. Add one under Render laptops, then tick what it may do here.</p> : (
          <ul className={ai.list}>
            {laptops.map((one) => {
              const job = jobs.get(one.id) ?? { render: true, design: false };
              return (
                <li key={one.id}>
                  <div><b>{one.name}</b><small>{one.online ? "Online" : "Offline"}</small></div>
                  <label className={styles.tick}><input type="checkbox" checked={job.render} disabled={busy} onChange={(event) => void act("jobs", { laptopId: one.id, render: event.target.checked, design: job.design })} /> Video render</label>
                  <label className={styles.tick}><input type="checkbox" checked={job.design} disabled={busy} onChange={(event) => void act("jobs", { laptopId: one.id, render: job.render, design: event.target.checked })} /> Character render</label>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      <div className={shared.grid}>
        <Panel title="A designer laptop can">
          <ul className={ai.ticks}>{CAN.map((one) => <li key={one}>{one}</li>)}</ul>
        </Panel>
        <Panel title="A designer laptop cannot">
          <ul className={ai.ticks} data-no="true">{CANNOT.map((one) => <li key={one}>{one}</li>)}</ul>
        </Panel>
      </div>
    </Stack>
  );
}
