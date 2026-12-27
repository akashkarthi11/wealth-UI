import { formatStamp } from "@/lib/format";

import cardStyles from "./ConnectionCard.module.css";

const every = (minutes: number) => (minutes === 60 ? "every hour" : minutes === 1 ? "every minute" : `every ${minutes} minutes`);

// The same line under every broker card: when the timed fetch runs (set once in Settings > Environment > Broker fetch), whether it will fetch for this broker now, and the last fetch.
// blocked: why it will not fetch for this broker yet (null when it will). fetchAt is null for a broker that has no timed holdings fetch.
export default function FetchSchedule({ jobOn, minutes, blocked, fetchAt, fetchNote }: { jobOn: boolean; minutes: number; blocked: string | null; fetchAt: string | null; fetchNote: string | null }) {
  const when = jobOn ? `Timed fetch: weekdays 09:15 to 15:30 IST, ${every(minutes)}, not on market holidays.` : "The timed fetch is switched off. Fetch by hand.";
  const now = !jobOn ? "" : blocked ? ` Not fetching for this broker: ${blocked}` : " Fetching for this broker in market hours.";
  const last = fetchAt ? ` Last fetch ${formatStamp(fetchAt)}${fetchNote ? `: ${fetchNote}` : ""}` : " No holdings fetched yet.";
  return <p className={cardStyles.hintText}>{when}{now}{last}</p>;
}
