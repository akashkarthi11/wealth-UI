"use client";

import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay } from "@/lib/format";
import type { CharacterAnswer, CharacterField, CharacterForm, CharacterTrialClip, CharacterVersion, RenderView, VideoChannel, VideoChannelsView, VideoCharacter } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import Button from "./Button";
import Chip from "./Chip";
import kit from "./Kit.module.css";
import PageHead from "./PageHead";
import Panel from "./Panel";
import panel from "./Panel.module.css";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import ai from "./VideoAi.module.css";
import { VideoParts } from "./VideoChannelBar";
import VideoModel from "./VideoModel";
import VideoMotions, { WANTED_MOTIONS } from "./VideoMotions";
import shared from "./VideoChannels.module.css";
import styles from "./VideoCharacters.module.css";

const REFRESH_MS = 20000;
const IMAGE_SIDE = 1600;
const IMAGES_MAX = 3;
const KEPT_PICTURES = 40;
const KINDS = ["Girl", "Boy", "Woman", "Man", "Animal", "Robot", "Other creature"];
const SPEAKS = ["Tamil and English", "Tamil", "English"];
const STYLES = ["Soft cartoon", "Flat cartoon", "Anime", "Close to real"];
const WHOLE = [["front", "Front"], ["side", "Side"]] as const;
const CLOSE = [["face", "Face"], ["expressions", "Expressions"]] as const;
const FORMS_MAX = 2;
const STATE: Record<string, { text: string; tone?: "warn" | "pos" }> = {
  new: { text: "Not sent", tone: "warn" }, pending: { text: "Pending", tone: "warn" }, designing: { text: "Designing" },
  check: { text: "Ready to check", tone: "warn" }, approved: { text: "Approved", tone: "pos" }, replaced: { text: "Replaced" },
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
const STEPS = [
  ["Who it is", "Only this step is needed. The fields marked * must be filled."],
  ["Character", "All optional. The more you say, the closer the first version comes."],
  ["Send", "Check and send. You can still change everything after the first version."],
] as const;
const CAN = ["Read the character details and images you sent", "Say it has started, and how far it is", "Send back the character file, pictures and a note"];
const CANNOT = ["See banks, investments or money data", "Approve its own work", "Upload a video, unless you tick a channel for it", "Send programs that run on your other laptops"];

type Act = (name: string, data: Record<string, unknown>) => Promise<boolean>;
type Part = "sheet" | "new" | "studio";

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

// A clip arrives in pieces, only when the owner asks to watch it. ask = the call that gives a piece of it.
function Clip({ ask, data, label, button = "Watch test clip" }: { ask: string; data: Record<string, unknown>; label: string; button?: string }) {
  const [src, setSrc] = useState("");
  const [state, setState] = useState("");
  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);

  async function load() {
    setState("Getting the clip…");
    const pieces: BlobPart[] = [];
    for (let offset = 0, size = 1; offset < size; ) {
      const result = await call(ask, { ...data, offset });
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

  if (src) return <video className={styles.clip} src={src} controls autoPlay playsInline aria-label={label} />;
  return (
    <p className={ai.row}>
      <Button small onClick={() => void load()} disabled={state.startsWith("Getting")}>{button}</Button>
      <span className={kit.note} role="status">{state}</span>
    </p>
  );
}

// Pictures already fetched, so going from one character to another and back asks for nothing twice.
const kept = new Map<string, string>();
// How often a character's own images were changed here, so a changed one is fetched again.
const turned = new Map<string, number>();

function forget(id: string) {
  turned.set(id, (turned.get(id) ?? 0) + 1);
  for (const key of [...kept.keys()]) if (key.startsWith(`${id}/0/`)) kept.delete(key);
}

// One picture, fetched on its own so the list stays small. "" until it has arrived.
function usePicture(id: string, version: number, kind: string, at: string): string {
  const key = `${id}/${version}/${kind}/${at}/${version ? 0 : turned.get(id) ?? 0}`;
  const [got, setGot] = useState<{ key: string; src: string } | null>(null);
  useEffect(() => {
    if (!kind || kept.has(key)) return;
    let live = true;
    void call("file", { id, version, kind }).then((result) => {
      const file = result.ok && result.data?.ok ? result.data.data : undefined;
      if (!file?.bytes) return;
      const src = `data:${file.mime};base64,${file.bytes}`;
      if (kept.size >= KEPT_PICTURES) kept.delete(kept.keys().next().value ?? "");
      kept.set(key, src);
      if (live) setGot({ key, src });
    });
    return () => {
      live = false;
    };
  }, [key, id, version, kind]);
  return kept.get(key) ?? (got?.key === key ? got.src : "");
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

// The small round face in the row of characters: the built face, else the owner's first image, else the first letter.
function Face({ one }: { one: VideoCharacter }) {
  const built = [...one.versions].reverse().find((version) => version.files.includes("face"));
  const kind = built ? "face" : one.refs?.[0] ?? "";
  const src = usePicture(one.id, built?.version ?? 0, kind, built?.at ?? "");
  return (
    <span className={styles.thumb} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {kind && src ? <img src={src} alt="" /> : one.name.slice(0, 1).toUpperCase()}
    </span>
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

const TRIAL_SHOTS = ["The face", "The body", "The hard one: a full turn"];
// A Kaggle account's device name starts with this; its trial is one shot made by three models.
const KAGGLE_NAME = "Kaggle · ";
const AGNES_NAME = "Agnes AI";
interface KaggleNow { account: string; state: string; note: string }

// "14 min to make · 5 s · 121 pictures · 7.6 GB of the card", from what the laptop measured. Only what it sent is said.
function measured(clip: CharacterTrialClip | undefined): string {
  if (!clip) return "";
  const amount = (value: number | undefined) => (typeof value === "number" ? String(Math.round(value * 10) / 10) : "");
  return [
    amount(clip.minutes) ? `${amount(clip.minutes)} min to make` : "",
    amount(clip.seconds) ? `${amount(clip.seconds)} s long` : "",
    amount(clip.pictures) ? `${amount(clip.pictures)} pictures${amount(clip.picturesASecond) ? ` at ${amount(clip.picturesASecond)} a second` : ""}` : "",
    amount(clip.peakMemoryGb) ? `${amount(clip.peakMemoryGb)} GB of the card` : "",
  ].filter(Boolean).join(" · ");
}

// The free AI models Kaggle can use, by their number in the server's kaggle/ai-trial.py.
const KAGGLE_MODELS = [
  { n: 3, name: "Wan 2.2 5B", about: "the largest, and the slowest" },
  { n: 2, name: "Wan 2.1 light", about: "in between" },
  { n: 1, name: "LTX-Video", about: "the smallest, and the fastest" },
];

// AI clips of the character from the owner's own images, for the owner to judge: made on the designer laptop, or one on Kaggle with the model the owner picks.
function Trial({ one, busy, act, onKaggle, onAgnes }: { one: VideoCharacter; busy: boolean; act: Act; onKaggle: (id: string, fresh: boolean, model: number) => Promise<string>; onAgnes: (id: string, fresh: boolean) => Promise<string> }) {
  const [again, setAgain] = useState(false);
  const [sending, setSending] = useState(false);
  const [asking, setAsking] = useState(false);
  // What Kaggle answered to the button, and what its accounts say now.
  const [said, setSaid] = useState("");
  const [clouds, setClouds] = useState<KaggleNow[]>([]);
  const idle = !one.trial || one.trial.state === "waiting";
  useEffect(() => {
    if (!idle) return;
    let on = true;
    const read = () => void apiPost<{ data?: { clouds?: KaggleNow[] } }>(ENDPOINTS.videoIdeas.renderCloud, { call: "view", data: {} }).then((result) => { if (on && result.ok) setClouds(result.data?.data?.clouds ?? []); });
    read();
    const timer = setInterval(read, REFRESH_MS);
    return () => { on = false; clearInterval(timer); };
  }, [idle, said]);
  const kaggleNow = (
    <>
      {said ? <p className={`${kit.note} ${ai.status}`} role="status">{said}</p> : null}
      {clouds.filter((cloud) => cloud.state === "starting" || cloud.state === "working" || cloud.note).map((cloud) => (
        <p key={cloud.account} className={styles.said}><span>Kaggle account {cloud.account}</span>{cloud.state === "starting" ? cloud.note || "Starting. Kaggle takes some minutes to give a machine." : cloud.state === "working" ? "Working." : cloud.note}</p>
      ))}
    </>
  );
  const trial = one.trial;
  const forAi = (one.refs ?? []).filter((kind) => !one.refsNoAi?.includes(kind)).length;
  const start = (label: string, primary = false) => (
    <Button small look={primary ? "primary" : undefined} onClick={() => void act("trial", { id: one.id }).then(() => setAgain(false))} disabled={busy || !forAi}>{label}</Button>
  );
  const remove = (label: string) => <Button small look="quiet" onClick={() => void act("untrial", { id: one.id })} disabled={busy}>{label}</Button>;
  const kaggle = (label: string) => (
    <Button small onClick={() => { setSaid(""); setAsking(true); }} disabled={busy || sending || asking || !forAi}>{sending ? "Asking…" : label}</Button>
  );
  // fresh: the trial is asked for first; else the waiting one is given to Kaggle.
  const toKaggle = (fresh: boolean, model: number) => {
    setSending(true);
    setAsking(false);
    void onKaggle(one.id, fresh, model).then(setSaid).finally(() => { setSending(false); setAgain(false); });
  };
  const models = (fresh: boolean) => asking ? (
    <div role="group" aria-label="Which AI model makes the clip on Kaggle">
      <p className={kit.note}>Which AI model should make the clip? Kaggle makes one clip, with the one you pick.</p>
      <p className={ai.row}>
        {KAGGLE_MODELS.map((model) => <Button key={model.n} small onClick={() => toKaggle(fresh, model.n)} disabled={busy || sending}>{model.name}</Button>)}
        <Button small look="quiet" onClick={() => setAsking(false)} disabled={busy}>Cancel</Button>
      </p>
      <p className={kit.note}>{KAGGLE_MODELS.map((model) => `${model.name}: ${model.about}`).join(". ")}.</p>
    </div>
  ) : null;
  const agnes = (label: string, fresh: boolean) => (
    <Button small onClick={() => { setSending(true); setSaid(""); void onAgnes(one.id, fresh).then(setSaid).finally(() => { setSending(false); setAgain(false); }); }} disabled={busy || sending || !forAi}>{sending ? "Asking…" : label}</Button>
  );
  const onCloud = (trial?.laptop ?? "").startsWith(KAGGLE_NAME);
  // Made by the Agnes AI service: one clip, no laptop.
  const byAgnes = trial?.result?.software === AGNES_NAME || (!trial?.laptop && (trial?.progress ?? "").startsWith(AGNES_NAME)) || (!trial?.laptop && (trial?.note ?? "").includes(AGNES_NAME));
  const maker = onCloud ? "Kaggle" : byAgnes ? AGNES_NAME : "the laptop";
  if (!trial) {
    return (
      <div className={styles.more}>
        <p className={kit.note}>Three short AI clips of {one.name}, drawn from the images ticked for AI video and made on your designer laptop with a free model. They show whether the face stays the same and how many minutes one clip takes. Nothing more of AI video is built until you like them.</p>
        <p className={ai.row}>
          {start("Make 3 AI trial clips", true)}
          {kaggle("Make one on Kaggle")}
          {agnes("Make one with Agnes AI", true)}
          {forAi ? null : <span className={kit.note}>Add a reference image and tick it for AI video first.</span>}
        </p>
        {models(true)}
        <p className={kit.note}>On Kaggle, one of your Kaggle accounts makes one short clip with the free AI model you pick. The first ticked image goes to that Kaggle account for it. With Agnes AI, that outside service makes one clip in some minutes; the first ticked image is sent to it.</p>
        {kaggleNow}
      </div>
    );
  }
  if (trial.state === "waiting") {
    return (
      <div className={styles.more}>
        <p className={ai.row}><Chip tone="warn" dot>Waiting for a device</Chip>{kaggle("Make one on Kaggle")}{agnes("Make one with Agnes AI", false)}{remove("Take back")}</p>
        {models(false)}
        <p className={kit.note}>It starts when the designer laptop next looks for work: the laptop must be on, with its Claude Code following the designer guide. Or give it to Kaggle: a Kaggle account from Render laptops starts and makes one clip with the AI model you pick.</p>
        {kaggleNow}
      </div>
    );
  }
  if (trial.state === "making") {
    const found = /^(\d{1,3})%/.exec(trial.progress);
    return (
      <div className={styles.more}>
        <p className={ai.row}><Chip>Making the clips</Chip>{remove("Take back")}</p>
        <p className={kit.note} role="status">{byAgnes ? trial.progress || "Agnes AI is making the clip." : `${trial.laptop || "A laptop"} is making them${trial.progress ? `: ${trial.progress}` : "."}`}</p>
        {found ? <progress className={styles.bar} value={Math.min(Number(found[1]), 100)} max={100} aria-label={`AI trial of ${one.name}: ${found[1]}% done`} /> : null}
      </div>
    );
  }
  const result = trial.result ?? {};
  const facts = [
    ["Model", result.model], ["Made with", result.software], ["Graphics card", [result.card, result.memory].filter(Boolean).join(", ")], [onCloud ? "Kaggle memory" : "Laptop memory", result.ram], ["Clip size", result.size],
    ["Install took", typeof result.installMinutes === "number" ? `${Math.round(result.installMinutes)} min` : ""], ["Space on disk", typeof result.diskGb === "number" ? `${Math.round(result.diskGb)} GB` : ""],
    ["Fewer pictures", result.fewerPictures],
  ].filter(([, value]) => value);
  return (
    <>
      <p className={ai.row}>
        {trial.state === "done" ? <Chip tone="pos">{byAgnes || (onCloud && trial.clips.length === 1) ? "1 clip ready" : `${trial.clips.length} of 3 clips ready`}</Chip> : <Chip tone="warn" dot>The trial did not work</Chip>}
        <span className={kit.note}>{[trial.laptop ? `Made on ${trial.laptop}` : byAgnes ? "Made by Agnes AI" : "", formatDay(trial.at.slice(0, 10))].filter(Boolean).join(" · ")}</span>
      </p>
      {trial.clips.length ? (
        <div className={styles.formCols}>
          {trial.clips.map((n) => {
            const about = result.clips?.find((clip) => clip.n === n);
            return (
              <section key={`${n}-${trial.at}`} className={styles.formCol} aria-label={`Trial clip ${n}`}>
                <div className={styles.formHead}><h4>{onCloud ? `Clip ${n}` : `Clip ${n}: ${TRIAL_SHOTS[n - 1] ?? ""}`}</h4></div>
                {about?.shot ? <p className={kit.note}>{about.shot}</p> : null}
                <Clip ask="trial-clip" data={{ id: one.id, n }} label={`AI trial clip ${n} of ${one.name}`} button={`Watch clip ${n}`} />
                {measured(about) ? <p className={styles.said}><span>Measured</span>{measured(about)}</p> : null}
                {about?.weak ? <p className={styles.said}><span>{onCloud ? "About this clip" : "What the laptop saw wrong"}</span>{about.weak}</p> : null}
              </section>
            );
          })}
        </div>
      ) : null}
      {trial.note ? <p className={styles.said}><span>Note from {maker}</span>{trial.note}</p> : null}
      {facts.length ? <div className={styles.facts}><dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></div> : null}
      {trial.state === "done" ? <p className={kit.note}>You judge the clips: is it {one.name} all the way through, and is the time for one clip acceptable? The rest of AI video is built only if you say yes.</p> : null}
      <p className={ai.row}>
        {again ? (
          <>
            {start("Yes, make them again")}
            {kaggle("Yes, on Kaggle")}
            {agnes("Yes, with Agnes AI", true)}
            <Button small look="quiet" onClick={() => { setAgain(false); setAsking(false); }} disabled={busy}>Keep these</Button>
            <span className={kit.note}>What is here is deleted and made new.</span>
          </>
        ) : (
          <>
            <Button small onClick={() => setAgain(true)} disabled={busy || !forAi}>{trial.state === "done" ? "Make again" : "Try again"}</Button>
            {remove("Remove the trial")}
          </>
        )}
      </p>
      {again ? models(true) : null}
    </>
  );
}

// Adding a form: filled in already, from the character's own images and words.
function NewForm({ one, busy, act, onClose }: { one: VideoCharacter; busy: boolean; act: Act; onClose: () => void }) {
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
      forget(one.id);
      if (!done.ok || !done.data?.ok) return stop(`The words are saved, but image ${index + 1} did not arrive. Press Save again.`);
    }
    for (const [index, slot] of slots.entries()) {
      if (slot.now !== "gone" || !had(index)) continue;
      const done = await call("unref", { id: one.id, n: index + 1 });
      forget(one.id);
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

// One character as a full sheet: whole-body pictures, the facts, every form side by side, then its versions.
function CharacterSheet({ one, channels, busy, act, onChange, say }: { one: VideoCharacter; channels: VideoChannel[]; busy: boolean; act: Act; onChange: () => Promise<void>; say: (note: string) => void }) {
  // Gives the AI trial to Kaggle: asks for the trial first when there is none, then starts a Kaggle account for it.
  const onKaggle = async (id: string, fresh: boolean, model: number) => {
    if (fresh && !(await act("trial", { id }))) return "";
    const result = await apiPost<{ ok: boolean; note?: string | null }>(ENDPOINTS.videoIdeas.renderCloud, { call: "trial", data: { model } });
    const answer = (result.ok ? result.data?.note : result.error) || "Kaggle could not be asked. Try again.";
    say(answer);
    await onChange();
    return answer;
  };
  // Gives the AI trial to Agnes AI: asks for the trial first when there is none.
  const onAgnes = async (id: string, fresh: boolean) => {
    if (fresh && !(await act("trial", { id }))) return "";
    const result = await call("trial-agnes", { id });
    const answer = (result.ok ? result.data?.note : result.error) || "Agnes AI could not be asked. Try again.";
    say(answer);
    await onChange();
    return answer;
  };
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
  const names = ["Normal", ...forms.map((form) => form.name)];
  const prefixOf = (index: number) => (index ? `f${index + 1}-` : "");
  // The newest version that holds a picture of that form.
  const shownOf = (index: number) => [...one.versions].reverse().find((version) => [...WHOLE, ...CLOSE].some(([kind]) => version.files.includes(prefixOf(index) + kind)));
  const labelOf = (label: string, version: CharacterVersion) => (version.version === latest.version ? label : `${label}, version ${version.version}`);
  const ask = where ? `In the ${where} form only: ${changes.trim()}` : changes.trim();
  const approved = [...one.versions].reverse().find((version) => version.state === "approved");
  const asking = latest.state === "check" || open === "improve";
  const percent = percentOf(latest);
  const shown = shownOf(tab);
  const whole = shown ? WHOLE.filter(([kind]) => shown.files.includes(prefixOf(tab) + kind)) : [];
  const facts = [["Kind", one.details.kind], ["Age it looks", one.details.age], ["Main colours", one.details.colours], ["Power or skill", one.details.power]].filter(([, value]) => value);
  const canAdd = forms.length < FORMS_MAX && latest.state !== "designing";
  return (
    <section className={`${panel.panel} ${styles.paper}`} aria-label={one.name}>
      <div className={styles.paperHead}>
        <div>
          <h2 className={styles.name}>{one.name}</h2>
          <p className={kit.note}>{[one.details.kind, one.details.age, `Version ${latest.version}`, line(latest)].filter(Boolean).join(" · ")}</p>
          {approved && approved.version !== latest.version ? <p className={kit.note}>Version {approved.version} stays approved until you approve a newer one.</p> : null}
        </div>
        <span className={ai.row}>
          <Chip tone={state.tone} dot={state.tone === "warn"}>{state.text}</Chip>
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
      {open === "delete" ? <p className={kit.note}>The character, every version, its pictures and its file are deleted for good.</p> : null}
      {open === "edit" && latest.state === "designing" ? (
        <p className={ai.row}>
          <span className={kit.note}>{latest.laptop || "A laptop"} is working on this character. Press Take back first, or wait until it is finished, then edit.</span>
          <Button small look="quiet" onClick={() => setOpen("")}>Close</Button>
        </p>
      ) : null}
      {open === "edit" && latest.state !== "designing" ? <EditCharacter one={one} latest={latest} onClose={() => setOpen("")} onDone={(text) => { setOpen(""); say(text); void onChange(); }} /> : null}
      {forms.length ? (
        <div className={kit.pills} role="group" aria-label={`Forms of ${one.name}`}>
          {names.map((name, index) => <button key={name} type="button" className={kit.pill} aria-pressed={index === tab} onClick={() => setPicked(index)}>{name}</button>)}
        </div>
      ) : null}
      <div className={styles.paperGrid}>
        <div className={styles.turn}>
          {shown && whole.length ? whole.map(([kind, label]) => (
            <Picture key={`${shown.version}-${prefixOf(tab)}${kind}`} id={one.id} version={shown.version} kind={prefixOf(tab) + kind} label={labelOf(label, shown)} at={shown.at} />
          )) : !tab && one.refs?.length ? one.refs.map((kind, index) => (
            <Picture key={kind} id={one.id} version={0} kind={kind} label={`Your image ${index + 1}`} at="" />
          )) : <p className={`${kit.note} ${styles.none}`}>{tab ? "No pictures of this form yet." : "No picture yet. The laptop sends them with the first version."}</p>}
        </div>
        <div className={styles.facts}>
          <dl>
            {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            {one.channels && channels.length ? (
              <div>
                <dt>Used on</dt>
                <dd className={styles.ticks} role="group" aria-label={`Channels that use ${one.name}`}>
                  {channels.map((channel) => (
                    <label key={channel.id} className={styles.tick}>
                      <input type="checkbox" checked={one.channels?.includes(channel.id) ?? false} disabled={busy} onChange={(event) => void act("channel", { id: one.id, channelId: channel.id, on: event.target.checked })} /> {channel.title}
                    </label>
                  ))}
                </dd>
              </div>
            ) : null}
            {one.refsNoAi && one.refs?.length ? (
              <div>
                <dt>For AI video</dt>
                <dd className={styles.ticks} role="group" aria-label={`Images of ${one.name} used for AI video`}>
                  {one.refs.map((kind) => (
                    <label key={kind} className={styles.tick}>
                      <input type="checkbox" checked={!one.refsNoAi?.includes(kind)} disabled={busy} onChange={(event) => void act("ref-ai", { id: one.id, n: Number(kind.slice(3)), on: event.target.checked })} />
                      <span className={styles.mini}><Kept id={one.id} n={Number(kind.slice(3))} /></span> Image {kind.slice(3)}
                    </label>
                  ))}
                  <span className={kit.note}>An AI video draws {one.name} from the ticked images, not from the 3D model.</span>
                </dd>
              </div>
            ) : null}
          </dl>
          {latest.changes ? <p className={styles.said}><span>You asked</span>{latest.changes}</p> : null}
          {latest.note ? <p className={styles.said}><span>Note from the laptop</span>{latest.note}</p> : null}
          {percent === null ? null : <progress className={styles.bar} value={percent} max={100} aria-label={`${one.name}: ${percent}% done`} />}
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
        </div>
      </div>
      <h3 className={styles.sub}>Forms</h3>
      <div className={styles.formCols}>
        {names.map((name, index) => {
          const of = shownOf(index);
          const close = of ? CLOSE.filter(([kind]) => of.files.includes(prefixOf(index) + kind)) : [];
          const form = index ? forms[index - 1] : null;
          return (
            <section key={name} className={styles.formCol} data-on={index === tab ? "true" : undefined} aria-label={`${name} form`}>
              <div className={styles.formHead}>
                <h4>{name} form</h4>
                {forms.length && index !== tab ? <Button small look="quiet" onClick={() => setPicked(index)}>Show above</Button> : null}
              </div>
              {form ? <p className={kit.note}>{form.when ? `Used when: ${form.when}. ` : ""}{form.look}</p> : null}
              {of && close.length ? (
                <div className={styles.pair}>
                  {close.map(([kind, label]) => <Picture key={`${of.version}-${prefixOf(index)}${kind}`} id={one.id} version={of.version} kind={prefixOf(index) + kind} label={labelOf(label, of)} at={of.at} />)}
                </div>
              ) : null}
              {of?.files.includes(`${prefixOf(index)}clip`) ? <Clip key={`${of.version}-${prefixOf(index)}${of.at}`} ask="clip" data={{ id: one.id, version: of.version, form: index + 1 }} label={`Test clip of ${one.name}`} /> : null}
              <VideoModel one={one} form={index + 1} call={call} onChange={onChange} />
              {form && index === forms.length && latest.state !== "designing" ? (
                <p className={ai.row}><Button small look="quiet" onClick={() => void act("remove-form", { id: one.id }).then((done) => { if (done) setPicked(0); })} disabled={busy}>Remove this form</Button></p>
              ) : null}
            </section>
          );
        })}
        {canAdd ? adding ? <NewForm one={one} busy={busy} act={act} onClose={() => setAdding(false)} /> : (
          <button type="button" className={styles.addForm} onClick={() => setAdding(true)} disabled={busy}>+ Add a form<small>Made from the same face and details</small></button>
        ) : null}
      </div>
      <h3 className={styles.sub}>AI video trial</h3>
      <Trial key={one.id} one={one} busy={busy} act={act} onKaggle={onKaggle} onAgnes={onAgnes} />
      <h3 className={styles.sub}>Versions</h3>
      <ol className={styles.line}>
        {one.versions.map((version) => (
          <li key={version.version} data-state={version.state === "approved" ? "ok" : version.state === "replaced" ? "old" : "now"}>
            <i aria-hidden="true" />
            <b>Version {version.version}</b>
            <span>{(STATE[version.state] ?? { text: version.state }).text}</span>
            <small>{formatDay(version.at.slice(0, 10))}</small>
          </li>
        ))}
      </ol>
    </section>
  );
}

// Three short steps instead of twenty fields at once. Every field stays in the form, so one Send reads them all.
function NewCharacter({ laptops, onDone, onClose }: { laptops: { id: string; name: string }[]; onDone: (note: string) => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [step, setStep] = useState(0);

  const refuse = (at: number, text: string) => { setStep(at); setNote(text); };

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    // Enter in a field of an earlier step goes on, it does not send.
    if (step < STEPS.length - 1) return setStep(step + 1);
    const form = new FormData(event.currentTarget);
    const text = (name: string): string => String(form.get(name) ?? "").trim();
    const images = form.getAll("images").filter((one): one is File => one instanceof File && one.size > 0);
    const details = Object.fromEntries(TEXTS.map((name) => [name, text(name)]));
    if (!text("name") || !details.age) return refuse(0, "Give a name and the age it looks.");
    if (!details.looks && !images.length) return refuse(0, "Say how it looks, or add a reference image.");
    if (images.length > IMAGES_MAX) return refuse(0, "Choose at most 3 images.");
    if (!form.get("confirmed")) return refuse(2, "Tick that this is your own character or that you have the right to use the images.");
    setBusy(true);
    setNote("");
    let pictures: string[];
    try {
      pictures = await Promise.all(images.map(smaller));
    } catch {
      setBusy(false);
      return refuse(0, "One of the images could not be read. Use a JPEG or PNG.");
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

  const last = step === STEPS.length - 1;
  return (
    <section className={`${panel.panel} ${styles.paper}`} aria-label="New character">
      <h2 className={styles.name}>New character</h2>
      <ol className={styles.steps}>
        {STEPS.map(([name], index) => (
          <li key={name} data-on={index === step ? "true" : undefined} data-done={index < step ? "true" : undefined}>
            <button type="button" onClick={() => { setNote(""); setStep(index); }} disabled={busy} aria-current={index === step ? "step" : undefined}><i aria-hidden="true">{index < step ? "✓" : index + 1}</i>{name}</button>
          </li>
        ))}
      </ol>
      <p className={kit.note}>{STEPS[step][1]}</p>
      <form onSubmit={(event) => void save(event)} noValidate>
        <div className={styles.form} hidden={step !== 0}>
          <label className={shared.field}><span className={kit.label}>Name *</span><input className={kit.input} name="name" maxLength={40} autoFocus placeholder="Meera" /></label>
          <label className={shared.field}><span className={kit.label}>Kind *</span><select className={kit.input} name="kind">{KINDS.map((one) => <option key={one}>{one}</option>)}</select></label>
          <label className={shared.field}><span className={kit.label}>Age it looks *</span><input className={kit.input} name="age" maxLength={40} placeholder="10 years" /></label>
          <label className={`${shared.field} ${styles.wide}`}><span className={kit.label}>Reference images (up to 3; a drawing is fine)</span><input className={kit.input} type="file" name="images" accept="image/png,image/jpeg,image/webp" multiple /></label>
          <label className={`${shared.field} ${styles.wide}`}><span className={kit.label}>How it looks * (needed if there is no image)</span><textarea className={`${kit.input} ${styles.text}`} name="looks" maxLength={400} placeholder="Face, hair, skin tone, body shape, height, anything special" /></label>
        </div>
        <div className={styles.form} hidden={step !== 1}>
          {FIELDS.map(([name, label, example]) => (
            <label key={name} className={shared.field}><span className={kit.label}>{label}</span><input className={kit.input} name={name} maxLength={400} placeholder={example} /></label>
          ))}
          <label className={shared.field}><span className={kit.label}>Speaks</span><select className={kit.input} name="speaks">{SPEAKS.map((one) => <option key={one}>{one}</option>)}</select></label>
          <label className={shared.field}><span className={kit.label}>Style</span><select className={kit.input} name="style">{STYLES.map((one) => <option key={one}>{one}</option>)}</select></label>
          <label className={`${shared.field} ${styles.wide}`}><span className={kit.label}>Never do</span><textarea className={`${kit.input} ${styles.text}`} name="never" maxLength={400} placeholder="Never angry, never gives advice" /></label>
        </div>
        <div className={styles.form} hidden={!last}>
          <label className={shared.field}>
            <span className={kit.label}>Designer laptop</span>
            <select className={kit.input} name="laptopId"><option value="">Any laptop that designs</option>{laptops.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</select>
          </label>
          <label className={`${styles.tick} ${styles.wide}`}><input type="checkbox" name="powerForm" defaultChecked /> Also make a Power form, from what you write in “Power or skill”.</label>
          <label className={`${styles.tick} ${styles.wide}`}><input type="checkbox" name="confirmed" /> This is my own character, or I have the right to use these images. It is not a film or TV character or a real person.</label>
        </div>
        <p className={styles.formEnd}>
          {step ? <Button onClick={() => { setNote(""); setStep(step - 1); }} disabled={busy}>Back</Button> : <Button onClick={onClose} disabled={busy}>Cancel</Button>}
          {last ? <Button look="primary" type="submit" disabled={busy}>{busy ? "Sending…" : "Send to design"}</Button> : <Button look="primary" onClick={() => { setNote(""); setStep(step + 1); }}>Next</Button>}
          {step === 0 ? <Button look="quiet" onClick={() => { setNote(""); setStep(STEPS.length - 1); }}>Skip to send</Button> : null}
        </p>
        <p className={`${kit.note} ${ai.status}`} role="status">{note}</p>
      </form>
    </section>
  );
}

// Characters: the cast as a row of faces, one character at a time as a full sheet, and the studio (movements, laptops) behind its own face.
export default function VideoCharacters() {
  const [answer, setAnswer] = useState<CharacterAnswer | null>(null);
  const [error, setError] = useState("");
  const [part, setPart] = useState<Part>("sheet");
  const [chosen, setChosen] = useState("");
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
  const stateOf = (one: VideoCharacter) => one.versions[one.versions.length - 1]?.state ?? "";
  // The one that waits for the owner opens first.
  const current = characters.find((one) => one.id === chosen) ?? characters.find((one) => stateOf(one) === "check") ?? characters[0];
  const jobs = new Map((answer.data?.laptops ?? []).map((one) => [one.id, one]));
  const laptops = (laptopView.data?.data?.laptops ?? []).filter((one) => !one.cut);
  const motions = answer.data?.motions ?? [];
  const added = WANTED_MOTIONS.filter((name) => motions.some((one) => one.name.toLowerCase() === name.toLowerCase())).length;
  const online = laptops.filter((one) => one.online && jobs.get(one.id)?.design).length;
  const open = (next: Part, id = "") => { setNote(""); setPart(next); if (id) setChosen(id); };
  return (
    <Stack>
      <PageHead title="Characters" sub="Describe a character once. Your designer laptop builds it, and you tick the channels that use it.">
        <Button look="primary" onClick={() => open("new")} disabled={busy}>New character</Button>
      </PageHead>
      <VideoParts on="characters" />
      <nav className={styles.faces} aria-label="Your characters">
        {characters.map((one) => {
          const state = stateOf(one);
          return (
            <button key={one.id} type="button" aria-pressed={part === "sheet" && one.id === current?.id} onClick={() => open("sheet", one.id)}>
              <Face one={one} />
              <b>{one.name}</b>
              <small data-tone={STATE[state]?.tone === "warn" ? "warn" : undefined}>{STATE[state]?.text ?? state}</small>
            </button>
          );
        })}
        <button type="button" aria-pressed={part === "new"} onClick={() => open("new")} disabled={busy}>
          <span className={styles.thumb} aria-hidden="true">+</span>
          <b>New</b>
          <small>&nbsp;</small>
        </button>
        <button type="button" className={styles.studio} aria-pressed={part === "studio"} onClick={() => open("studio")}>
          <span className={styles.thumb} aria-hidden="true">⚙</span>
          <b>Studio</b>
          <small>{added} of {WANTED_MOTIONS.length} · {online} online</small>
        </button>
      </nav>
      {note || error ? <p className={`${kit.note} ${ai.status}`} role="status">{note || error}</p> : null}
      {part === "new" ? (
        <NewCharacter laptops={laptops.filter((one) => jobs.get(one.id)?.design)} onClose={() => open("sheet")} onDone={(text) => { setPart("sheet"); setNote(text); void reload(); }} />
      ) : part === "studio" ? (
        <>
          <VideoMotions motions={motions} call={call} onChange={reload} />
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
        </>
      ) : current ? (
        <CharacterSheet key={current.id} one={current} channels={channelView.data?.channels ?? []} busy={busy} act={act} onChange={reload} say={setNote} />
      ) : (
        <div className={styles.empty}>
          <h2>No character yet</h2>
          <p className={kit.note}>Describe your first character. A laptop builds it; you approve it.</p>
          <Button look="primary" onClick={() => open("new")}>New character</Button>
        </div>
      )}
    </Stack>
  );
}
