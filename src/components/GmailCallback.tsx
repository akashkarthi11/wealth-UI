"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { apiPost } from "@/lib/api";
import { BLOG_STATE_MARK, ENDPOINTS, GMAIL_CALLBACK_PATH, ROUTES, YOUTUBE_STATE_MARK } from "@/lib/constants";
import type { GmailStatus } from "@/lib/types";

import cardStyles from "./ConnectionCard.module.css";
import Panel from "./Panel";
import StateMessage from "./StateMessage";
import VideoChannelConnect from "./VideoChannelConnect";

// Where Google sends the browser back to. The same address serves Gmail and, on Channels, YouTube and the blog; the state says which.
export default function GmailCallback() {
  const params = useSearchParams();
  const state = params.get("state");
  if (state?.startsWith(YOUTUBE_STATE_MARK)) {
    return <VideoChannelConnect code={params.get("code")} state={state} denied={params.get("error")} />;
  }
  if (state?.startsWith(BLOG_STATE_MARK)) {
    return <VideoChannelConnect kind="blog" code={params.get("code")} state={state} denied={params.get("error")} />;
  }
  return <GmailFinish />;
}

// Gmail: the one-time code and state are handed to the server once, then the user returns to My connections.
function GmailFinish() {
  const router = useRouter();
  const params = useSearchParams();
  const started = useRef(false);
  const [error, setError] = useState("");
  const code = params.get("code");
  const state = params.get("state");
  const denied = params.get("error");

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (denied) {
      setError(denied === "access_denied" ? "You did not allow access, so Gmail was not connected." : "Google did not complete the sign-in.");
      return;
    }
    if (!code || !state) {
      setError("This page is only opened by Google after you connect Gmail.");
      return;
    }
    apiPost<GmailStatus>(ENDPOINTS.gmail.connectFinish, { code, state, redirectUri: `${window.location.origin}${GMAIL_CALLBACK_PATH}` }).then((result) => {
      if (result.ok) router.replace(ROUTES.myConnections);
      else setError(result.error);
    });
  }, [code, state, denied, router]);

  return (
    <Panel title="Connecting Gmail">
      {error ? (
        <>
          <StateMessage kind="error" text={error} />
          <p><Link href={ROUTES.myConnections} className={cardStyles.primary}>Back to My connections</Link></p>
        </>
      ) : (
        <StateMessage kind="loading" text="Finishing the Gmail connection…" />
      )}
    </Panel>
  );
}
