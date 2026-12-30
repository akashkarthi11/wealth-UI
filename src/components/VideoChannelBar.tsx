"use client";

import Link from "next/link";
import { useCallback, useState } from "react";

import { ROUTES } from "@/lib/constants";
import { formatDay } from "@/lib/format";
import type { VideoChannel } from "@/lib/types";

import kit from "./Kit.module.css";
import styles from "./VideoChannels.module.css";

export const VIDEO_CHANNELS_ROUTE = `${ROUTES.videoIdeas}/channels`;
export const VIDEO_GUIDES_ROUTE = `${ROUTES.videoIdeas}/guides`;
export const VIDEO_AI_ACCESS_ROUTE = `${ROUTES.videoIdeas}/ai-access`;
const CHOSEN_KEY = "wealth.video.channel";
const PARTS = [
  { key: "ideas", label: "Ideas", href: ROUTES.videoIdeas },
  { key: "channels", label: "Channels", href: VIDEO_CHANNELS_ROUTE },
  { key: "guides", label: "Guides", href: VIDEO_GUIDES_ROUTE },
  { key: "ai-access", label: "AI access", href: VIDEO_AI_ACCESS_ROUTE },
  { key: "render-laptops", label: "Render laptops", href: `${ROUTES.videoIdeas}/render-laptops` },
  { key: "characters", label: "Characters", href: `${ROUTES.videoIdeas}/characters` },
] as const;
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
// Whose people a channel's videos are for.
export const COUNTRY_TEXT: Record<string, string> = { US: "United States", GB: "United Kingdom", CA: "Canada", AU: "Australia", IN: "India" };
export const countriesOf = (channel: VideoChannel): string[] => (channel.countries?.length ? channel.countries : ["IN"]);
export const LANGUAGE_TEXT: Record<string, string> = { ta: "Tamil", en: "English" };

// Weekdays 1 = Monday to 7 = Sunday as words: "Tuesday or Friday", or short: "Tue, Fri".
// "2026-12-27T23:40" as a day and a time.
export const dayAndTime = (at: string | null | undefined): string => (at ? `${formatDay(at.slice(0, 10))}, ${at.slice(11, 16)}` : "");

export const dayWords = (days: number[], brief = false): string => {
  const names = [...days].sort((a, b) => a - b).map((day) => WEEKDAYS[day - 1] ?? "").filter(Boolean).map((name) => (brief ? name.slice(0, 3) : name));
  if (brief) return names.join(", ");
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}` : names[0] ?? "";
};

// The channel the user last worked on, kept on this device. "" = the first channel.
export function useChosenChannel(): [string, (id: string) => void] {
  const [chosen, setChosen] = useState(() => {
    try {
      return typeof window === "undefined" ? "" : localStorage.getItem(CHOSEN_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const choose = useCallback((id: string) => {
    setChosen(id);
    try {
      if (id) localStorage.setItem(CHOSEN_KEY, id);
      else localStorage.removeItem(CHOSEN_KEY);
    } catch {
      // A device that keeps nothing still works: the first channel shows.
    }
  }, []);
  return [chosen, choose];
}

// The parts of Video ideas, as tabs under the page heading.
export function VideoParts({ on }: { on: (typeof PARTS)[number]["key"] }) {
  return (
    <nav className={`${kit.seg} ${styles.tabs}`} aria-label="Parts of Video ideas">
      {PARTS.map((part) => (
        <Link key={part.key} href={part.href} className={`${kit.segItem} ${part.key === on ? kit.segOn : ""}`} aria-current={part.key === on ? "page" : undefined}>{part.label}</Link>
      ))}
    </nav>
  );
}

// The focus countries as buttons, any number of them; the last one stays on. The one chosen first is the main one.
export function CountryPills({ value, onChange, disabled }: { value: string[]; onChange: (countries: string[]) => void; disabled?: boolean }) {
  return (
    <span className={kit.pills} role="group" aria-label="Focus country">
      {Object.entries(COUNTRY_TEXT).map(([code, name]) => {
        const on = value.includes(code);
        return <button key={code} type="button" className={kit.pill} aria-pressed={on} disabled={disabled || (on && value.length === 1)} onClick={() => onChange(on ? value.filter((one) => one !== code) : [...value, code])}>{name}</button>;
      })}
    </span>
  );
}

// The focus countries of the channel on the screen; a tap is saved at once.
export function FocusCountry({ channel, onChange, disabled }: { channel: VideoChannel; onChange: (countries: string[]) => void; disabled?: boolean }) {
  return (
    <div className={styles.switch}>
      <span className={kit.label}>Focus country</span>
      <CountryPills value={countriesOf(channel)} onChange={onChange} disabled={disabled} />
    </div>
  );
}

// Which channel the screen is about. Shown only when there is more than one.
export function ChannelSwitch({ channels, value, onChange, disabled }: { channels: VideoChannel[]; value: string; onChange: (id: string) => void; disabled?: boolean }) {
  if (channels.length < 2) return null;
  return (
    <div className={styles.switch}>
      <span className={kit.label}>Channel</span>
      <span className={kit.pills} role="group" aria-label="Channel">
        {channels.map((channel) => (
          <button key={channel.id} type="button" className={kit.pill} aria-pressed={channel.id === value} disabled={disabled} onClick={() => onChange(channel.id)}>
            {channel.title}{channel.active ? "" : " (paused)"}
          </button>
        ))}
      </span>
    </div>
  );
}
