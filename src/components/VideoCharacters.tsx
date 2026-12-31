"use client";

import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay } from "@/lib/format";
import type { CharacterAnswer, CharacterField, CharacterForm, CharacterVersion, RenderView, VideoChannel, VideoChannelsView, VideoCharacter } from "@/lib/types";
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
import VideoModel from "./VideoModel";
import VideoMotions from "./VideoMotions";
import shared from "./VideoChannels.module.css";
import styles from "./VideoCharacters.module.css";

const REFRESH_MS = 20000;
const IMAGE_SIDE = 1600;
const IMAGES_MAX = 3;
const KINDS = ["Girl", "Boy", "Woman", "Man", "Animal", "Robot", "Other creature"];
const SPEAKS = ["Tamil and English", "Tamil", "English"];
const STYLES = ["Soft cartoon", "Flat cartoon", "Anime", "Close to real"];
const PICTURES = [["front", "Front"], ["side", "Side"], ["face", "Face"], ["expressions", "Expressions"]] as const;
const FORMS_MAX = 2;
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
const TEXTS: CharacterField[] = ["kind", "age", "looks", "speaks", "style", "never", ...FIELDS.map(([name]) => name)];
const SLOTS = [1, 2, 3];
const WORDS: Record<CharacterField, string> = {
  kind: "kind", age: "age", looks: "looks", speaks: "language", style: "style", never: "never do", clothes: "clothes", colours: "main colours", carries: "what it carries", role: "role",
  power: "power", famousFor: "famous for", personality: "personality", line: "favourite line", family: "friends or family", voice: "voice",
};
const CAN = ["Read the character details and images you sent", "Say it has started, and how far it is", "Send back the character file, pictures and a note"];
const CANNOT = ["See banks, investments or money data", "Approve its own work", "Upload a video, unless you tick a channel for it", "Send programs that run on your other laptops"];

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

// A Power form made from what the owner already wrote, so nothing has to be typed or uploaded again.
function powerForm(details: { power?: string; colours?: string }): CharacterForm {
  const colours = details.colours ? ` Colours: ${details.colours}.` : "";
  return { name: "Power", when: "The character's power is in use", look: `Same face as the normal form.${colours} ${details.power ?? ""}`.trim().slice(0, 400) };
}

// The test clip arrives in pieces, only when the owner asks to watch it.
function Clip({ id, version, form, name }: { id: string; version: number; form: number; name: string }) {
  const [src, setSrc] = useState("");
  const [state, setState] = useState("");
  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);

  async function load() {
    setState("Getting the clip…");
    const pieces: BlobPart[] = [];
    for (let offset = 0, size = 1; offset < size; ) {
      const result = await call("clip", { id, version, form, offset });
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
function usePicture(id: string, version: number, kind: string, at: string): string {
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
  return src;
}

function Picture({ id, version, kind, label, at }: { id: string; version: number; kind: string; label: string; at: string }) {
  const src = usePicture(id, version, kind, at);
  return (
    <figure>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt={label} /> : <span aria-hidden="true" />}
      <figcaption>{label}</figcaption>
    </figure>
  );
}

function line(version: CharacterVersion): string {
  const on = formatDay(version.at.slice(0, 10));
  if (version.state === "new") return "Not sent to design yet";
  if (version.state === "pending") return "Waiting for a designer laptop";
  if (version.state === "designing") return `${version.laptop || "A laptop"} is working on it${version.progress ? `: ${version.progress}` : ""}`;
  return `${version.laptop ? `Built on ${version.laptop} · ` : ""}${on}`;
}

// A laptop's progress line starts with the percent done, such as "35% · about 40 min left".
function percentOf(version: CharacterVersion): number | null {
  const found = version.state === "designing" ? /^(\d{1,3})%/.exec(version.progress ?? "") : null;
  return found ? Math.min(Number(found[1]), 100) : null;
}

// Adding a form: filled in already, from the character's own images and words.
function NewForm({ one, busy, act, onClose }: { one: VideoCharacter; busy: boolean; act: (name: string, data: Record<string, unknown>) => Promise<boolean>; onClose: () => void }) {
  const [form, setForm] = useState<CharacterForm>(() => (one.details.power && !one.details.forms?.length ? powerForm(one.details) : { name: "", when: "", look: "" }));
  const field = (name: keyof CharacterForm) => ({ value: form[name], onChange: (event: { target: { value: string } }) => setForm((now) => ({ ...now, [name]: event.target.value })) });
  const built = one.versions.some((version) => version.state === "check" || version.state === "approved");
  return (
    <div className={styles.more}>
      <p className={kit.note}>The new form is made from the images and details you already gave, with the same face. Change the words if you wish.</p>
      {one.refs?.length ? (
        <div className={styles.views}>
          {one.refs.map((kind, index) => <Picture key={kind} id={one.id} version={0} kind={kind} label={`Your image ${index + 1}`} at="" />)}
        </div>
      ) : null}
      <label className={shared.field}><span className={kit.label}>Form name</span><input className={kit.input} maxLength={20} placeholder="Power" {...field("name")} /></label>
      <label className={shared.field}><span className={kit.label}>Used when</span><input className={kit.input} maxLength={200} placeholder="The character fights or is angry" {...field("when")} /></label>
      <label className={shared.field}><span className={kit.label}>What is different in this form</span><textarea className={`${kit.input} ${styles.text}`} maxLength={400} placeholder="Blue glow, third eye open" {...field("look")} /></label>
      <p className={ai.row}>
        <Button small look="primary" onClick={() => void act("add-form", { id: one.id, ...form }).then((done) => { if (done) onClose(); })} disabled={busy || !form.name.trim() || !form.look.trim()}>{built ? "Send to design" : "Add the form"}</Button>
        <Button small look="quiet" onClick={onClose} disabled={busy}>Cancel</Button>
      </p>
    </div>
  );
}

// A reference image the owner gave earlier.
function Kept({ id, n }: { id: string; n: number }) {
  const src = usePicture(id, 0, `ref${n}`, "");
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt={`Image ${n}`} /> : <span aria-hidden="true" />;
}

// What the owner did with one of the three reference images, kept until Save.
type Slot = { now: "keep" } | { now: "gone" } | { now: "new"; bytes: string };

// Editing a character: its images and words. A built one changes only when a new version is asked for.
function EditCharacter({ one, latest, onDone, onClose }: { one: VideoCharacter; latest: CharacterVersion; onDone: (note: string) => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [slots, setSlots] = useState<Slot[]>(() => SLOTS.map(() => ({ now: "keep" })));
  const pickers = useRef<(HTMLInputElement | null)[]>([]);
  const built = latest.state === "check" || latest.state === "approved";
  const had = (index: number): boolean => one.refs?.includes(`ref${index + 1}`) ?? false;
  const shows = (index: number): boolean => slots[index].now === "new" || (slots[index].now === "keep" && had(index));
  const fresh = slots.some((slot) => slot.now === "new");
  const put = (index: number, slot: Slot) => setSlots((all) => all.map((old, at) => (at === index ? slot : old)));
  const options = (list: string[], mine?: string): string[] => (mine && !list.includes(mine) ? [mine, ...list] : list);

  async function pick(index: number, file?: File) {
    if (!file) return;
    try {
      put(index, { now: "new", bytes: await smaller(file) });
      setNote("");
    } catch {
      setNote("That image could not be read. Use a JPEG or PNG.");
    }
  }

  async function save(form: HTMLFormElement, build: boolean) {
    if (busy) return;
    const sent = new FormData(form);
    const text = (name: string): string => String(sent.get(name) ?? "").trim();
    const details = Object.fromEntries(TEXTS.map((name) => [name, text(name)]));
    if (!text("name") || !details.age) return setNote("Give a name and the age it looks.");
    if (!details.looks && !SLOTS.some((_, index) => shows(index))) return setNote("Say how it looks, or keep a reference image.");
    if (fresh && !sent.get("confirmed")) return setNote("Tick that you have the right to use the new images.");
    const changed = [
      ...(text("name") !== one.name ? ["name"] : []),
      ...TEXTS.filter((name) => details[name] !== (one.details[name] ?? "")).map((name) => WORDS[name]),
      ...(slots.some((slot, index) => slot.now === "new" || (slot.now === "gone" && had(index))) ? ["reference images"] : []),
    ];
    if (!changed.length) return setNote("Nothing was changed.");
    setBusy(true);
    setNote("");
    const stop = (text: string) => {
      setBusy(false);
      setNote(text);
    };
    const saved = await call("edit", { id: one.id, name: text("name"), details });
    if (!saved.ok || !saved.data?.ok) return stop((saved.ok ? saved.data?.note : saved.error) || "It was not saved. Try again.");
    for (const [index, slot] of slots.entries()) {
      if (slot.now !== "new") continue;
      const done = await call("ref", { id: one.id, n: index + 1, bytes: slot.bytes });
      if (!done.ok || !done.data?.ok) return stop(`The words are saved, but image ${index + 1} did not arrive. Press Save again.`);
    }
    for (const [index, slot] of slots.entries()) {
      if (slot.now !== "gone" || !had(index)) continue;
      const done = await call("unref", { id: one.id, n: index + 1 });
      if (!done.ok || !done.data?.ok) return stop((done.ok ? done.data?.note : done.error) || `Image ${index + 1} was not removed. Press Save again.`);
    }
    if (!build) return onDone(built ? `Saved. Version ${latest.version} stays as it is until you ask for a new one.` : "Saved. The designer laptop will use it when it starts.");
    const asked = await call("changes", { id: one.id, text: `The owner edited this character. Changed: ${changed.join(", ")}. Build it again from the details and reference images as they are now.` });
    onDone((asked.ok ? asked.data?.note : asked.error) || "Saved.");
  }

  return (
    <form className={styles.more} onSubmit={(event) => { event.preventDefault(); void save(event.currentTarget, built); }} noValidate>
      <p className={kit.note}>{built ? `Videos keep using the approved version until you approve a new one.` : "Not built yet: the designer laptop will use what you save here."}</p>
      <span className={kit.label}>Reference images (up to 3; a drawing is fine)</span>
      <div className={styles.views}>
        {SLOTS.map((n, index) => {
          const slot = slots[index];
          return (
            <figure key={n}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {slot.now === "new" ? <img src={`data:image/jpeg;base64,${slot.bytes}`} alt={`New image ${n}`} /> : shows(index) ? <Kept id={one.id} n={n} /> : <span aria-hidden="true" />}
              <figcaption>{slot.now === "new" ? `Image ${n}, new` : slot.now === "gone" && had(index) ? `Image ${n}, will be removed` : `Image ${n}`}</figcaption>
              <p>
                <input ref={(node) => { pickers.current[index] = node; }} type="file" accept="image/png,image/jpeg,image/webp" aria-label={`Choose image ${n}`} onChange={(event) => { void pick(index, event.target.files?.[0]); event.target.value = ""; }} />
                <Button small onClick={() => pickers.current[index]?.click()} disabled={busy}>{shows(index) ? "Change" : "Add"}</Button>
                {shows(index) ? <Button small look="quiet" onClick={() => put(index, { now: "gone" })} disabled={busy}>Remove</Button> : null}
                {slot.now === "gone" && had(index) ? <Button small look="quiet" onClick={() => put(index, { now: "keep" })} disabled={busy}>Put back</Button> : null}
              </p>
            </figure>
          );
        })}
      </div>
      {fresh ? <label className={styles.tick}><input type="checkbox" name="confirmed" /> I have the right to use the new images. They do not show a film or TV character or a real person.</label> : null}
      <div className={styles.form}>
        <label className={shared.field}><span className={kit.label}>Name *</span><input className={kit.input} name="name" maxLength={40} defaultValue={one.name} /></label>
        <label className={shared.field}><span className={kit.label}>Kind *</span><select className={kit.input} name="kind" defaultValue={one.details.kind}>{options(KINDS, one.details.kind).map((kind) => <option key={kind}>{kind}</option>)}</select></label>
        <label className={shared.field}><span className={kit.label}>Age it looks *</span><input className={kit.input} name="age" maxLength={40} defaultValue={one.details.age} /></label>
        <label className={`${shared.field} ${styles.wide}`}><span className={kit.label}>How it looks * (needed if there is no image)</span><textarea className={`${kit.input} ${styles.text}`} name="looks" maxLength={400} defaultValue={one.details.looks} /></label>
        {FIELDS.map(([name, label]) => (
          <label key={name} className={shared.field}><span className={kit.label}>{label}</span><input className={kit.input} name={name} maxLength={400} defaultValue={one.details[name]} /></label>
        ))}
        <label className={shared.field}><span className={kit.label}>Speaks</span><select className={kit.input} name="speaks" defaultValue={one.details.speaks}>{options(SPEAKS, one.details.speaks).map((speaks) => <option key={speaks}>{speaks}</option>)}</select></label>
        <label className={`${shared.field} ${styles.wide}`}><span className={kit.label}>Style</span><input className={kit.input} name="style" maxLength={400} list={`styles-${one.id}`} defaultValue={one.details.style} /><datalist id={`styles-${one.id}`}>{STYLES.map((style) => <option key={style} value={style} />)}</datalist></label>
        <label className={`${shared.field} ${styles.wide}`}><span className={kit.label}>Never do</span><textarea className={`${kit.input} ${styles.text}`} name="never" maxLength={400} defaultValue={one.details.never} /></label>
      </div>
      <p className={ai.row}>
        <Button small look="primary" type="submit" disabled={busy}>{busy ? "Saving…" : built ? `Save and build version ${latest.version + 1}` : "Save"}</Button>
        {built ? <Button small onClick={(event) => { const form = event.currentTarget.form; if (form) void save(form, false); }} disabled={busy}>Save only</Button> : null}
        <Button small look="quiet" onClick={onClose} disabled={busy}>Cancel</Button>
        <span className={kit.note} role="status">{note}</span>
      </p>
    </form>
  );
}

function CharacterRow({ one, channels, busy, act, onChange, say }: { one: VideoCharacter; channels: VideoChannel[]; busy: boolean; act: (name: string, data: Record<string, unknown>) => Promise<boolean>; onChange: () => Promise<void>; say: (note: string) => void }) {
  const [changes, setChanges] = useState("");
  const [open, setOpen] = useState<"" | "improve" | "delete" | "edit">("");
  const [picked, setPicked] = useState(0);
  const [adding, setAdding] = useState(false);
  const [where, setWhere] = useState("");
  const latest = one.versions[one.versions.length - 1];
  if (!latest) return null;
  const state = STATE[latest.state] ?? { text: latest.state };
  const forms = one.details.forms ?? [];
  const tab = Math.min(picked, forms.length);
  const prefix = tab ? `f${tab + 1}-` : "";
  const shown = [...one.versions].reverse().find((version) => PICTURES.some(([kind]) => version.files.includes(prefix + kind)));
  const names = ["Normal", ...forms.map((form) => form.name)];
  const form = tab ? forms[tab - 1] : null;
  const ask = where ? `In the ${where} form only: ${changes.trim()}` : changes.trim();
  const approved = [...one.versions].reverse().find((version) => version.state === "approved");
  const asking = latest.state === "check" || open === "improve";
  const percent = percentOf(latest);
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
          {open !== "edit" ? <Button small onClick={() => setOpen("edit")} disabled={busy}>Edit</Button> : null}
          {open === "delete" ? (
            <>
              <Button small look="danger" onClick={() => void act("delete", { id: one.id })} disabled={busy}>Yes, delete it</Button>
              <Button small look="quiet" onClick={() => setOpen("")} disabled={busy}>Keep it</Button>
            </>
          ) : <Button small look="quiet" onClick={() => setOpen("delete")} disabled={busy}>Delete</Button>}
        </span>
      </div>
      {percent === null ? null : <progress className={styles.bar} value={percent} max={100} aria-label={`${one.name}: ${percent}% done`} />}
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
      {open === "edit" && latest.state === "designing" ? (
        <p className={ai.row}>
          <span className={kit.note}>{latest.laptop || "A laptop"} is working on this character. Press Take back first, or wait until it is finished, then edit.</span>
          <Button small look="quiet" onClick={() => setOpen("")}>Close</Button>
        </p>
      ) : null}
      {open === "edit" && latest.state !== "designing" ? <EditCharacter one={one} latest={latest} onClose={() => setOpen("")} onDone={(text) => { setOpen(""); say(text); void onChange(); }} /> : null}
      <div className={kit.pills} role="group" aria-label={`Forms of ${one.name}`}>
        {forms.length ? names.map((name, index) => <button key={name} type="button" className={kit.pill} aria-pressed={index === tab} onClick={() => setPicked(index)}>{name}</button>) : null}
        {forms.length < FORMS_MAX && latest.state !== "designing" && !adding ? <button type="button" className={kit.pill} onClick={() => setAdding(true)} disabled={busy}>+ Add form</button> : null}
      </div>
      {adding ? <NewForm one={one} busy={busy} act={act} onClose={() => setAdding(false)} /> : null}
      {form ? (
        <div className={ai.row}>
          <span className={kit.note}>{form.when ? `Used when: ${form.when}. ` : ""}{form.look}</span>
          {tab === forms.length && latest.state !== "designing" ? <Button small look="quiet" onClick={() => void act("remove-form", { id: one.id }).then((done) => { if (done) setPicked(0); })} disabled={busy}>Remove this form</Button> : null}
        </div>
      ) : null}
      <VideoModel one={one} form={tab + 1} call={call} onChange={onChange} />
      {shown ? (
        <div className={styles.views}>
          {PICTURES.filter(([kind]) => shown.files.includes(prefix + kind)).map(([kind, label]) => (
            <Picture key={`${shown.version}-${prefix}${kind}`} id={one.id} version={shown.version} kind={prefix + kind} label={shown.version === latest.version ? label : `${label}, version ${shown.version}`} at={shown.at} />
          ))}
        </div>
      ) : forms.length && tab ? <p className={kit.note}>No pictures of this form yet.</p> : null}
      {shown?.files.includes(`${prefix}clip`) ? <Clip key={`${shown.version}-${prefix}${shown.at}`} id={one.id} version={shown.version} form={tab + 1} name={one.name} /> : null}
      {asking ? (
        <div className={styles.more}>
          <label className={shared.field}>
            <span className={kit.label}>What should change?{latest.state === "check" ? " (only if you are not happy)" : ""}</span>
            <textarea className={`${kit.input} ${styles.text}`} value={changes} maxLength={2000} placeholder="Longer hair, softer smile" onChange={(event) => setChanges(event.target.value)} />
          </label>
          {forms.length ? (
            <label className={shared.field}>
              <span className={kit.label}>In which form</span>
              <select className={kit.input} value={where} onChange={(event) => setWhere(event.target.value)}><option value="">All forms</option>{names.map((name) => <option key={name} value={name}>{name}</option>)}</select>
            </label>
          ) : null}
          <p className={ai.row}>
            {latest.state === "check" ? <Button small look="primary" onClick={() => void act("approve", { id: one.id })} disabled={busy}>{forms.length ? "Approve all forms" : "Approve"}</Button> : null}
            <Button small onClick={() => void act("changes", { id: one.id, text: ask }).then((done) => { if (done) { setChanges(""); setOpen(""); } })} disabled={busy || !changes.trim()}>Ask for version {latest.version + 1}</Button>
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
    const forms = details.power && form.get("powerForm") ? [powerForm(details)] : [];
    const made = await call("create", { name: text("name"), details: { ...details, forms }, confirmed: true, laptopId: text("laptopId") });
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
          <label className={`${styles.tick} ${styles.wide}`}><input type="checkbox" name="powerForm" defaultChecked /> Also make a Power form, from what you write in “Power or skill”.</label>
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
          <ul className={styles.list}>{characters.map((one) => <CharacterRow key={one.id} one={one} channels={channelView.data?.channels ?? []} busy={busy} act={act} onChange={reload} say={setNote} />)}</ul>
        )}
        <p className={`${kit.note} ${ai.status}`} role="status">{note || error}</p>
      </Panel>
      <VideoMotions motions={answer.data?.motions ?? []} call={call} onChange={reload} />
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
