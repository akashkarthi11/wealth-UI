"use client";

import { useEffect, useId, useRef, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS, MOVIE_IP_BASE, MOVIE_TUNNEL_BASE, ROUTES } from "@/lib/constants";
import { formatBytes } from "@/lib/format";
import { correction, expectedPosition } from "@/lib/partySync";
import { PartyVoice } from "@/lib/partyVoice";
import { VideoEnhancer } from "@/lib/videoEnhance";
import { movieVolume } from "@/lib/voiceLevel";
import type { Movie, MovieParty, MoviePartyList, MoviePartyMember, MoviePartyState, MovieTicket } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import Button, { LinkButton } from "./Button";
import Chip from "./Chip";
import { lettersOf } from "./Mono";
import PageHead from "./PageHead";
import Panel from "./Panel";
import PartyRoom, { Face, Faces, Notice, peopleOf, Range, RoomIcon, Transport, useRoomScreen } from "./PartyRoom";
import Seg from "./Seg";
import Sheet from "./Sheet";
import Stack from "./Stack";
import YoutubeParty from "./YoutubeParty";
import StateMessage from "./StateMessage";
import css from "./PartyWatch.module.css";
import room from "./PartyRoom.module.css";

const POLL_MS = 800;
const HEARTBEAT_MS = 5000;
const MAX_GUESTS = 3;
const JOINING = "Joining…";

type Route = "auto" | "site" | "direct" | "ip" | "tunnel";
type Fit = "contain" | "cover" | "fill";

// Where one person's copy of the movie comes from, and what the host can set for everyone.
const OWN_ROUTES: Array<{ key: Route; label: string; hint: string }> = [
  { key: "auto", label: "Auto", hint: "The movie server first; this site if that does not answer." },
  { key: "site", label: "Vercel (old)", hint: "Through this site. Slower for a long film." },
  { key: "direct", label: "Direct", hint: "Straight from the movie server." },
  { key: "ip", label: "IP", hint: "The movie server by its number address." },
  { key: "tunnel", label: "SSH tunnel", hint: "Through the tunnel on this computer (port 18081)." },
];
const SHARED_ROUTES: Array<{ key: "direct" | "site" | ""; label: string; hint: string }> = [
  { key: "direct", label: "Movie server (direct)", hint: "Everyone plays straight from the movie server." },
  { key: "site", label: "Vercel (old)", hint: "Everyone plays through this site." },
  { key: "", label: "Each their own", hint: "Each person keeps their own choice." },
];
const FIT_WORD: Record<Fit, string> = { contain: "Fit", cover: "Fill", fill: "Stretch" };
const SHARP_WORD = ["Picture improver off", "Picture improver: sharp", "Picture improver: sharper"] as const;

function Player({ party, onLeave }: { party: MovieParty; onLeave: () => void }) {
  const video = useRef<HTMLVideoElement | null>(null);
  const received = useRef<{ state: MoviePartyState; at: number } | null>(null);
  const ownVersion = useRef(0);
  const lastOwnAt = useRef(0);
  const gap = useRef(0);
  const voice = useRef<PartyVoice | null>(null);
  const baseVolume = useRef(1);
  const ducked = useRef(false);
  const speaking = useRef(false);
  const sendChain = useRef<Promise<unknown>>(Promise.resolve());
  const [state, setState] = useState<MoviePartyState | null>(null);
  const [source, setSource] = useState("");
  const [ready, setReady] = useState(false);
  const [retry, setRetry] = useState(0);
  const [route, setRoute] = useState<Route>("auto");
  const [fellBack, setFellBack] = useState(false);
  const resume = useRef<{ t: number; play: boolean } | null>(null);
  const [note, setNote] = useState(JOINING);
  const [needTap, setNeedTap] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [muted, setMuted] = useState(false);
  const [voiceNote, setVoiceNote] = useState("");
  const [talking, setTalking] = useState<string[]>([]);
  const [vidPlaying, setVidPlaying] = useState(false);
  const [clock, setClock] = useState({ t: 0, d: 0 });
  const [scrub, setScrub] = useState<number | null>(null);
  const [vol, setVol] = useState(1);
  const [bright, setBright] = useState(1);
  const [fit, setFit] = useState<Fit>("contain");
  const [locked, setLocked] = useState(false);
  const [hud, setHud] = useState("");
  const [iconsOff, setIconsOff] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [tiles, setTiles] = useState<Record<string, MediaStream>>({});
  const hudTimer = useRef<number | null>(null);
  const drag = useRef<{ x: number; y: number; sx: number; w: number; h: number; side: "left" | "right"; start: number; moved: boolean; axis: "" | "h" | "v"; t0: number; seekTo: number } | null>(null);
  const fx = useRef<{ ctx: AudioContext; src: MediaElementAudioSourceNode; first: AudioNode } | null>(null);
  const [clear, setClear] = useState(false);
  const [sharp, setSharp] = useState<0 | 1 | 2>(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasKey, setCanvasKey] = useState(0);
  const enhancer = useRef<VideoEnhancer | null>(null);
  const lastTap = useRef<number | null>(null);
  const host = party.host;
  // An iPhone cannot put the whole room in full screen, only the video itself.
  const screen = useRoomScreen(() => (video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null)?.webkitEnterFullscreen?.());
  // The host can pick the source for everyone; otherwise each person uses their own choice.
  const shared = state?.source === "direct" || state?.source === "site" ? state.source : "";
  const active = shared || route;

  const people = peopleOf(party, state, talking);
  const labelOf = (id: string) => people.find((p) => p.id === id)?.label ?? "Someone";

  // The movie is lowered while anyone speaks, so the voice is clear over it, and comes back after.
  function applyVolume() {
    const player = video.current;
    if (!player) return;
    if (speaking.current && !ducked.current) {
      baseVolume.current = player.volume;
      ducked.current = true;
      player.volume = movieVolume(baseVolume.current, true);
    } else if (!speaking.current && ducked.current) {
      ducked.current = false;
      player.volume = baseVolume.current;
    }
  }

  // Join; the movie plays through this site.
  useEffect(() => {
    let alive = true;
    (async () => {
      const joined = await apiPost<MoviePartyState>(ENDPOINTS.movies.partyJoin, { partyId: party.id });
      if (!alive) return;
      if (!joined.ok || !joined.data) return setNote(joined.error);
      setState(joined.data);
      received.current = { state: joined.data, at: Date.now() };
      setReady(true);
      setNote("");
    })();
    return () => {
      alive = false;
    };
  }, [party.id, party.movieId]);

  // Where this person's copy of the movie comes from: through this site (Vercel), or straight from the movie server with a signed ticket.
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    const player = video.current;
    if (player && player.currentSrc) resume.current = { t: player.currentTime, play: !player.paused };
    const viaSite = `${ENDPOINTS.movies.stream}/${party.movieId}?via=proxy`;
    if (active === "site" || (active === "auto" && fellBack)) {
      // Vercel was chosen on purpose: a note about the direct address no longer applies.
      if (active === "site") setNote("");
      setSource(viaSite);
      return;
    }
    (async () => {
      const ticket = await apiPost<MovieTicket>(ENDPOINTS.movies.ticket, { id: party.movieId, scope: "watch" });
      if (!alive) return;
      if (!ticket.ok || !ticket.data || !ticket.data.baseUrl) {
        if (active === "auto") {
          setNote("Direct is not available here, playing through Vercel instead.");
          setFellBack(true);
          return;
        }
        setNote("The direct movie address is not available right now. Try again in a minute, or choose Vercel.");
        return;
      }
      setNote("");
      const base = active === "ip" ? MOVIE_IP_BASE : active === "tunnel" ? MOVIE_TUNNEL_BASE : ticket.data.baseUrl;
      setSource(`${base}/wealth-service/api/v1/movie-files/${party.movieId}/stream?t=${encodeURIComponent(ticket.data.ticket)}`);
    })();
    return () => {
      alive = false;
    };
  }, [ready, active, party.movieId, retry, fellBack]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("relaxRoute");
      if (saved === "auto" || saved === "site" || saved === "direct" || saved === "ip" || saved === "tunnel") setRoute(saved);
    } catch {
      // not remembered
    }
  }, []);

  function chooseRoute(next: Route) {
    setFellBack(false);
    setRetry(0);
    setRoute(next);
    try {
      window.localStorage.setItem("relaxRoute", next);
    } catch {
      // private mode: the choice just is not remembered
    }
  }

  // A new choice from the host starts the video again from the new address.
  useEffect(() => {
    setFellBack(false);
    setRetry(0);
  }, [shared]);

  // Host only: pick the source for everyone ("" lets each person choose).
  async function chooseShared(next: "direct" | "site" | "") {
    const result = await apiPost<MoviePartyState>(ENDPOINTS.movies.partyControl, { partyId: party.id, action: "source", positionSec: 0, source: next });
    if (result.ok && result.data) {
      received.current = { state: result.data, at: Date.now() };
      setState(result.data);
    } else {
      showHud("Could not change the source");
    }
  }

  // Ask for the live state about once a second; it also carries the voice set-up messages.
  useEffect(() => {
    let inFlight = false;
    let lastSentAt = 0;
    const timer = window.setInterval(async () => {
      if (received.current?.state.status === "closed" || inFlight) return;
      inFlight = true;
      const sentAt = Date.now();
      const result = await apiPost<MoviePartyState>(ENDPOINTS.movies.partyState, { partyId: party.id }).finally(() => {
        inFlight = false;
      });
      if (!result.ok || !result.data) return;
      if (received.current && result.data.version < received.current.state.version) return;
      if (sentAt < lastSentAt) return;
      lastSentAt = sentAt;
      // The state was made about halfway through the round trip, so time it from there, not from when it arrived.
      const now = Date.now();
      received.current = { state: result.data, at: now - Math.min((now - sentAt) / 2, 1500) };
      setState(result.data);
      voice.current?.setPeers(result.data.peers ?? []);
      void voice.current?.handle(result.data.signals ?? []);
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [party.id]);

  useEffect(
    () => () => {
      voice.current?.stop();
      voice.current = null;
      void fx.current?.ctx.close();
      fx.current = null;
    },
    [],
  );

  // A guest follows the party: same play or pause, same position (the host's time), small speed nudges for small drift.
  useEffect(() => {
    const player = video.current;
    const last = received.current;
    if (host || !player || !last || !source) return;
    const expected = expectedPosition(last.state, last.at, Date.now());
    if (last.state.status !== "open") {
      player.pause();
      return;
    }
    const fix = correction(last.state.playing, player.currentTime, expected);
    // A big gap must show up in two states in a row before the guest jumps, so one slow reply cannot throw the movie back.
    gap.current = fix.seekTo != null && last.state.playing ? gap.current + 1 : 0;
    if (fix.seekTo != null && (!last.state.playing || gap.current >= 2)) {
      player.currentTime = fix.seekTo;
      gap.current = 0;
    }
    player.playbackRate = fix.rate;
    if (last.state.playing && player.paused) {
      player.play().then(() => setNeedTap(false)).catch(() => setNeedTap(true));
    } else if (!last.state.playing && !player.paused) {
      player.pause();
    }
  }, [state, host, source]);

  // The host also follows a play or pause that a guest made, then reports its own time, so the host's time is the one everyone keeps.
  useEffect(() => {
    const player = video.current;
    const last = received.current;
    if (!host || !player || !last || !source || last.state.status !== "open") return;
    if (last.state.version <= ownVersion.current || Date.now() - lastOwnAt.current < 1500) return;
    if (last.state.playing && player.paused) void player.play().catch(() => undefined);
    else if (!last.state.playing && !player.paused) player.pause();
  }, [state, host, source]);

  async function send(action: "play" | "pause" | "seek", own = true) {
    const player = video.current;
    if (!player) return;
    if (own) lastOwnAt.current = Date.now();
    const result = await apiPost<MoviePartyState>(ENDPOINTS.movies.partyControl, { partyId: party.id, action, positionSec: player.currentTime });
    if (result.ok && result.data) ownVersion.current = Math.max(ownVersion.current, result.data.version);
  }

  // Host only: jump forward or back; the seek event reports the new time and guests follow it.
  function skip(seconds: number) {
    const player = video.current;
    if (!player) return;
    const end = Number.isFinite(player.duration) ? player.duration : Number.MAX_SAFE_INTEGER;
    lastOwnAt.current = Date.now();
    player.currentTime = Math.min(Math.max(0, player.currentTime + seconds), end);
  }

  // Picture improver (GPU): runs while it is on and the video is there; fit and strength follow the buttons.
  const sharpOn = sharp > 0;
  useEffect(() => {
    const player = video.current;
    const canvas = canvasRef.current;
    if (!sharpOn || !player || !canvas) return;
    const made = new VideoEnhancer(player, canvas, () => {
      setSharp(0);
      setCanvasKey((k) => k + 1);
      showHud("The picture improver stopped on this device");
    });
    if (!made.start()) {
      setSharp(0);
      showHud("The picture improver is not supported on this device");
      return;
    }
    made.setMode(fit);
    if (sharp) made.setLevel(sharp);
    enhancer.current = made;
    return () => {
      made.stop();
      enhancer.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharpOn, source]);

  useEffect(() => {
    enhancer.current?.setMode(fit);
    if (sharp) enhancer.current?.setLevel(sharp);
  }, [fit, sharp]);

  // Keyboard: space pauses or plays for everyone, left and right arrows go 10 seconds back or forward (host), F is full screen.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null;
      const typing = el && (el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable || (el.tagName === "INPUT" && (el as HTMLInputElement).type !== "range"));
      if (typing || locked || screen.panel || e.ctrlKey || e.metaKey || e.altKey || !source || state?.status === "closed") return;
      if (e.code === "Space") {
        if (el?.tagName === "BUTTON") el.blur();
        e.preventDefault();
        togglePlay();
      } else if (e.code === "ArrowLeft" || e.code === "ArrowRight") {
        e.preventDefault();
        jump(e.code === "ArrowLeft" ? -10 : 10);
      } else if (e.code === "KeyF") {
        screen.toggleFull();
      } else {
        return;
      }
      screen.wake();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // A guest pulls the video back to the host's time at once.
  function resync() {
    const player = video.current;
    const last = received.current;
    if (!player || !last) return;
    player.currentTime = expectedPosition(last.state, last.at, Date.now());
  }

  // A guest starts or stops the party for everyone; the position stays where the host has it.
  function toggle() {
    const playing = received.current?.state.playing ?? false;
    void send(playing ? "pause" : "play");
  }

  // The host repeats where the movie is every few seconds, so a stall on the host's side never leaves guests running ahead.
  // It waits when someone else's change has not been applied here yet.
  useEffect(() => {
    if (!host) return;
    const timer = window.setInterval(() => {
      const player = video.current;
      const last = received.current;
      if (!player || player.paused) return;
      if (last && last.state.version > ownVersion.current) return;
      void send("play", false);
    }, HEARTBEAT_MS);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [host, party.id]);

  async function joinVoice() {
    const last = received.current?.state;
    if (!last || voice.current) return;
    setVoiceNote("Starting the microphone…");
    const next = new PartyVoice({
      send: (to, kind, data) => {
        sendChain.current = sendChain.current.then(() => apiPost(ENDPOINTS.movies.partySignal, { partyId: party.id, to, kind, data }));
      },
      onSpeaking: (isSpeaking, who) => {
        speaking.current = isSpeaking && who.some((id) => id !== received.current?.state.me);
        setTalking(who);
        applyVolume();
      },
      onStatus: setVoiceNote,
      onVideo: (who, stream) =>
        setTiles((now) => {
          const rest = { ...now };
          if (stream) rest[who] = stream;
          else delete rest[who];
          return rest;
        }),
    });
    try {
      await next.start(last.me);
    } catch {
      setVoiceNote("The microphone could not be used. Allow the microphone for this site in the browser and try again.");
      return;
    }
    voice.current = next;
    setVoiceOn(true);
    next.setPeers(last.peers ?? []);
  }

  function leaveVoice() {
    voice.current?.stop();
    voice.current = null;
    setVoiceOn(false);
    setCamOn(false);
    setTiles({});
    setMuted(false);
    speaking.current = false;
    applyVolume();
  }

  async function toggleCamera() {
    const v = voice.current;
    if (!v) return;
    if (v.cameraOn) {
      v.stopCamera();
      setCamOn(false);
      return;
    }
    try {
      await v.startCamera();
      setCamOn(true);
    } catch (error) {
      const name = error instanceof DOMException ? error.name : "";
      setVoiceNote(
        name === "NotAllowedError" ? "The camera is blocked for this site. Click the lock icon in the address bar, allow Camera, then try again."
        : name === "NotFoundError" ? "No camera was found on this device."
        : name === "NotReadableError" ? "The camera is in use by another app or tab. Close it and try again."
        : `The camera could not be started${name ? ` (${name})` : ""}.`,
      );
    }
  }

  function toggleMute() {
    const next = !muted;
    voice.current?.setMuted(next);
    setMuted(next);
  }

  async function closeParty() {
    await apiPost(ENDPOINTS.movies.partyClose, { partyId: party.id });
    onLeave();
  }

  const closed = state?.status === "closed";
  const playing = host ? vidPlaying : (state?.playing ?? false);
  const shown = scrub ?? clock.t;

  function togglePlay() {
    const player = video.current;
    if (!player) return;
    if (host) {
      if (player.paused) void player.play().catch(() => undefined);
      else player.pause();
    } else {
      toggle();
    }
  }

  function showHud(text: string) {
    setHud(text);
    if (hudTimer.current) window.clearTimeout(hudTimer.current);
    hudTimer.current = window.setTimeout(() => setHud(""), 900);
  }

  function setVolume(next: number) {
    const value = Math.min(1, Math.max(0, next));
    baseVolume.current = value;
    setVol(value);
    if (video.current) video.current.volume = movieVolume(value, ducked.current);
    return value;
  }

  function jump(seconds: number) {
    if (host) {
      skip(seconds);
      showHud(seconds > 0 ? `+${seconds}s` : `${seconds}s`);
    } else {
      showHud("Only the host can skip");
    }
  }

  // Touch on the picture: swipe up or down on the right for volume, on the left for brightness; double-tap the sides to skip, the middle to pause or play.
  function onDown(e: React.PointerEvent<HTMLDivElement>) {
    if (locked) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - box.left;
    const side = x < box.width / 2 ? "left" : "right";
    drag.current = { x, y: e.clientY, sx: e.clientX, w: box.width, h: box.height, side, start: side === "left" ? bright : vol, moved: false, axis: "", t0: video.current?.currentTime ?? 0, seekTo: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.sx;
    const dy = d.y - e.clientY;
    if (!d.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 12) return;
      d.axis = Math.abs(dx) > Math.abs(dy) ? "h" : "v";
      d.moved = true;
    }
    if (d.axis === "h") {
      // Drag sideways to change the time: the full width is up to ten minutes. Only the host changes the time.
      if (!host) return showHud("Only the host can change the time");
      const length = video.current && Number.isFinite(video.current.duration) ? video.current.duration : 0;
      const seconds = (dx / d.w) * Math.min(length || 600, 600);
      d.seekTo = Math.min(Math.max(0, d.t0 + seconds), length || d.t0 + seconds);
      return showHud(`${fmt(d.seekTo)}  (${seconds >= 0 ? "+" : ""}${Math.round(d.seekTo - d.t0)}s)`);
    }
    const delta = dy / (d.h * 0.8);
    if (d.side === "right") {
      showHud(`Volume ${Math.round(setVolume(d.start + delta) * 100)}%`);
    } else {
      const next = Math.min(1.5, Math.max(0.3, d.start + delta));
      setBright(next);
      showHud(`Brightness ${Math.round(next * 100)}%`);
    }
  }

  function onUp() {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.moved) {
      if (d.axis === "h" && host && video.current) {
        lastOwnAt.current = Date.now();
        video.current.currentTime = d.seekTo;
      }
      return;
    }
    const now = Date.now();
    if (lastTap.current && now - lastTap.current < 320) {
      lastTap.current = null;
      if (d.x < d.w / 3) jump(-10);
      else if (d.x > (2 * d.w) / 3) jump(10);
      else {
        setIconsOff((off) => !off);
        showHud(iconsOff ? "Buttons shown" : "Buttons hidden. Double-tap the middle to show");
      }
    } else {
      lastTap.current = now;
    }
  }

  // Clearer sound: a small filter chain on the movie sound (cuts rumble, lifts the voice range, evens out loud and quiet parts). It is a sound filter, not a trained AI model.
  function setClearSound(on: boolean) {
    const player = video.current;
    if (!player) return;
    try {
      if (!fx.current) {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return showHud("Clear sound is not supported here");
        if (active === "tunnel") return showHud("Clear sound is not available on the SSH tunnel");
        const ctx = new Ctx();
        const src = ctx.createMediaElementSource(player);
        const low = ctx.createBiquadFilter();
        low.type = "highpass";
        low.frequency.value = 70;
        const voiceBand = ctx.createBiquadFilter();
        voiceBand.type = "peaking";
        voiceBand.frequency.value = 2800;
        voiceBand.Q.value = 0.9;
        voiceBand.gain.value = 5;
        const level = ctx.createDynamicsCompressor();
        level.threshold.value = -30;
        level.knee.value = 24;
        level.ratio.value = 4;
        level.attack.value = 0.005;
        level.release.value = 0.25;
        const lift = ctx.createGain();
        lift.gain.value = 1.4;
        low.connect(voiceBand);
        voiceBand.connect(level);
        level.connect(lift);
        lift.connect(ctx.destination);
        fx.current = { ctx, src, first: low };
      }
      const chain = fx.current;
      void chain.ctx.resume();
      chain.src.disconnect();
      chain.src.connect(on ? chain.first : chain.ctx.destination);
      setClear(on);
      showHud(on ? "Clear sound on" : "Clear sound off");
    } catch {
      showHud("Clear sound is not supported here");
    }
  }

  function pickFit(next: Fit) {
    setFit(next);
    showHud(FIT_WORD[next]);
  }

  function pickSharp(next: 0 | 1 | 2) {
    setSharp(next);
    showHud(SHARP_WORD[next]);
  }

  function commitScrub() {
    const player = video.current;
    if (player && scrub != null) {
      lastOwnAt.current = Date.now();
      player.currentTime = scrub;
    }
    setScrub(null);
  }

  const joining = !ready && note === JOINING;
  const origin = source ? new URL(source, window.location.origin).origin : "";
  const skipButton = (seconds: number) => (
    <Button small className={`${room.glass} ${room.skip}`} aria-label={`${seconds < 0 ? "Back" : "Forward"} ${Math.abs(seconds)} seconds`} onClick={() => skip(seconds)}>{seconds < 0 ? "−" : "+"}{Math.abs(seconds)}</Button>
  );

  const settings = (
    <>
      {source ? (
        <>
          <h3 className={room.sub}>Picture and sound</h3>
          <div className={room.line}>
            <span className={room.lineText}><b>Sharper picture</b></span>
            <Seg label="Sharper picture" value={String(sharp) as "0" | "1" | "2"} onChange={(key) => pickSharp(Number(key) as 0 | 1 | 2)} options={[{ key: "0", label: "Off" }, { key: "1", label: "Sharp" }, { key: "2", label: "Sharper" }]} />
          </div>
          <div className={room.line}>
            <span className={room.lineText}><b>Clear sound</b><small>Cuts rumble and lifts voices.</small></span>
            <Seg label="Clear sound" value={clear ? "on" : "off"} onChange={(key) => setClearSound(key === "on")} options={[{ key: "off", label: "Off" }, { key: "on", label: "On" }]} />
          </div>
          <div className={room.line}>
            <span className={room.lineText}><b>Picture size</b></span>
            <Seg label="Picture size" value={fit} onChange={pickFit} options={[{ key: "contain", label: "Fit" }, { key: "cover", label: "Fill" }, { key: "fill", label: "Stretch" }]} />
          </div>
          <label className={room.slide}>
            <span><b>Brightness</b><small>{Math.round(bright * 100)}%</small></span>
            <Range label="Brightness" min={30} max={150} step={5} value={Math.round(bright * 100)} onChange={(value) => setBright(value / 100)} />
          </label>
        </>
      ) : null}
      <h3 className={room.sub}>Connection</h3>
      {host ? <Choices name="For everyone" options={SHARED_ROUTES} value={shared} onPick={(key) => void chooseShared(key)} /> : null}
      {shared ? (
        host ? null : <p className={room.tip}>{party.hostName} chose {shared === "direct" ? "the movie server (direct)" : "Vercel"} for everyone.</p>
      ) : (
        <Choices name={host ? "Your own" : "Watch from"} options={OWN_ROUTES} value={route} onPick={chooseRoute} />
      )}
      {origin ? <p className={room.from}>Playing from: {origin}</p> : null}
      <details className={css.how}>
        <summary>Touch and keyboard shortcuts</summary>
        <p>On the picture: double-tap the left or right side to go back or forward 10 seconds, and the middle to hide or show the buttons. Swipe up or down on the right side for volume, on the left for brightness, and drag sideways to change the time. On a keyboard: Space pauses or plays, the arrow keys go 10 seconds, F is full screen. Only the host can change the time.</p>
      </details>
    </>
  );

  return (
    <PartyRoom
      screen={screen}
      party={party}
      people={people}
      joining={joining}
      failed={ready || joining ? null : note}
      closed={closed}
      playing={playing}
      fade={vidPlaying && !(needTap && !host)}
      hidden={iconsOff}
      lock={source ? { on: locked, toggle: () => { setLocked(!locked); showHud(locked ? "Unlocked" : "Locked"); } } : undefined}
      note={source ? note : ""}
      voice={{ on: voiceOn, muted, join: joinVoice, mute: toggleMute, leave: leaveVoice, camera: { on: camOn, toggle: toggleCamera } }}
      voiceNote={voiceNote}
      tip="Wear headphones when you talk. The movie gets quieter while anyone else speaks."
      seek={source ? (
        <div className={room.seek}>
          <span>{fmt(shown)}</span>
          <Range label="Position" min={0} max={Math.max(clock.d, 1)} step={1} value={Math.min(shown, Math.max(clock.d, 1))} disabled={!host} title={host ? undefined : "Only the host can change the time"} onChange={setScrub} onCommit={commitScrub} />
          <span>{fmt(clock.d)}</span>
        </div>
      ) : undefined}
      transport={source ? (
        <Transport
          playing={playing}
          onToggle={togglePlay}
          before={host ? <>{skipButton(-30)}{skipButton(-10)}</> : undefined}
          after={host ? <>{skipButton(10)}{skipButton(30)}</> : <Button small className={room.glass} title="Go to the host’s moment" onClick={resync}><RoomIcon name="sync" />Sync</Button>}
        />
      ) : undefined}
      volume={source ? (
        <label className={room.volume} title="Movie volume">
          <RoomIcon name="vol" />
          <Range label="Movie volume" min={0} max={1} step={0.05} value={vol} onChange={setVolume} />
        </label>
      ) : undefined}
      settings={settings}
      onLeave={onLeave}
      onEnd={() => void closeParty()}
    >
      {source ? (
        <video
          ref={video}
          src={source}
          crossOrigin={active === "tunnel" ? undefined : "anonymous"}
          playsInline
          preload="auto"
          style={{ objectFit: fit, filter: bright === 1 ? undefined : `brightness(${bright})` }}
          onPlay={() => { setVidPlaying(true); if (host) void send("play"); }}
          onPause={() => { setVidPlaying(false); if (host) void send("pause"); }}
          onSeeked={host ? () => void send("seek") : undefined}
          onTimeUpdate={(e) => setClock({ t: e.currentTarget.currentTime, d: Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0 })}
          onError={() => {
            // The direct address may have changed (the tunnel restarted) or the ticket ran out: ask for a new one a few times.
            if (active === "site" || fellBack || !source) return;
            if (active === "auto") {
              setNote("Direct is blocked or down here, playing through Vercel instead.");
              setFellBack(true);
              return;
            }
            if (retry >= 4) return;
            setNote("Reconnecting to the movie server…");
            window.setTimeout(() => setRetry((count) => count + 1), 3000);
          }}
          onLoadedMetadata={(e) => {
            const back = resume.current;
            resume.current = null;
            if (back) {
              e.currentTarget.currentTime = back.t;
              if (back.play) void e.currentTarget.play().catch(() => setNeedTap(true));
            }
            setClock({ t: e.currentTarget.currentTime, d: e.currentTarget.duration });
          }}
        />
      ) : null}
      <canvas key={canvasKey} ref={canvasRef} className={room.enh} style={{ display: sharp ? "block" : "none", filter: bright === 1 ? undefined : `brightness(${bright})` }} />
      {source ? <div className={room.gesture} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { drag.current = null; }} /> : null}
      {source ? null : <div className={room.center}><StateMessage kind={note && active !== "auto" ? "error" : "loading"} text={note || "Loading the movie"} /></div>}
      {hud ? <div className={room.hud}>{hud}</div> : null}
      {Object.keys(tiles).length ? (
        <div className={room.tiles}>
          {Object.entries(tiles).map(([id, stream]) => <Tile key={id} stream={stream} mine={id === state?.me} label={labelOf(id)} />)}
        </div>
      ) : null}
      {needTap && !host ? (
        <div className={room.veil}>
          <Button look="primary" onClick={() => video.current?.play().then(() => setNeedTap(false)).catch(() => setNeedTap(true))}>Tap to join with sound</Button>
        </div>
      ) : null}
    </PartyRoom>
  );
}

function Tile({ stream, mine, label }: { stream: MediaStream; mine: boolean; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return (
    <div className={room.tile}>
      <video ref={ref} autoPlay playsInline muted style={mine ? { transform: "scaleX(-1)" } : undefined} />
      <span>{label}</span>
    </div>
  );
}

interface Choice<T extends string> {
  key: T;
  label: string;
  hint: string;
}

// One choice out of a few, each with a line that says what it does.
function Choices<T extends string>({ name, options, value, onPick }: { name: string; options: Array<Choice<T>>; value: T; onPick: (key: T) => void }) {
  return (
    <div className={css.choice} role="group" aria-label={name}>
      <b>{name}</b>
      <ul className={css.opts}>
        {options.map((option) => (
          <li key={option.key}>
            <button type="button" className={css.opt} aria-pressed={option.key === value} onClick={() => onPick(option.key)}>
              <span className={`${css.tick} ${css.pick}`} aria-hidden="true" />
              <span className={css.optText}><b>{option.label}</b><small>{option.hint}</small></span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function fmt(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${rest}` : `${m}:${rest}`;
}

type Kind = "all" | "file" | "youtube";

const qualityOf = (movie: Movie) => (movie.youtubeId ? "YouTube" : movie.height ? `${movie.height}p` : "Video");
const sizeOf = (movie: Movie) => (movie.youtubeId ? "Plays from YouTube" : formatBytes(movie.sizeBytes));

function joinedWords(party: MovieParty): string {
  const joined = party.members.filter((m) => m.joined).length;
  if (party.members.length === 1) return joined ? "The guest has joined" : "The guest has not joined yet";
  return `${joined} of ${party.members.length} guests joined`;
}

interface StartSheetProps {
  movie: Movie;
  people: MoviePartyMember[];
  picked: string[];
  // The party this person hosts now: starting another one ends it.
  ending: MovieParty | undefined;
  busy: boolean;
  error: string;
  onToggle: (userId: string) => void;
  onStart: () => void;
  onClose: () => void;
}

// The sheet that asks who watches the chosen video.
function StartSheet({ movie, people, picked, ending, busy, error, onToggle, onStart, onClose }: StartSheetProps) {
  const titleId = useId();

  return (
    <Sheet labelledBy={titleId} onClose={onClose}>
      <p className={css.lead}>Start a party</p>
      <h2 id={titleId} className={css.big}>{movie.title}</h2>
      <p className={css.quiet}>{movie.youtubeId ? sizeOf(movie) : `${qualityOf(movie)} · ${sizeOf(movie)}`}</p>
      <h3 className={css.ask}>Who watches with you?<small>{picked.length} of {MAX_GUESTS} picked</small></h3>
      <ul className={css.opts}>
        {people.map((u) => {
          const on = picked.includes(u.userId);
          return (
            <li key={u.userId}>
              <button type="button" className={css.opt} aria-pressed={on} disabled={!on && picked.length >= MAX_GUESTS} title={u.name} onClick={() => onToggle(u.userId)}>
                <Face name={u.name} here={on} />
                <span className={css.optName}>{u.name}</span>
                <span className={css.tick} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      {ending ? <Notice>Starting ends your open party “{ending.movieTitle}”.</Notice> : null}
      <div className={css.sheetFoot}>
        {error ? <p className={css.error} role="alert">{error}</p> : picked.length === 0 ? <p className={css.quiet}>Pick at least one person.</p> : null}
        <div className={css.acts}>
          <Button look="primary" className={css.grow} disabled={picked.length === 0 || busy} onClick={onStart}>{busy ? "Starting…" : "Start party"}</Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </Sheet>
  );
}

// Relax Party: the open parties first, then (admin) a shelf of ready videos; tapping one asks who watches, up to 3 people, and starts the party.
export default function PartyWatch() {
  const parties = useApi<MoviePartyList>(ENDPOINTS.movies.partyList);
  const [open, setOpen] = useState<MovieParty | null>(null);
  const [kind, setKind] = useState<Kind>("all");
  const [movieId, setMovieId] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const reload = parties.reload;

  useEffect(() => {
    if (open) return;
    const timer = window.setInterval(reload, 5000);
    return () => window.clearInterval(timer);
  }, [open, reload]);

  const data = parties.data;
  const movies = data?.movies ?? [];
  const admin = movies.length > 0 || (data?.invitable.length ?? 0) > 0;
  const uploaded = movies.filter((m) => !m.youtubeId);
  const youtube = movies.filter((m) => m.youtubeId);
  const bothKinds = uploaded.length > 0 && youtube.length > 0;
  const shown = !bothKinds || kind === "all" ? movies : kind === "file" ? uploaded : youtube;
  const chosen = movies.find((m) => m.id === movieId);

  function toggle(userId: string) {
    setMessage("");
    setPicked((now) => (now.includes(userId) ? now.filter((id) => id !== userId) : now.length < MAX_GUESTS ? [...now, userId] : now));
  }

  function closeSheet() {
    setMovieId("");
    setMessage("");
  }

  async function start() {
    setBusy(true);
    setMessage("");
    const result = await apiPost<MoviePartyList>(ENDPOINTS.movies.partyCreate, { movieId, userIds: picked });
    setBusy(false);
    if (!result.ok || !result.data) return setMessage(result.error);
    setPicked([]);
    setMovieId("");
    reload();
    const mine = result.data.parties.find((p) => p.host);
    if (mine) setOpen(mine);
  }

  if (open) {
    const leave = () => { setOpen(null); reload(); };
    return open.youtubeId ? <YoutubeParty party={open} onLeave={leave} /> : <Player party={open} onLeave={leave} />;
  }

  return (
    <Stack>
      <PageHead title="Relax Party" sub="Watch one video together. Everyone sees the same moment, and play and pause work for everyone." />
      {parties.loading && !data ? <StateMessage kind="loading" text="Loading the parties" /> : null}
      {parties.error && !data ? <StateMessage kind="error" text={parties.error} onRetry={parties.reload} /> : null}
      {data && data.parties.length === 0 ? <StateMessage kind="empty" text={admin ? "No party is open. Start one, or wait for an invitation: it shows here by itself." : "No party is open. When someone starts one for you, it shows here by itself."} /> : null}
      {(data?.parties ?? []).map((p) => {
        const seats = [{ name: p.hostName, label: p.host ? "You" : p.hostName, word: "host", here: true }, ...p.members.map((m) => ({ name: m.name, label: m.name, word: m.joined ? "joined" : "not joined yet", here: m.joined }))];
        return (
          <section key={p.id} className={css.now} aria-label={p.movieTitle}>
            <div className={css.nowText}>
              <p className={css.lead}>Open now · {p.host ? "your party" : `${p.hostName} invited you`}</p>
              <h2 className={css.big}>{p.movieTitle}</h2>
              <div className={css.nowRow}>
                <Faces seats={seats} />
                <span>{joinedWords(p)}</span>
                {p.youtubeId ? <Chip tone="line">YouTube</Chip> : null}
              </div>
            </div>
            <Button look="primary" className={css.tall} onClick={() => setOpen(p)}>{p.host ? "Open" : "Join"}</Button>
          </section>
        );
      })}
      {admin ? (
        <Panel
          title="Pick a video"
          hint="Tap one, then choose who watches with you."
          aside={
            movies.length === 0 ? <LinkButton href={ROUTES.movies} small>Add a video</LinkButton>
            : bothKinds ? <Seg label="Show" look="pills" value={kind} onChange={setKind} options={[{ key: "all", label: "All", count: movies.length }, { key: "file", label: "Uploaded", count: uploaded.length }, { key: "youtube", label: "YouTube", count: youtube.length }]} />
            : null
          }
        >
          {movies.length === 0 ? <StateMessage kind="empty" text="No video is ready yet. Add one in Relax." /> : (
            <ul className={css.shelf}>
              {shown.map((m) => (
                <li key={m.id}>
                  <button type="button" className={css.film} aria-haspopup="dialog" data-on={m.id === movieId ? "true" : undefined} onClick={() => { setMessage(""); setMovieId(m.id); }}>
                    <span className={css.poster}>
                      <span aria-hidden="true">{lettersOf(m.title, true)}</span>
                      <Chip>{qualityOf(m)}</Chip>
                    </span>
                    <b>{m.title}</b>
                    <small>{sizeOf(m)}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      ) : null}
      {data ? (
        <details className={css.how}>
          <summary>How a party works</summary>
          <p>The host’s time is the party’s time. Anyone in the party can pause or play, and everyone stops and starts together. Only the host can skip. A party has one host and up to {MAX_GUESTS} guests, and starting a new one ends your earlier party.</p>
        </details>
      ) : null}
      {chosen ? (
        <StartSheet movie={chosen} people={data?.invitable ?? []} picked={picked} ending={data?.parties.find((p) => p.host)} busy={busy} error={message} onToggle={toggle} onStart={start} onClose={closeSheet} />
      ) : null}
    </Stack>
  );
}
