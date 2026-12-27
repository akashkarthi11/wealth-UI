import type { MoviePartySignal } from "./types";
import { level, speechUntil } from "./voiceLevel";
import { denoise } from "./voiceDenoise";

const ICE_SERVERS: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun1.l.google.com:19302" }];
const METER_MS = 100;
const GIVE_UP_MS = 20000;

interface Link {
  pc: RTCPeerConnection;
  audio: HTMLAudioElement;
  analyser: AnalyserNode | null;
  video: RTCRtpTransceiver | null;
  queued: RTCIceCandidateInit[];
  remoteSet: boolean;
  speakingUntil: number;
  timer: number;
}

export interface VoiceOptions {
  send: (to: string, kind: string, data: string) => void;
  onSpeaking: (speaking: boolean, who: string[]) => void;
  onStatus: (text: string) => void;
  onVideo: (who: string, stream: MediaStream | null) => void;
}

// Voice between the people of one party: each pair of browsers talks directly (WebRTC); the server only passes the set-up messages.
// Whoever has the lower id makes the offer, after both sides have said hello, so it does not matter who joins voice first.
export class PartyVoice {
  private me = "";
  private stream: MediaStream | null = null;
  private raw: MediaStream | null = null;
  private context: AudioContext | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private localUntil = 0;
  private links = new Map<string, Link>();
  private greeted = new Set<string>();
  private early = new Map<string, RTCIceCandidateInit[]>();
  private meter = 0;
  private muted = false;
  private lastSpeaking = "";
  private camera: MediaStream | null = null;

  constructor(private opts: VoiceOptions) {}

  get cameraOn() {
    return this.camera !== null;
  }

  // The camera rides on a video slot every link already has, so turning it on or off needs no new set-up round.
  async startCamera() {
    if (!this.stream || this.camera) return;
    const camera = await navigator.mediaDevices
      .getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 24 } }, audio: false })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "OverconstrainedError") return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        throw error;
      });
    this.camera = camera;
    const track = camera.getVideoTracks()[0];
    track.onended = () => this.stopCamera();
    for (const link of this.links.values()) void link.video?.sender.replaceTrack(track).catch(() => undefined);
    this.opts.onVideo(this.me, camera);
  }

  stopCamera() {
    if (!this.camera) return;
    this.camera.getTracks().forEach((track) => track.stop());
    this.camera = null;
    for (const link of this.links.values()) void link.video?.sender.replaceTrack(null).catch(() => undefined);
    this.opts.onVideo(this.me, null);
  }

  get active() {
    return this.stream !== null;
  }

  async start(me: string) {
    this.me = me;
    // The AI noise remover does the cleaning, so the browser's own noise suppression stays off unless the AI part cannot start.
    const raw = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true, channelCount: 1 } });
    let context = new AudioContext({ sampleRate: 48000 });
    const clean = await denoise(context, raw);
    if (clean) {
      this.raw = raw;
      this.stream = clean;
    } else {
      void context.close();
      context = new AudioContext();
      await raw.getAudioTracks()[0]?.applyConstraints({ noiseSuppression: true }).catch(() => undefined);
      this.stream = raw;
    }
    this.context = context;
    this.localAnalyser = this.analyse(this.stream);
    this.meter = window.setInterval(() => this.measure(), METER_MS);
    this.opts.onStatus(clean ? "Voice is on with AI noise removal. Waiting for the others to join voice." : "Voice is on. Waiting for the others to join voice.");
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    this.stream?.getAudioTracks().forEach((track) => (track.enabled = !muted));
    this.raw?.getAudioTracks().forEach((track) => (track.enabled = !muted));
  }

  // Called with every state: says hello to people who are here, and drops the ones who left.
  setPeers(peers: string[]) {
    if (!this.stream) return;
    for (const peer of peers) {
      if (!this.greeted.has(peer)) {
        this.greeted.add(peer);
        this.opts.send(peer, "hello", "{}");
      }
    }
    for (const known of [...this.greeted]) {
      if (!peers.includes(known)) {
        this.greeted.delete(known);
        this.close(known);
      }
    }
  }

  async handle(signals: MoviePartySignal[]) {
    if (!this.stream) return;
    for (const signal of signals) {
      try {
        await this.one(signal);
      } catch {
        this.close(signal.from);
      }
    }
  }

  stop() {
    this.stopCamera();
    for (const peer of [...this.links.keys()]) {
      this.opts.send(peer, "bye", "{}");
      this.close(peer);
    }
    this.greeted.clear();
    this.early.clear();
    window.clearInterval(this.meter);
    this.stream?.getTracks().forEach((track) => track.stop());
    this.raw?.getTracks().forEach((track) => track.stop());
    this.raw = null;
    this.stream = null;
    void this.context?.close();
    this.context = null;
    this.opts.onSpeaking(false, []);
    this.opts.onStatus("");
  }

  private async one(signal: MoviePartySignal) {
    const peer = signal.from;
    if (signal.kind === "hello") {
      if (this.me < peer) await this.offer(peer);
      else this.opts.send(peer, "hello", "{}");
      return;
    }
    if (signal.kind === "bye") {
      this.close(peer);
      this.greeted.delete(peer);
      return;
    }
    const data = JSON.parse(signal.data);
    if (signal.kind === "offer") {
      this.close(peer);
      const link = this.open(peer);
      await link.pc.setRemoteDescription(data);
      link.remoteSet = true;
      this.takeVideoSlot(link);
      await this.flush(link);
      const answer = await link.pc.createAnswer();
      await link.pc.setLocalDescription(answer);
      this.opts.send(peer, "answer", JSON.stringify(link.pc.localDescription));
    } else if (signal.kind === "answer") {
      const link = this.links.get(peer);
      if (!link) return;
      await link.pc.setRemoteDescription(data);
      link.remoteSet = true;
      await this.flush(link);
    } else if (signal.kind === "candidate") {
      const link = this.links.get(peer);
      if (link && link.remoteSet) await link.pc.addIceCandidate(data);
      else if (link) link.queued.push(data);
      else this.early.set(peer, [...(this.early.get(peer) ?? []), data]);
    }
  }

  private async offer(peer: string) {
    this.close(peer);
    const link = this.open(peer);
    link.video = link.pc.addTransceiver("video", { direction: "sendrecv", streams: this.stream ? [this.stream] : [] });
    this.sendCamera(link);
    const offer = await link.pc.createOffer();
    await link.pc.setLocalDescription(offer);
    this.opts.send(peer, "offer", JSON.stringify(link.pc.localDescription));
  }

  private open(peer: string): Link {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const audio = new Audio();
    audio.autoplay = true;
    const link: Link = { pc, audio, analyser: null, video: null, queued: (this.early.get(peer) ?? []), remoteSet: false, speakingUntil: 0, timer: 0 };
    this.stream?.getTracks().forEach((track) => pc.addTrack(track, this.stream as MediaStream));
    pc.onicecandidate = (event) => {
      if (event.candidate) this.opts.send(peer, "candidate", JSON.stringify(event.candidate));
    };
    pc.ontrack = (event) => {
      if (event.track.kind === "video") {
        const shown = new MediaStream([event.track]);
        event.track.onmute = () => this.opts.onVideo(peer, null);
        event.track.onunmute = () => this.opts.onVideo(peer, shown);
        if (!event.track.muted) this.opts.onVideo(peer, shown);
        return;
      }
      audio.srcObject = event.streams[0];
      void audio.play().catch(() => undefined);
      link.analyser = this.analyse(event.streams[0]);
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") {
        window.clearTimeout(link.timer);
        this.opts.onStatus("Voice connected.");
      } else if (pc.connectionState === "failed") {
        this.opts.onStatus("Voice could not connect on this network. A strict office or school network can block it.");
      }
    };
    link.timer = window.setTimeout(() => {
      if (pc.connectionState !== "connected") this.opts.onStatus("Voice is still connecting. If it stays like this, this network may be blocking it.");
    }, GIVE_UP_MS);
    this.early.delete(peer);
    this.links.set(peer, link);
    return link;
  }

  // The answering side finds the video slot the offer made and uses it to send its own camera back.
  private takeVideoSlot(link: Link) {
    const slot = link.pc.getTransceivers().find((t) => t.receiver.track.kind === "video");
    if (!slot) return;
    link.video = slot;
    slot.direction = "sendrecv";
    if (this.stream) {
      try {
        slot.sender.setStreams(this.stream);
      } catch {
        // older browsers: the video still arrives, only without the stream label
      }
    }
    this.sendCamera(link);
  }

  private sendCamera(link: Link) {
    const track = this.camera?.getVideoTracks()[0];
    if (track) void link.video?.sender.replaceTrack(track).catch(() => undefined);
  }

  private async flush(link: Link) {
    for (const candidate of link.queued.splice(0)) await link.pc.addIceCandidate(candidate);
  }

  private close(peer: string) {
    const link = this.links.get(peer);
    if (!link) return;
    window.clearTimeout(link.timer);
    link.pc.close();
    link.audio.srcObject = null;
    this.links.delete(peer);
    this.opts.onVideo(peer, null);
  }

  private analyse(stream: MediaStream): AnalyserNode | null {
    if (!this.context) return null;
    const analyser = this.context.createAnalyser();
    analyser.fftSize = 512;
    this.context.createMediaStreamSource(stream).connect(analyser);
    return analyser;
  }

  private measure() {
    const now = Date.now();
    const who: string[] = [];
    const block = new Uint8Array(512);
    if (this.localAnalyser && !this.muted) {
      this.localAnalyser.getByteTimeDomainData(block);
      this.localUntil = speechUntil(this.localUntil, level(block), now);
      if (this.localUntil > now) who.push(this.me);
    }
    for (const [peer, link] of this.links) {
      if (!link.analyser) continue;
      link.analyser.getByteTimeDomainData(block);
      link.speakingUntil = speechUntil(link.speakingUntil, level(block), now);
      if (link.speakingUntil > now) who.push(peer);
    }
    const key = who.join(",");
    if (key !== this.lastSpeaking) {
      this.lastSpeaking = key;
      this.opts.onSpeaking(who.length > 0, who);
    }
  }
}
