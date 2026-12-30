"use client";

import { useEffect, useRef, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS, GMAIL_CALLBACK_PATH } from "@/lib/constants";
import type { VideoChannelsView } from "@/lib/types";

import { LinkButton } from "./Button";
import Chip from "./Chip";
import kit from "./Kit.module.css";
import Panel from "./Panel";
import StateMessage from "./StateMessage";
import { VIDEO_CHANNELS_ROUTE } from "./VideoChannelBar";
import styles from "./VideoChannels.module.css";

// What is being connected for the channel: its YouTube, or its blog on Blogger.
const KIND = {
  youtube: { name: "YouTube", said: "YouTube", title: "Connecting YouTube", endpoint: ENDPOINTS.videoIdeas.finishChannelYoutube },
  blog: { name: "The blog", said: "the blog", title: "Connecting the blog", endpoint: ENDPOINTS.videoIdeas.finishChannelBlog },
} as const;

interface Props {
  kind?: keyof typeof KIND;
  code: string | null;
  state: string;
  denied: string | null;
}

// Where Google sends the browser back to after Connect with Google on Channels. The one-time code and the state are handed to the server once;
// the server keeps the sign-in only when it is for this channel, and says in plain words what it did.
export default function VideoChannelConnect({ kind = "youtube", code, state, denied }: Props) {
  const { name, said, title, endpoint } = KIND[kind];
  const started = useRef(false);
  const [done, setDone] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (denied) {
      setError(denied === "access_denied" ? `You did not allow access, so ${said} was not connected. Nothing was kept.` : "Google did not complete the sign-in. Nothing was kept.");
      return;
    }
    if (!code) {
      setError("This page is only opened by Google after you connect a channel.");
      return;
    }
    apiPost<VideoChannelsView>(endpoint, { code, state, redirectUri: `${window.location.origin}${GMAIL_CALLBACK_PATH}` }).then((result) => {
      // Done only when the server names the channel it saved; any other answer says why nothing was kept.
      if (result.ok && result.data?.savedId) setDone(result.data.note || `${name} is connected.`);
      else setError(result.ok ? result.data?.note || `${name} was not connected. Start again from Channels.` : result.error || `${name} was not connected. Start again from Channels.`);
    });
  }, [code, state, denied, name, said, endpoint]);

  return (
    <Panel title={title} aside={done ? <Chip tone="pos">Connected</Chip> : undefined}>
      {done ? (
        <>
          <p className={kit.note} role="status">{done}</p>
          <p className={`${kit.note} ${styles.after}`}>The app keeps this sign-in encrypted and asks Google once a day whether it still works. It is never shown and never given to an AI key.</p>
        </>
      ) : error ? (
        <StateMessage kind="error" text={error} />
      ) : (
        <StateMessage kind="loading" text={kind === "blog" ? "Finishing the blog connection…" : "Finishing the YouTube connection…"} />
      )}
      {done || error ? <p className={styles.actions}><LinkButton href={VIDEO_CHANNELS_ROUTE} look="primary">Back to Channels</LinkButton></p> : null}
    </Panel>
  );
}
