"use client";

import { FormEvent, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { API_BASE, ENDPOINTS, MESSAGES, ROUTES } from "@/lib/constants";
import { messageFor } from "@/lib/errors";
import { useBackClose } from "@/lib/useBackClose";

import styles from "./AiChat.module.css";

const PROMPT_MAX = 4000;
const CHAT_TIMEOUT_MS = 90000;
const HISTORY_MAX = 10;
// After the wake word alone, the next thing said within this time is the question.
const ARM_MS = 8000;
const RESTART_MS = 400;
// More restarts than this inside the window means listening is failing, not pausing.
const RESTART_WINDOW_MS = 5000;
const RESTART_MAX = 4;
const SPEECH_LANG = "en-IN";
const WAKE = /\b(?:hey |ok |okay )?(?:jarvis|jervis|jarves|jarvish)\b[\s,.!?]*/i;
const STOP = /\b(?:stop|quiet|cancel|enough)\b/i;
const BRIEF = /^(?:brief me|(?:my |daily )?brief(?:ing)?|good morning)\b/i;
// Added to a question whose answer is read aloud; never shown and never kept in the history.
const VOICE_NOTE = "\n\n(I am listening, not reading: answer in a few short plain sentences, with no lists, tables, symbols or markdown.)";
const BRIEF_PROMPT =
  "Give me a short briefing of my money today: the total, what changed most in my holdings, any Stock Advisor or Order Blocks result on a share I hold that needs attention, and anything due soon. Under 120 words.";
const NOTES = {
  wake: 'Say "Jarvis", then your question.',
  armed: "Yes? Ask your question.",
  once: "Listening. Press the mic again to send.",
  blocked: "The microphone is blocked. Allow it for this site in the browser, then try again.",
  noMic: "No microphone was found.",
  network: "Speech-to-text could not reach its service.",
  unstable: "Listening kept stopping, so hands-free was turned off.",
} as const;

interface Message {
  from: "me" | "ai" | "error";
  text: string;
}

// The browser's speech-to-text, typed here because not every TypeScript DOM library has it.
interface HeardEvent {
  resultIndex: number;
  results: { length: number; [index: number]: { isFinal: boolean; 0: { transcript: string } } };
}
interface Recognizer {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: HeardEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognizerCtor = new () => Recognizer;
type ListenMode = "off" | "once" | "wake";

function recognizerCtor(): RecognizerCtor | null {
  if (typeof window === "undefined") return null;
  const scope = window as unknown as { SpeechRecognition?: RecognizerCtor; webkitSpeechRecognition?: RecognizerCtor };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

const noSubscribe = () => () => {};
const never = () => false;
const listenSupported = () => recognizerCtor() !== null;
const speakSupported = () => "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
// A phone browser stops after each sentence and beeps on every restart, so the wake word is for computers only.
const wakeSupported = () => listenSupported() && !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

// Text as it should be said: a rupee amount as a plain number followed by "rupees", and no markdown marks.
function forSpeech(text: string): string {
  return text
    .replace(/₹\s?([\d,]+(?:\.\d+)?)/g, (_, amount: string) => `${amount.replace(/,/g, "")} rupees`)
    .replace(/(\d),(?=\d)/g, "$1")
    .replace(/[*_#`>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Where the last whole sentence of the text ends; 0 when it holds none yet.
function sentenceEnd(text: string): number {
  let cut = 0;
  const ends = /[.!?](?=\s)|\n/g;
  for (let match = ends.exec(text); match; match = ends.exec(text)) cut = match.index + 1;
  return cut;
}

const pickVoice = (voices: SpeechSynthesisVoice[]) => {
  const lang = (voice: SpeechSynthesisVoice) => voice.lang.replace("_", "-").toLowerCase();
  return voices.find((voice) => lang(voice) === "en-in") ?? voices.find((voice) => lang(voice).startsWith("en-gb")) ?? voices.find((voice) => lang(voice).startsWith("en")) ?? null;
};

// Jarvis: a chat icon on the dashboard that opens a panel. Type a question, or press the mic and say it; a spoken question is answered aloud. With hands-free on (computers only) the
// microphone stays on while the page is open and "Jarvis" starts a question. It only reads and answers: it changes nothing. The chat is not saved.
export default function AiChat() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [handsFree, setHandsFree] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [note, setNote] = useState("");
  const canListen = useSyncExternalStore(noSubscribe, listenSupported, never);
  const canSpeak = useSyncExternalStore(noSubscribe, speakSupported, never);
  const canWake = useSyncExternalStore(noSubscribe, wakeSupported, never);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const recognizer = useRef<Recognizer | null>(null);
  const mode = useRef<ListenMode>("off");
  const heard = useRef("");
  const armedUntil = useRef(0);
  const restarts = useRef<number[]>([]);
  const asking = useRef(false);
  // What has been said of the answer so far, the run it belongs to (a stop starts a new run) and the sentences still to say.
  const said = useRef(0);
  const speechRun = useRef(0);
  const speechLeft = useRef(0);
  const utterances = useRef(new Set<SpeechSynthesisUtterance>());
  const isSpeaking = useRef(false);
  const onHeard = useRef<(spoken: string) => void>(() => {});
  const askLatest = useRef<(prompt: string, viaVoice: boolean) => void>(() => {});
  const listenLatest = useRef<(wanted: "once" | "wake") => void>(() => {});

  const stopSpeaking = useCallback(() => {
    speechRun.current += 1;
    speechLeft.current = 0;
    utterances.current.clear();
    isSpeaking.current = false;
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  const say = useCallback((piece: string) => {
    const clean = forSpeech(piece);
    if (!clean) return;
    const synth = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(clean);
    const voice = pickVoice(synth.getVoices());
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang ?? SPEECH_LANG;
    const run = speechRun.current;
    let finished = false;
    const done = () => {
      if (finished || run !== speechRun.current) return;
      finished = true;
      utterances.current.delete(utterance);
      speechLeft.current -= 1;
      if (speechLeft.current <= 0) {
        speechLeft.current = 0;
        isSpeaking.current = false;
        setSpeaking(false);
      }
    };
    utterance.onend = done;
    utterance.onerror = done;
    // Kept until it ends: a browser can drop an utterance nobody holds, and then its end is never told.
    utterances.current.add(utterance);
    speechLeft.current += 1;
    isSpeaking.current = true;
    setSpeaking(true);
    synth.speak(utterance);
  }, []);

  // Says the whole sentences of the answer that have not been said yet; at the end, whatever is left.
  const sayAnswer = useCallback(
    (answer: string, final: boolean) => {
      const rest = answer.slice(said.current);
      const cut = final ? rest.length : sentenceEnd(rest);
      if (cut <= 0) return;
      said.current += cut;
      say(rest.slice(0, cut));
    },
    [say],
  );

  const stopListening = useCallback(() => {
    mode.current = "off";
    heard.current = "";
    armedUntil.current = 0;
    const current = recognizer.current;
    recognizer.current = null;
    current?.abort();
    setListening(false);
  }, []);

  // One sentence ("once", sent when it ends) or everything said while hands-free is on ("wake", restarted whenever the browser ends it).
  const startListening = useCallback(
    (wanted: "once" | "wake") => {
      const Ctor = recognizerCtor();
      if (!Ctor) return;
      const previous = recognizer.current;
      recognizer.current = null;
      previous?.abort();
      const next = new Ctor();
      next.lang = SPEECH_LANG;
      next.continuous = wanted === "wake";
      next.interimResults = true;
      heard.current = "";
      next.onresult = (event) => {
        let finished = "";
        let partial = "";
        for (let index = event.resultIndex; index < event.results.length; index++) {
          const result = event.results[index];
          if (result.isFinal) finished += result[0].transcript;
          else partial += result[0].transcript;
        }
        if (mode.current === "once") {
          heard.current = `${heard.current} ${finished}`.trim();
          setText(`${heard.current} ${partial}`.trim().slice(0, PROMPT_MAX));
        } else if (finished.trim()) {
          onHeard.current(finished.trim());
        }
      };
      next.onerror = (event) => {
        const reason =
          event.error === "not-allowed" || event.error === "service-not-allowed" ? NOTES.blocked : event.error === "audio-capture" ? NOTES.noMic : event.error === "network" ? NOTES.network : "";
        if (!reason) return;
        // Not a pause: stop for good and say why.
        mode.current = "off";
        heard.current = "";
        setHandsFree(false);
        setListening(false);
        setNote(reason);
      };
      next.onend = () => {
        if (recognizer.current !== next) return;
        recognizer.current = null;
        if (mode.current === "wake") {
          const now = Date.now();
          restarts.current = [...restarts.current.filter((at) => now - at < RESTART_WINDOW_MS), now];
          if (restarts.current.length > RESTART_MAX) {
            mode.current = "off";
            setHandsFree(false);
            setNote(NOTES.unstable);
            return;
          }
          window.setTimeout(() => {
            if (mode.current === "wake" && !recognizer.current && !document.hidden) listenLatest.current("wake");
          }, RESTART_MS);
          return;
        }
        const spoken = heard.current.trim();
        heard.current = "";
        mode.current = "off";
        setListening(false);
        if (spoken) askLatest.current(spoken, true);
      };
      mode.current = wanted;
      recognizer.current = next;
      setListening(wanted === "once");
      try {
        next.start();
      } catch {
        recognizer.current = null;
        mode.current = "off";
        setListening(false);
        setHandsFree(false);
      }
    },
    [],
  );

  const setLast = (patch: Message) => setMessages((list) => list.map((message, index) => (index === list.length - 1 ? patch : message)));

  // The answer arrives as server-sent events: each data line is the next piece of the text; an event named "error" ends it with a reason. A spoken question is answered aloud, sentence by sentence.
  const ask = async (question: string, viaVoice: boolean) => {
    const shown = question.trim().slice(0, PROMPT_MAX);
    if (!shown || asking.current) return;
    asking.current = true;
    const aloud = viaVoice && canSpeak && !muted;
    const body = BRIEF.test(shown) ? BRIEF_PROMPT : shown;
    const prompt = aloud ? body.slice(0, PROMPT_MAX - VOICE_NOTE.length) + VOICE_NOTE : body;
    // The last few finished messages, so a follow-up question makes sense.
    const history = messages
      .filter((message) => message.from !== "error" && message.text)
      .slice(-HISTORY_MAX)
      .map((message) => ({ role: message.from === "me" ? "user" : "assistant", text: message.text }));
    stopSpeaking();
    said.current = 0;
    setOpen(true);
    setText("");
    setBusy(true);
    setMessages((list) => [...list, { from: "me", text: shown }, { from: "ai", text: "" }]);
    let answer = "";
    let failed = "";
    try {
      const response = await fetch(`${API_BASE}${ENDPOINTS.aiChatStream}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, history }),
        signal: AbortSignal.timeout(CHAT_TIMEOUT_MS),
      });
      const type = response.headers.get("content-type") ?? "";
      if (response.status === 401) {
        window.location.assign(ROUTES.login);
        return;
      }
      if (!response.ok || !type.includes("text/event-stream") || !response.body) {
        const refusal = (await response.json().catch(() => null)) as { error?: string; errorCode?: string | null } | null;
        failed = refusal?.error || (refusal?.errorCode ? messageFor(refusal.errorCode) : MESSAGES.notReachable);
      } else {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        const handle = (raw: string) => {
          const lines = raw.split("\n");
          const name = lines.find((line) => line.startsWith("event:"))?.slice(6).trim();
          const data = lines.filter((line) => line.startsWith("data:")).map((line) => line.slice(5)).join("\n");
          if (name === "error") failed = data || MESSAGES.notReachable;
          else if (data) {
            answer += data;
            setLast({ from: "ai", text: answer });
            if (aloud) sayAnswer(answer, false);
          }
        };
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
          let cut = buffer.indexOf("\n\n");
          while (cut !== -1) {
            handle(buffer.slice(0, cut));
            buffer = buffer.slice(cut + 2);
            cut = buffer.indexOf("\n\n");
          }
        }
      }
    } catch {
      failed = MESSAGES.notReachable;
    } finally {
      asking.current = false;
    }
    if (aloud && answer) sayAnswer(answer, true);
    if (failed || !answer) {
      const reason = failed || MESSAGES.notReachable;
      if (answer) setMessages((list) => [...list, { from: "error", text: reason }]);
      else setLast({ from: "error", text: reason });
      if (aloud) say(reason);
    }
    setBusy(false);
  };

  // Hands-free: nothing is done with what is heard unless it holds the wake word, or follows it within a few seconds. While an answer is being said, only "Jarvis, stop" is acted on.
  const hear = (spoken: string) => {
    const wake = WAKE.exec(spoken);
    if (isSpeaking.current) {
      if (wake && STOP.test(spoken)) stopSpeaking();
      return;
    }
    if (asking.current) return;
    if (wake) {
      const question = spoken.slice(wake.index + wake[0].length).trim();
      setOpen(true);
      if (question.length > 2) {
        armedUntil.current = 0;
        setNote("");
        void ask(question, true);
      } else {
        armedUntil.current = Date.now() + ARM_MS;
        setNote(NOTES.armed);
      }
      return;
    }
    if (Date.now() < armedUntil.current) {
      armedUntil.current = 0;
      setNote("");
      void ask(spoken, true);
    }
  };

  // What the speech callbacks call is the newest version of each function, so they never act on an old chat.
  useEffect(() => {
    onHeard.current = hear;
    askLatest.current = (prompt, viaVoice) => void ask(prompt, viaVoice);
    listenLatest.current = startListening;
  });

  const close = () => {
    stopSpeaking();
    if (mode.current === "once") stopListening();
    setOpen(false);
  };
  useBackClose(open, close);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages, busy, open]);

  // The voices load a moment after the first look; the microphone and the voice stop when the page is left.
  useEffect(() => {
    if (speakSupported()) window.speechSynthesis.getVoices();
    return () => {
      stopListening();
      stopSpeaking();
    };
  }, [stopListening, stopSpeaking]);

  // Hands-free listens only while the page is in front.
  useEffect(() => {
    if (!handsFree) return;
    const onVisibility = () => {
      if (document.hidden) stopListening();
      else startListening("wake");
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [handsFree, startListening, stopListening]);

  const toggleHandsFree = () => {
    if (handsFree) {
      setHandsFree(false);
      stopListening();
      setNote("");
      return;
    }
    restarts.current = [];
    setHandsFree(true);
    setNote("");
    startListening("wake");
  };

  // The mic: with hands-free on it takes the next thing said as the question; otherwise it listens for one sentence, and a second press sends it.
  const pressMic = () => {
    stopSpeaking();
    if (handsFree) {
      armedUntil.current = Date.now() + ARM_MS;
      setNote(NOTES.armed);
      return;
    }
    if (mode.current === "once") {
      recognizer.current?.stop();
      return;
    }
    setNote("");
    startListening("once");
  };

  const send = (event?: FormEvent) => {
    event?.preventDefault();
    if (!text.trim() || busy) return;
    if (mode.current === "once") stopListening();
    void ask(text, false);
  };

  const status = speaking ? "Speaking." : listening ? NOTES.once : note || (handsFree ? NOTES.wake : "");

  return (
    <>
      <button
        type="button"
        className={`${styles.fab} ${handsFree ? styles.fabLive : ""}`}
        onClick={() => setOpen(true)}
        aria-label={handsFree ? "Open Jarvis, the AI chat. The microphone is on." : "Open Jarvis, the AI chat"}
        aria-expanded={open}
      >
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />
          <path d="M9 11h6M9 14h4" />
        </svg>
      </button>
      {open ? (
        <section className={styles.panel} role="dialog" aria-label="Jarvis, the AI chat">
          <header className={styles.head}>
            <b>Jarvis</b>
            <span className={styles.tools}>
              {canWake ? (
                <button type="button" className={`${styles.chip} ${handsFree ? styles.chipOn : ""}`} aria-pressed={handsFree} onClick={toggleHandsFree} title='Keeps the microphone on while this page is open; say "Jarvis" before a question'>
                  Hands-free
                </button>
              ) : null}
              {canSpeak ? (
                <button type="button" className={`${styles.chip} ${muted ? "" : styles.chipOn}`} aria-pressed={!muted} onClick={() => { if (!muted) stopSpeaking(); setMuted(!muted); }} title="Reads the answer to a spoken question aloud">
                  Voice
                </button>
              ) : null}
              <button type="button" className={styles.close} onClick={close} aria-label="Close Jarvis">
                ×
              </button>
            </span>
          </header>
          <div className={styles.list} aria-live="polite">
            {messages.length === 0 ? (
              <>
                <p className={styles.hint}>Ask about your money. Your account totals, latest transactions, holdings, recent stock prices and the AI Stock Advisor, Discover and Order Blocks results are shared with the AI provider to answer. For admins, each user's email, counts and totals are shared too. Answers are general information, not financial advice.</p>
                {canListen ? (
                  <p className={styles.hint}>
                    Voice: press the mic and speak{canWake ? ', or turn on Hands-free and say "Jarvis" before your question' : ""}. Your browser turns the speech into text; in Chrome the sound is sent to Google for that.
                    {canWake ? " With Hands-free on, the microphone stays on while this page is open and in front." : ""} Jarvis only answers: it changes nothing.
                  </p>
                ) : null}
                <button type="button" className={styles.brief} disabled={busy} onClick={() => void ask("Brief me", true)}>
                  Brief me
                </button>
              </>
            ) : null}
            {messages.map((message, index) => (
              <p key={index} className={`${styles.msg} ${styles[message.from]}`}>
                {message.text || "…"}
              </p>
            ))}
            <div ref={end} />
          </div>
          {status ? (
            <p className={styles.status} role="status">
              <span>{status}</span>
              {speaking ? (
                <button type="button" className={styles.stop} onClick={stopSpeaking}>
                  Stop
                </button>
              ) : null}
            </p>
          ) : null}
          <form className={styles.form} onSubmit={send}>
            <textarea
              ref={input}
              className={styles.input}
              value={text}
              maxLength={PROMPT_MAX}
              rows={2}
              placeholder={canListen ? "Type or press the mic" : "Type your question"}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  send();
                }
              }}
            />
            {canListen ? (
              <button type="button" className={`${styles.mic} ${listening ? styles.micOn : ""}`} onClick={pressMic} disabled={busy} aria-pressed={listening} aria-label={listening ? "Stop listening and send" : "Speak your question"}>
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="9" y="3" width="6" height="11" rx="3" />
                  <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                </svg>
              </button>
            ) : null}
            <button type="submit" className={styles.send} disabled={busy || !text.trim()}>
              Send
            </button>
          </form>
        </section>
      ) : null}
    </>
  );
}
