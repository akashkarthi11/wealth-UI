"use client";

import { useEffect, useRef, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { expectedPosition } from "@/lib/partySync";
import { PartyVoice } from "@/lib/partyVoice";
import type { MovieParty, MoviePartyState } from "@/lib/types";

import Button from "./Button";
import PartyRoom, { peopleOf, Transport, useRoomScreen } from "./PartyRoom";
import StateMessage from "./StateMessage";
import room from "./PartyRoom.module.css";

const POLL_MS = 800;
const HEARTBEAT_MS = 5000;
const SEEK_GAP_SEC = 1.5;
const JOINING = "Joining…";

// The parts of the YouTube iframe player used here.
interface YtPlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getPlayerState(): number;
  mute(): void;
  unMute(): void;
  destroy(): void;
}

interface YtApi {
  Player: new (element: HTMLElement, options: unknown) => YtPlayer;
}

declare global {
  interface Window {
    YT?: YtApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiLoading: Promise<YtApi> | null = null;

function loadApi(): Promise<YtApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiLoading) {
    apiLoading = new Promise<YtApi>((resolve, reject) => {
      const before = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        before?.();
        if (window.YT) resolve(window.YT);
      };
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      tag.onerror = () => {
        apiLoading = null;
        reject(new Error("blocked"));
      };
      document.head.appendChild(tag);
    });
  }
  return apiLoading;
}

const PLAYING = 1;
const PAUSED = 2;

// A Relax Party for a YouTube video: YouTube plays it on every screen, the host's play, pause and time are followed by everyone.
export default function YoutubeParty({ party, onLeave }: { party: MovieParty; onLeave: () => void }) {
  const holder = useRef<HTMLDivElement | null>(null);
  const yt = useRef<YtPlayer | null>(null);
  const received = useRef<{ state: MoviePartyState; at: number } | null>(null);
  const ownVersion = useRef(0);
  const lastOwnAt = useRef(0);
  const gap = useRef(0);
  const unlocked = useRef(false);
  const lastTime = useRef({ t: 0, at: 0 });
  const voice = useRef<PartyVoice | null>(null);
  const sendChain = useRef<Promise<unknown>>(Promise.resolve());
  const [state, setState] = useState<MoviePartyState | null>(null);
  const [ready, setReady] = useState(false);
  const [playerUp, setPlayerUp] = useState(false);
  const [note, setNote] = useState(JOINING);
  const [needTap, setNeedTap] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [muted, setMuted] = useState(false);
  const [voiceNote, setVoiceNote] = useState("");
  const [talking, setTalking] = useState<string[]>([]);
  const screen = useRoomScreen();
  const host = party.host;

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
  }, [party.id]);

  async function send(action: "play" | "pause" | "seek", own = true) {
    const player = yt.current;
    if (!player) return;
    if (own) lastOwnAt.current = Date.now();
    const result = await apiPost<MoviePartyState>(ENDPOINTS.movies.partyControl, { partyId: party.id, action, positionSec: player.getCurrentTime() });
    if (result.ok && result.data) ownVersion.current = Math.max(ownVersion.current, result.data.version);
  }

  // The YouTube player, made once the party is joined.
  useEffect(() => {
    if (!ready || !holder.current || !party.youtubeId) return;
    let alive = true;
    const mount = document.createElement("div");
    holder.current.appendChild(mount);
    loadApi()
      .then((api) => {
        if (!alive) return;
        yt.current = new api.Player(mount, {
          videoId: party.youtubeId,
          width: "100%",
          height: "100%",
          playerVars: { playsinline: 1, rel: 0, controls: host ? 1 : 0, disablekb: host ? 0 : 1, origin: window.location.origin },
          events: {
            onReady: () => setPlayerUp(true),
            onStateChange: (event: { data: number }) => {
              if (!host) return;
              if (event.data === PLAYING) void send("play");
              else if (event.data === PAUSED) void send("pause");
            },
          },
        });
      })
      .catch(() => setNote("YouTube could not be loaded here. Check that youtube.com is not blocked, then reopen the party."));
    return () => {
      alive = false;
      try {
        yt.current?.destroy();
      } catch {
        // already gone
      }
      yt.current = null;
      setPlayerUp(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, party.youtubeId, host]);

  // Ask for the live state; it also carries the voice set-up messages.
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
      const now = Date.now();
      received.current = { state: result.data, at: now - Math.min((now - sentAt) / 2, 1500) };
      setState(result.data);
      voice.current?.setPeers(result.data.peers ?? []);
      void voice.current?.handle(result.data.signals ?? []);
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [party.id]);

  // A guest follows the host: same play or pause, same time (a jump only after the gap shows twice in a row).
  useEffect(() => {
    const player = yt.current;
    const last = received.current;
    if (host || !playerUp || !player || !last || !unlocked.current) return;
    if (last.state.status !== "open") {
      player.pauseVideo();
      return;
    }
    const expected = expectedPosition(last.state, last.at, Date.now());
    const diff = Math.abs(player.getCurrentTime() - expected);
    gap.current = diff > SEEK_GAP_SEC ? gap.current + 1 : 0;
    if (diff > SEEK_GAP_SEC && (!last.state.playing || gap.current >= 2)) {
      player.seekTo(expected, true);
      gap.current = 0;
    }
    const now = player.getPlayerState();
    if (last.state.playing && now !== PLAYING) player.playVideo();
    else if (!last.state.playing && now === PLAYING) player.pauseVideo();
  }, [state, host, playerUp]);

  // The host follows a play or pause that a guest made.
  useEffect(() => {
    const player = yt.current;
    const last = received.current;
    if (!host || !playerUp || !player || !last || last.state.status !== "open") return;
    if (last.state.version <= ownVersion.current || Date.now() - lastOwnAt.current < 1500) return;
    const now = player.getPlayerState();
    if (last.state.playing && now !== PLAYING) player.playVideo();
    else if (!last.state.playing && now === PLAYING) player.pauseVideo();
  }, [state, host, playerUp]);

  // The host repeats the time every few seconds and reports a jump when the time leaps.
  useEffect(() => {
    if (!host || !playerUp) return;
    const beat = window.setInterval(() => {
      const player = yt.current;
      const last = received.current;
      if (!player || player.getPlayerState() !== PLAYING) return;
      if (last && last.state.version > ownVersion.current) return;
      void send("play", false);
    }, HEARTBEAT_MS);
    const watch = window.setInterval(() => {
      const player = yt.current;
      if (!player) return;
      const t = player.getCurrentTime();
      const now = Date.now();
      const before = lastTime.current;
      const moved = player.getPlayerState() === PLAYING ? (now - before.at) / 1000 : 0;
      if (before.at && Math.abs(t - (before.t + moved)) > 2) void send("seek");
      lastTime.current = { t, at: now };
    }, 500);
    return () => {
      window.clearInterval(beat);
      window.clearInterval(watch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [host, playerUp, party.id]);

  function start() {
    unlocked.current = true;
    setNeedTap(false);
    const last = received.current;
    const player = yt.current;
    if (!player || !last) return;
    player.seekTo(expectedPosition(last.state, last.at, Date.now()), true);
    if (last.state.playing) player.playVideo();
  }

  // A guest starts or stops the party for everyone; the position stays where the host has it.
  function toggle() {
    const playing = received.current?.state.playing ?? false;
    void send(playing ? "pause" : "play");
  }

  async function joinVoice() {
    const last = received.current?.state;
    if (!last || voice.current) return;
    setVoiceNote("Starting the microphone…");
    const next = new PartyVoice({
      send: (to, kind, data) => {
        sendChain.current = sendChain.current.then(() => apiPost(ENDPOINTS.movies.partySignal, { partyId: party.id, to, kind, data }));
      },
      onSpeaking: (_speaking, who) => setTalking(who),
      onStatus: setVoiceNote,
      onVideo: () => undefined,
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
    setMuted(false);
  }

  function toggleMute() {
    const next = !muted;
    voice.current?.setMuted(next);
    setMuted(next);
  }

  useEffect(
    () => () => {
      voice.current?.stop();
      voice.current = null;
    },
    [],
  );

  async function closeParty() {
    await apiPost(ENDPOINTS.movies.partyClose, { partyId: party.id });
    onLeave();
  }

  useEffect(() => {
    if (!host && playerUp) setNeedTap(true);
  }, [host, playerUp]);

  const closed = state?.status === "closed";
  const playing = state?.playing ?? false;
  const joining = !ready && note === JOINING;

  return (
    <PartyRoom
      screen={screen}
      party={party}
      people={peopleOf(party, state, talking)}
      joining={joining}
      failed={ready || joining ? null : note}
      closed={closed}
      playing={playing}
      docked
      note=""
      voice={{ on: voiceOn, muted, join: joinVoice, mute: toggleMute, leave: leaveVoice }}
      voiceNote={voiceNote}
      tip="This video plays from YouTube on each screen. Wear headphones when you talk."
      transport={host ? <p className={room.hint}>Use YouTube’s own buttons on the picture. Your time is the party’s time.</p> : <Transport playing={playing} onToggle={toggle} />}
      settings={
        <>
          <h3 className={room.sub}>Picture and sound</h3>
          <p className={room.tip}>This video plays from YouTube on each screen. Clear sound and the picture improver are not available for YouTube videos.</p>
        </>
      }
      onLeave={onLeave}
      onEnd={() => void closeParty()}
    >
      <div ref={holder} className={room.fill} />
      {ready && note ? <div className={room.center}><StateMessage kind="error" text={note} /></div> : null}
      {needTap ? (
        <div className={room.veil}>
          <Button look="primary" onClick={start}>Tap to watch with the party</Button>
        </div>
      ) : null}
    </PartyRoom>
  );
}
