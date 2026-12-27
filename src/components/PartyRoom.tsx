"use client";

import { CSSProperties, ReactNode, useEffect, useId, useRef, useState } from "react";

import { MESSAGES } from "@/lib/constants";
import type { MovieParty, MoviePartyState } from "@/lib/types";
import { useBackClose } from "@/lib/useBackClose";
import { useMedia } from "@/lib/useMedia";

import Button from "./Button";
import Chip from "./Chip";
import ConfirmDialog from "./ConfirmDialog";
import { lettersOf } from "./Mono";
import Sheet from "./Sheet";
import StateMessage from "./StateMessage";
import css from "./PartyRoom.module.css";

const IDLE_MS = 3500;
const UPRIGHT_PHONE = "(max-width: 699px) and (orientation: portrait)";

const ICONS = {
  play: "M8 5v14l11-7z",
  pause: "M6 5h4v14H6zM14 5h4v14h-4z",
  back: "M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20z",
  mic: "M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V22h2v-3.1A7 7 0 0 0 19 12z",
  cam: "M17 10.5V7a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5l4 4v-11z",
  sync: "M12 4V1L8 5l4 4V6a6 6 0 0 1 0 12 6 6 0 0 1-6-6H4a8 8 0 1 0 8-8z",
  vol: "M3 9v6h4l5 5V4L7 9zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z",
  full: "M5 5h5v2H7v3H5zm9 0h5v5h-2V7h-3zM5 14h2v3h3v2H5zm12 0h2v5h-5v-2h3z",
  set: "M3 17v2h6v-2zM3 5v2h10V5zm10 16v-2h8v-2h-8v-2h-2v6zM7 9v2H3v2h4v2h2V9zm14 4v-2H11v2zm-6-4h2V7h4V5h-4V3h-2z",
  lock: "M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5zm-3 8V7a3 3 0 0 1 6 0v3z",
  unlock: "M18 8h-1V7a5 5 0 0 0-9.9-1l1.9.4A3 3 0 0 1 15 7v1H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2z",
} as const;

const cx = (...names: Array<string | false | undefined>) => names.filter(Boolean).join(" ");

export function RoomIcon({ name }: { name: keyof typeof ICONS }) {
  return <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={ICONS[name]} /></svg>;
}

export interface Seat {
  name: string;
  // Who it is to the viewer ("You") and the state word a screen reader hears.
  label: string;
  word: string;
  here: boolean;
  talking?: boolean;
}

// One person as two letters in a ring: green once they are here.
export function Face({ name, here, talking, small }: { name: string; here: boolean; talking?: boolean; small?: boolean }) {
  return <span className={cx(css.face, here && css.faceHere, talking && css.faceTalk, small && css.faceSmall)} title={name} aria-hidden="true">{lettersOf(name, true)}</span>;
}

// The people of a party as overlapping faces, read out as one sentence.
export function Faces({ seats }: { seats: Seat[] }) {
  return (
    <span className={css.faces} role="img" aria-label={seats.map((s) => `${s.label}: ${s.word}`).join(", ")}>
      {seats.map((s, i) => <Face key={`${s.name}-${i}`} name={s.name} here={s.here} talking={s.talking} small />)}
    </span>
  );
}

// A caution in one line: the word Note, then the text.
export function Notice({ children }: { children: ReactNode }) {
  return <p className={css.notice} role="status"><Chip tone="warn">Note</Chip>{children}</p>;
}

interface RangeProps {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  disabled?: boolean;
  title?: string;
  onChange: (value: number) => void;
  // The finger or key let go: the value is final.
  onCommit?: () => void;
}

// A slider with the filled part in green.
export function Range({ label, min, max, step, value, disabled, title, onChange, onCommit }: RangeProps) {
  const filled = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <input
      className={css.range}
      type="range"
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      title={title}
      style={{ "--p": `${filled}%` } as CSSProperties}
      onChange={(event) => onChange(Number(event.target.value))}
      onPointerUp={onCommit}
      onKeyUp={onCommit}
    />
  );
}

// Play or pause for everyone, with the host's skips or the guest's Sync around it.
export function Transport({ playing, onToggle, before, after }: { playing: boolean; onToggle: () => void; before?: ReactNode; after?: ReactNode }) {
  const text = playing ? "Pause for everyone" : "Play for everyone";
  return (
    <div className={css.transport}>
      {before}
      <button type="button" className={css.play} aria-label={text} onClick={onToggle}><RoomIcon name={playing ? "pause" : "play"} /></button>
      {after}
      <span className={css.caption}>{text}</span>
    </div>
  );
}

export interface RoomPerson {
  id: string;
  name: string;
  label: string;
  host: boolean;
  here: boolean;
  talking: boolean;
}

// Everyone of the party as the room shows them: the host first, then the guests.
export function peopleOf(party: MovieParty, state: MoviePartyState | null, talking: string[]): RoomPerson[] {
  const names = new Map<string, string>([[party.hostId, party.hostName]]);
  for (const member of party.members) if (!names.has(member.userId)) names.set(member.userId, member.name);
  return [...names].map(([id, name]) => ({
    id,
    name: name || "Someone",
    label: id === state?.me ? "You" : name || "Someone",
    host: id === party.hostId,
    here: state ? id === state.me || (state.peers ?? []).includes(id) : false,
    talking: talking.includes(id),
  }));
}

const wordOf = (p: RoomPerson) => [p.host ? "Host" : "", p.talking ? "Speaking" : p.here ? "Here" : "Not here yet"].filter(Boolean).join(" · ");

// What the room needs to know about its own window: full screen, upright phone or not, and whether the buttons are resting.
export function useRoomScreen(nativeFull?: () => void) {
  const box = useRef<HTMLDivElement | null>(null);
  const fades = useRef(false);
  const timer = useRef<number | null>(null);
  const [full, setFull] = useState(false);
  const [canFull, setCanFull] = useState(true);
  const [shown, setShown] = useState(true);
  const [panel, setPanel] = useState<"" | "settings" | "end">("");
  const upright = useMedia(UPRIGHT_PHONE);
  const hasNative = Boolean(nativeFull);

  useEffect(() => {
    setCanFull(hasNative || typeof document.documentElement.requestFullscreen === "function");
    const onChange = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [hasNative]);

  // The whole room goes full screen so the buttons stay reachable; an iPhone only allows the video itself.
  function toggleFull() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (box.current?.requestFullscreen) void box.current.requestFullscreen().catch(() => undefined);
    else nativeFull?.();
  }

  // The buttons show; while the film runs they rest again a few seconds after the last move.
  function wake() {
    setShown(true);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = fades.current ? window.setTimeout(() => setShown(false), IDLE_MS) : null;
  }

  return { box, fades, full, canFull, toggleFull, stacked: upright && !full, shown, wake, panel, setPanel };
}

export type RoomScreen = ReturnType<typeof useRoomScreen>;

export interface RoomVoice {
  on: boolean;
  muted: boolean;
  join: () => void;
  mute: () => void;
  leave: () => void;
  // Left out where the room has no camera.
  camera?: { on: boolean; toggle: () => void };
}

interface RoomLock {
  on: boolean;
  toggle: () => void;
}

function VoiceButtons({ voice }: { voice: RoomVoice }) {
  if (!voice.on) return <Button small className={css.glass} onClick={voice.join}><RoomIcon name="mic" />Join voice</Button>;
  return (
    <>
      <Button small className={cx(css.glass, voice.muted ? css.mute : css.live)} aria-pressed={voice.muted} onClick={voice.mute}><RoomIcon name="mic" />{voice.muted ? "Unmute" : "Mute"}</Button>
      {voice.camera ? <Button small className={cx(css.glass, voice.camera.on && css.live)} aria-pressed={voice.camera.on} onClick={voice.camera.toggle}><RoomIcon name="cam" />{voice.camera.on ? "Camera off" : "Camera on"}</Button> : null}
      <Button small className={css.glass} onClick={voice.leave}>Leave voice</Button>
    </>
  );
}

function LockButton({ lock, className }: { lock: RoomLock; className?: string }) {
  return (
    <button type="button" className={cx(css.round, css.lock, className)} aria-label={lock.on ? "Unlock the screen" : "Lock the screen"} aria-pressed={lock.on} onClick={lock.toggle}>
      <RoomIcon name={lock.on ? "lock" : "unlock"} />
    </button>
  );
}

function Rows({ people }: { people: RoomPerson[] }) {
  return (
    <ul className={css.rows}>
      {people.map((p) => (
        <li key={p.id}>
          <Face name={p.name} here={p.here} talking={p.talking} />
          <span className={css.who}><b>{p.label}</b><small>{wordOf(p)}</small></span>
        </li>
      ))}
    </ul>
  );
}

interface RoomProps {
  screen: RoomScreen;
  party: MovieParty;
  people: RoomPerson[];
  // Still joining, could not join (the reason, null when it did), or the party is over: the room then shows only that.
  joining: boolean;
  failed: string | null;
  closed: boolean;
  playing: boolean;
  // The picture has its own buttons (YouTube): the bars sit above and below it and never rest.
  docked?: boolean;
  // The film runs and nothing waits for a tap, so the bars may rest.
  fade?: boolean;
  // The viewer hid the buttons.
  hidden?: boolean;
  lock?: RoomLock;
  note: string;
  voice: RoomVoice;
  voiceNote: string;
  tip: string;
  seek?: ReactNode;
  transport?: ReactNode;
  volume?: ReactNode;
  // The room's own part of the settings sheet.
  settings?: ReactNode;
  onLeave: () => void;
  onEnd: () => void;
  // The picture.
  children: ReactNode;
}

// The watching room of a party, over the whole window. The buttons lie over the picture; on an upright phone the picture stays on top and they sit under it.
export default function PartyRoom({ screen, party, people, joining, failed, closed, playing, docked = false, fade = false, hidden = false, lock, note, voice, voiceNote, tip, seek, transport, volume, settings, onLeave, onEnd, children }: RoomProps) {
  const titleId = useId();
  const { stacked, panel, setPanel } = screen;
  const live = !joining && failed === null && !closed;
  const here = people.filter((p) => p.here).length;
  const count = `${here} of ${people.length} here`;
  const talkers = people.filter((p) => p.talking);
  const canFade = fade && live && !stacked && !docked && !panel;
  const idle = live && (hidden || (canFade && !screen.shown));

  useBackClose(true, onLeave);

  useEffect(() => {
    const scrollLock = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = scrollLock;
    };
  }, []);

  useEffect(() => {
    screen.fades.current = canFade;
    screen.wake();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canFade]);

  useEffect(() => {
    if (!live) setPanel("");
  }, [live, setPanel]);

  // The question is drawn outside the room, so the room leaves full screen first.
  function askEnd() {
    if (document.fullscreenElement) void document.exitFullscreen();
    setPanel("end");
  }

  const chips = (
    <div className={css.chips}>
      <Chip><i className={cx(css.dot, !playing && css.dotOff)} />{playing ? "Playing" : "Paused"}</Chip>
      {talkers.length ? <Chip>{talkers.map((p) => p.label).join(", ")} speaking</Chip> : null}
      {docked ? <Chip>YouTube</Chip> : null}
    </div>
  );
  const settingsButton = <Button small className={css.glass} onClick={() => setPanel("settings")}><RoomIcon name="set" />Settings</Button>;
  const fullButton = screen.canFull ? <Button small className={css.glass} onClick={screen.toggleFull}><RoomIcon name="full" />{screen.full ? "Exit full screen" : "Full screen"}</Button> : null;

  return (
    <div
      ref={screen.box}
      className={cx(css.room, stacked ? css.stacked : css.over, docked && !stacked && css.docked, idle && css.idle, live && lock?.on && css.locked)}
      onPointerMove={screen.wake}
      onPointerDown={screen.wake}
    >
      <div className={css.tops}>
        <header className={css.top}>
          <Button small className={css.glass} onClick={onLeave}><RoomIcon name="back" />Leave</Button>
          <div className={css.title}>
            <h1>{party.movieTitle}</h1>
            <p>{party.host ? "You are the host" : `${party.hostName} is the host`}</p>
          </div>
          {live && !stacked ? (
            <div className={css.here}>
              <Faces seats={people.map((p) => ({ name: p.name, label: p.label, word: wordOf(p).toLowerCase(), here: p.here, talking: p.talking }))} />
              <span>{count}</span>
            </div>
          ) : null}
          {live && !stacked ? <div className={css.voice}><VoiceButtons voice={voice} /></div> : null}
        </header>
        <div className={cx(css.stage, !live && css.stageBlank)}>
          {live ? children : (
            <div className={css.blank}>
              {closed ? <StateMessage kind="empty" text="The party has ended." /> : failed !== null ? <StateMessage kind="error" text={failed || MESSAGES.somethingWrong} /> : <StateMessage kind="loading" text="Joining…" />}
              {closed || failed !== null ? <Button look={closed ? "primary" : "plain"} onClick={onLeave}>Back to Relax Party</Button> : null}
            </div>
          )}
          {live && stacked && !docked ? <div className={cx(css.badges, css.onPic)}>{chips}</div> : null}
          {live && stacked && lock ? <LockButton lock={lock} className={cx(css.corner, css.cornerLeft, css.onPic)} /> : null}
          {live && stacked && !docked && screen.canFull ? (
            <button type="button" className={cx(css.round, css.corner, css.onPic)} aria-label="Full screen" title="Full screen" onClick={screen.toggleFull}><RoomIcon name="full" /></button>
          ) : null}
        </div>
      </div>
      {live && !stacked ? (
        <footer className={css.bot}>
          {chips}
          {note ? <Notice>{note}</Notice> : null}
          {voiceNote ? <p className={css.vnote} role="status">{voiceNote}</p> : null}
          {seek}
          <div className={css.row}>
            {transport}
            <div className={css.tools}>
              {volume}
              {settingsButton}
              {lock ? <LockButton lock={lock} /> : null}
              {fullButton}
            </div>
          </div>
        </footer>
      ) : null}
      {live && stacked ? (
        <div className={css.under}>
          {docked ? chips : null}
          {note ? <Notice>{note}</Notice> : null}
          {seek}
          {transport ? <div className={css.rowMid}>{transport}</div> : null}
          <div className={css.row}>
            {volume}
            {docked ? fullButton : null}
            {settingsButton}
          </div>
          <section className={css.block}>
            <h2 className={css.sub}>In the room <small>{count}</small></h2>
            <Rows people={people} />
            <div className={css.voice}><VoiceButtons voice={voice} /></div>
            {voiceNote ? <p className={css.vnote} role="status">{voiceNote}</p> : null}
            <p className={css.tip}>{tip}</p>
          </section>
        </div>
      ) : null}
      {panel === "settings" ? (
        <Sheet labelledBy={titleId} onClose={() => setPanel("")}>
          <div className={css.set}>
            <div className={css.setHead}>
              <h2 id={titleId}>Settings</h2>
              <Button small onClick={() => setPanel("")}>Close</Button>
            </div>
            {!stacked ? <h3 className={css.sub}>In the room <small>{count}</small></h3> : null}
            {!stacked ? <Rows people={people} /> : null}
            {!stacked ? <p className={css.tip}>{tip}</p> : null}
            {settings}
            {party.host ? <Button look="danger" wide onClick={askEnd}>End party for everyone</Button> : null}
          </div>
        </Sheet>
      ) : null}
      {panel === "end" ? (
        <ConfirmDialog title="End the party for everyone?" confirmLabel="End party" cancelLabel="Keep watching" danger onConfirm={() => { setPanel(""); onEnd(); }} onCancel={() => setPanel("")}>
          <p>{here > 1 ? `The video stops for all ${here} people here and the party closes.` : "The video stops and the party closes."} It cannot be opened again; you would start a new one.</p>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
