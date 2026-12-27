"use client";

import { useRef, useState } from "react";

import { apiPost } from "@/lib/api";
import { useBackClose } from "@/lib/useBackClose";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay, formatMoney, formatWhole } from "@/lib/format";
import type { BillSplit, CommentCreateResult, EntryNoteResult, LendRequest, PeopleOverview, Person, PersonEntryResult, PersonItem, RecordStatusResult, RequestDecideResult, SharePaidResult, Suggestion } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import Button from "./Button";
import ContactsEditor from "./ContactsEditor";
import { ChevronIcon, CloseIcon, PlusIcon } from "./icons";
import Mono from "./Mono";
import PageHead from "./PageHead";
import Panel from "./Panel";
import PossibleRepayments from "./PossibleRepayments";
import PersonActions from "./PersonActions";
import PersonForm from "./PersonForm";
import styles from "./PeoplePanel.module.css";
import RefreshBar from "./RefreshBar";
import RemindAll from "./RemindAll";
import Seg from "./Seg";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import StatRow from "./StatRow";

type View = "owing" | "history" | "splits" | "maybe";

const HINTS: Record<View, string> = {
  owing: "Tap a person for their lines. Lent adds to what they owe; paid back takes it off, interest first.",
  history: "Tap a person for their lines. Lent adds to what they owe; paid back takes it off, interest first.",
  splits: "Bills shared with others. Your part is not owed to you.",
  maybe: "Names with money both sent and received that nobody in your list goes by yet. Add puts the name in your list and links those transfers.",
};

const PERCENT_FORMAT = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const KIND_LABELS: Record<string, string> = { person: "Person", personal: "Person", platform: "Lending platform", p2p_platform: "Lending platform" };

// A whole-number percent of part in whole: 0 when there is no whole, and "<1" for a small share rather than 0.
const percent = (part: number, whole: number): number => (whole > 0 ? Math.min(100, Math.round((part / whole) * 100)) : 0);
const percentLabel = (value: number, part: number): string => (value === 0 && part > 0 ? "<1" : String(value));

// On a phone the open person is a bottom sheet; this closes it (the row is a details element).
function closeSheet(event: { currentTarget: HTMLElement }) {
  const box = event.currentTarget.closest("details");
  if (box) box.open = false;
}

// One line of a person's account: what it was, when, the amount (lent is shown as owed, paid back as taken off) and any note or remark. An unpaid bill share can be marked paid.
function ItemRow({ item, personId, onChanged }: { item: PersonItem; personId: string; onChanged: () => void }) {
  const sign = item.direction === "out" ? "−" : "+";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canPay = item.type === "bill" && !item.paid && !item.writtenOff && item.splitId !== null;
  // A line (it has an entry id) can be written off, undone or deleted; a bill share can only be written off or undone.
  const [asking, setAsking] = useState<"written_off" | "removed" | null>(null);
  // The owner's description of a line (entries only) and a reply to the person's remarks (a line or a bill share).
  const [writing, setWriting] = useState<"note" | "reply" | null>(null);
  const [text, setText] = useState("");
  const canWrite = item.entryId !== null || item.shareId !== null;

  async function send() {
    if (busy || writing === null) return;
    if (writing === "reply" && text.trim() === "") {
      setError("Write the reply first.");
      return;
    }
    setBusy(true);
    setError("");
    const result =
      writing === "note"
        ? await apiPost<EntryNoteResult>(ENDPOINTS.people.entryNote, { entryId: item.entryId, note: text })
        : await apiPost<CommentCreateResult>(ENDPOINTS.people.commentCreate, item.entryId !== null ? { entryId: item.entryId, body: text } : { shareId: item.shareId, body: text });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setWriting(null);
    setText("");
    onChanged();
  }

  const isEntry = item.entryId !== null;
  const canChange = isEntry || (item.shareId !== null && item.splitId !== null);

  async function change(status: "active" | "written_off" | "removed") {
    if (busy) return;
    setBusy(true);
    setError("");
    const body = isEntry ? { entryId: item.entryId, status } : { splitId: item.splitId, personId, status };
    const result = await apiPost<RecordStatusResult>(ENDPOINTS.people.recordsUpdate, body);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setAsking(null);
    onChanged();
  }

  async function markPaid() {
    if (busy || item.splitId === null) return;
    setBusy(true);
    setError("");
    const result = await apiPost<SharePaidResult>(ENDPOINTS.people.sharePaid, { splitId: item.splitId, personId });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onChanged();
  }

  return (
    <div className={styles.holding}>
      <div className={styles.holdingSummary}>
        <span className={styles.rowMain}>
          <b>{item.label}</b>
          <small>{[formatDay(item.on), item.detail, item.account, item.writtenOff ? "Written off" : "", item.type === "bill" ? (item.paid ? `Paid ${item.paidOn ? formatDay(item.paidOn) : ""}`.trim() : "Not paid yet") : ""].filter(Boolean).join(" · ")}</small>
          {item.note ? <small>{item.note}</small> : null}
        </span>
        <span className={styles.rowAmount}>
          <b className={item.writtenOff ? styles.muted : item.direction === "out" ? undefined : styles.up}>
            {sign} {formatMoney(item.amount)}
          </b>
        </span>
      </div>
      {canPay || canChange || canWrite ? (
        <div className={styles.lineAction}>
          {canPay ? <button type="button" className={styles.markPaid} onClick={markPaid} disabled={busy}>{busy ? "Saving…" : "Got the money"}</button> : null}
          {canChange && asking === null ? (
            <>
              {item.writtenOff ? (
                <button type="button" className={styles.markPaid} onClick={() => change("active")} disabled={busy}>Undo write-off</button>
              ) : (
                <button type="button" className={styles.markPaid} onClick={() => setAsking("written_off")} disabled={busy}>Write off</button>
              )}
              {isEntry ? <button type="button" className={styles.markPaid} onClick={() => setAsking("removed")} disabled={busy}>Delete</button> : null}
            </>
          ) : null}
          {canWrite && asking === null && writing === null ? (
            <>
              {isEntry ? <button type="button" className={styles.markPaid} onClick={() => { setWriting("note"); setText(item.note ?? ""); }} disabled={busy}>{item.note ? "Edit description" : "Add description"}</button> : null}
              <button type="button" className={styles.markPaid} onClick={() => { setWriting("reply"); setText(""); }} disabled={busy}>Reply</button>
            </>
          ) : null}
          {writing !== null ? (
            <span className={styles.writeLine}>
              <input className={styles.writeInput} type="text" maxLength={writing === "note" ? 200 : 300} autoComplete="off" value={text} onChange={(event) => setText(event.target.value)}
                placeholder={writing === "note" ? "What this line is for" : "Your reply to them"} aria-label={writing === "note" ? "Description" : "Reply"} />
              <button type="button" className={styles.cancelButton} onClick={() => { setWriting(null); setText(""); setError(""); }} disabled={busy}>Cancel</button>
              <button type="button" className={styles.markPaid} onClick={send} disabled={busy}>{busy ? "Saving…" : writing === "note" ? "Save" : "Send"}</button>
            </span>
          ) : null}
          {asking !== null ? (
            <span className={styles.confirmLine}>
              <span>{asking === "removed" ? "Delete this line? It stops counting, and its transfer can be linked again." : "Write this off? It stays listed but stops counting."}</span>
              <button type="button" className={styles.cancelButton} onClick={() => setAsking(null)} disabled={busy}>Cancel</button>
              <button type="button" className={styles.dangerButton} onClick={() => change(asking)} disabled={busy}>{busy ? "Saving…" : asking === "removed" ? "Delete" : "Write off"}</button>
            </span>
          ) : null}
          {error ? <span className={styles.rowError} role="alert">{error}</span> : null}
        </div>
      ) : null}
      {item.comments.map((comment) => (
        <p key={comment.id} className={styles.remark}>
          <b>{comment.author === "owner" ? "You" : "They"}:</b> {comment.body}
        </p>
      ))}
    </div>
  );
}

// A person with what they owe; tapping opens their figures, every line, round-offs and other names.
function PersonCard({ person, owedTotal, others, emailReminders, smsReady, onChanged }: { person: Person; owedTotal: number; others: Person[]; emailReminders: boolean; smsReady: boolean; onChanged: () => void }) {
  const share = percent(person.owed, owedTotal);
  const back = percent(person.repaid, person.lent);
  const rate = person.annualRate === null ? null : person.annualRate * 100;
  const meta: Array<[string, string]> = [
    ["Lent", formatMoney(person.lent)],
    ["Paid back", formatMoney(person.repaid)],
  ];
  if (person.interest > 0) meta.push(["Interest so far", formatMoney(person.interest)]);
  if (rate !== null) meta.push(["Interest rate", `${PERCENT_FORMAT.format(rate)} % a year`]);
  if (person.dueOn) meta.push(["Due", formatDay(person.dueOn)]);
  if (person.overpaid > 0) meta.push(["Paid back too much", formatMoney(person.overpaid)]);
  if (person.writtenOff > 0) meta.push(["Written off", formatMoney(person.writtenOff)]);
  if (person.lastMovement) meta.push(["Last movement", formatDay(person.lastMovement)]);
  if (person.aliases.length > 0) meta.push(["Also known as", person.aliases.join(", ")]);
  if (person.unlinkedCount > 0) meta.push(["Transfers not linked yet", String(person.unlinkedCount)]);
  const sub = [KIND_LABELS[person.kind] ?? person.kind, person.dueOn ? `due ${formatDay(person.dueOn)}` : "", person.unpaidShares > 0 ? `${person.unpaidShares} unpaid ${person.unpaidShares === 1 ? "share" : "shares"}` : ""]
    .filter(Boolean)
    .join(" · ");
  const box = useRef<HTMLDetailsElement>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  // Below 800px an open person is a bottom sheet, so the phone's back closes it.
  useBackClose(sheetOpen, () => { if (box.current) box.current.open = false; });
  return (
    <details ref={box} className={styles.group} onToggle={(event) => setSheetOpen(event.currentTarget.open && window.matchMedia("(max-width: 799px)").matches)}>
      <summary className={styles.groupSummary}>
        <Mono name={person.name} person />
        <span className={styles.rowMain}>
          <b>
            {person.name}
            {person.overdue ? <span className={styles.badge}>Overdue</span> : null}
          </b>
          <small>{sub}</small>
        </span>
        <span className={styles.rowAmount}>
          <b className={person.owed > 0 ? undefined : styles.muted}>{formatMoney(person.owed)}</b>
          <small className={styles.muted}>{person.owed > 0 ? "owes you" : person.status === "open" ? "settled" : person.status}</small>
        </span>
        <span className={styles.chevron} aria-hidden="true">
          <ChevronIcon />
        </span>
        {person.owed > 0 ? (
          <span className={`${styles.meter} ${styles.shareMeter}`}>
            <span className={styles.track} aria-hidden="true"><i style={{ width: `${share}%` }} /></span>
            <small>{percentLabel(share, person.owed)}% of what you are owed</small>
          </span>
        ) : null}
        {person.lent > 0 ? (
          <span className={`${styles.meter} ${styles.backMeter}`}>
            <span className={styles.track} aria-hidden="true"><i style={{ width: `${back}%` }} /></span>
            <small>{percentLabel(back, person.repaid)}% paid back</small>
          </span>
        ) : null}
      </summary>
      <button type="button" className={styles.backdrop} aria-label="Close" tabIndex={-1} onClick={closeSheet} />
      <div className={styles.person}>
        <div className={styles.sheetHead}>
          <span className={styles.grab} aria-hidden="true" />
          <span className={styles.rowMain}>
            <b>{person.name}</b>
            <small>{formatMoney(person.owed)} {person.owed > 0 ? "owes you" : ""}</small>
          </span>
          <button type="button" className={styles.close} aria-label="Close" onClick={closeSheet}><CloseIcon /></button>
        </div>
        <dl className={styles.meta}>
          {meta.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <PersonActions person={person} others={others} emailReminders={emailReminders} smsReady={smsReady} onChanged={onChanged} />
        {person.note ? <p className={styles.remark}>{person.note}</p> : null}
        {person.items.length > 0 ? (
          <>
            <p className={styles.sectionTitle}>Lines</p>
            {person.items.map((item) => (
              <ItemRow key={item.entryId ?? item.shareId ?? `${item.on}-${item.label}`} item={item} personId={person.id} onChanged={onChanged} />
            ))}
          </>
        ) : (
          <p className={styles.sub}>Nothing recorded for this person.</p>
        )}
        {person.rollups.map((roll) => (
          <div key={roll.id}>
            <p className={styles.sectionTitle}>Closed on {formatDay(roll.on)}</p>
            <p className={styles.sub}>
              {roll.closedItems} {roll.closedItems === 1 ? "line" : "lines"} closed into {formatMoney(roll.newAmount)} (owed {formatMoney(roll.totalOwed)}, already back {formatMoney(roll.alreadyBack)}).
              {roll.note ? ` ${roll.note}` : ""}
            </p>
          </div>
        ))}
      </div>
    </details>
  );
}

function SplitCard({ split }: { split: BillSplit }) {
  return (
    <details className={styles.group}>
      <summary className={styles.groupSummary}>
        <span className={styles.rowMain}>
          <b>{split.title}</b>
          <small>
            {formatDay(split.on)} · {split.mode === "equal" ? "equal split" : "set amounts"} · {split.shares.length} {split.shares.length === 1 ? "share" : "shares"}
          </small>
        </span>
        <span className={styles.rowAmount}>
          <b>{formatMoney(split.total)}</b>
          <small className={styles.muted}>others owe {formatMoney(split.othersOwe)}</small>
        </span>
        <span className={styles.chevron} aria-hidden="true">
          <ChevronIcon />
        </span>
      </summary>
      <div className={styles.person}>
        {split.tax > 0 ? <p className={styles.sub}>GST {formatMoney(split.tax)} is shared in proportion to each part.</p> : null}
        {split.shares.map((share) => (
          <div key={`${share.personId ?? "me"}`} className={styles.plain}>
            <span>
              {share.name}
              <small>{share.tax > 0 ? `${formatMoney(share.base)} + ${formatMoney(share.tax)} GST` : "No GST"}</small>
            </span>
            <span>
              <b>{formatMoney(share.amount)}</b>
              <small className={share.paid ? styles.up : styles.muted}>{share.personId === null ? "Your part" : share.paid ? "Paid" : "Not paid yet"}</small>
            </span>
          </div>
        ))}
      </div>
    </details>
  );
}

// A person says they paid. Decline marks it declined. Accept adds the amount as paid back in cash (you may change the amount and the day first); it never changes a bank account.
function RequestRow({ request, onChanged }: { request: LendRequest; onChanged: () => void }) {
  const [asking, setAsking] = useState(false);
  const [amount, setAmount] = useState(String(request.amount));
  const [on, setOn] = useState(request.paidOn.slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function decide(decision: "accept" | "decline") {
    if (busy) return;
    if (decision === "accept" && !(Number(amount) > 0)) {
      setError("Enter an amount of more than 0.");
      return;
    }
    setBusy(true);
    setError("");
    const result = await apiPost<RequestDecideResult>(ENDPOINTS.people.requestDecide, {
      requestId: request.id,
      decision,
      amount: decision === "accept" ? Number(amount) : undefined,
      paidOn: decision === "accept" ? on : undefined,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onChanged();
  }

  return (
    <div className={styles.plain} style={{ flexWrap: "wrap" }}>
      <span>
        {request.name}
        <small>{[`paid on ${formatDay(request.paidOn)}`, request.method, request.note].filter(Boolean).join(" · ")}</small>
      </span>
      <b>{formatMoney(request.amount)}</b>
      {asking ? (
        <div className={styles.requestForm}>
          <label className={styles.requestField}>
            <span>Amount (₹)</span>
            <input className={styles.writeInput} type="text" inputMode="decimal" autoComplete="off" value={amount} onChange={(event) => setAmount(event.target.value.replace(/[^\d.]/g, ""))} />
          </label>
          <label className={styles.requestField}>
            <span>Paid on</span>
            <input className={styles.writeInput} type="date" value={on} onChange={(event) => setOn(event.target.value)} />
          </label>
          <p className={styles.requestNote}>Adds {Number(amount) > 0 ? formatMoney(Number(amount)) : "the amount"} as paid back, in cash. No bank account changes.</p>
          <div className={styles.confirmButtons}>
            <button type="button" className={styles.cancelButton} onClick={() => setAsking(false)} disabled={busy}>Cancel</button>
            <button type="button" className={styles.addButton} onClick={() => decide("accept")} disabled={busy}>{busy ? "Saving…" : "Confirm accept"}</button>
          </div>
        </div>
      ) : (
        <div className={styles.requestActions}>
          <button type="button" className={styles.cancelButton} onClick={() => decide("decline")} disabled={busy}>Decline</button>
          <button type="button" className={styles.addButton} onClick={() => setAsking(true)} disabled={busy}>Accept</button>
        </div>
      )}
      {error ? <p className={styles.rowError} role="alert">{error}</p> : null}
    </div>
  );
}

// A name that may belong in the list: who, how many transfers and when, what was sent and received, and Add. Add asks once, then adds the person and links those transfers (sent is lent, received is paid back).
function SuggestionRow({ suggestion, onChanged }: { suggestion: Suggestion; onChanged: () => void }) {
  const count = suggestion.transactions.length;
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function add() {
    if (busy) return;
    setBusy(true);
    setError("");
    const result = await apiPost<PersonEntryResult>(ENDPOINTS.people.entryCreate, { name: suggestion.person, transactionIds: suggestion.transactions.map((transfer) => transfer.id) });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setAsking(false);
    onChanged();
  }

  return (
    <div className={styles.suggest}>
      <Mono name={suggestion.person} person />
      <span className={styles.rowMain}>
        <b>
          {suggestion.person}
          {suggestion.p2p ? <span className={styles.tag}>Lending platform</span> : null}
        </b>
        <small>{count} {count === 1 ? "transfer" : "transfers"} · {formatDay(suggestion.firstDay)} to {formatDay(suggestion.lastDay)}</small>
        <small>sent {formatMoney(suggestion.sent)} · received {formatMoney(suggestion.received)}</small>
      </span>
      <span className={styles.rowAmount}>
        <b>{formatMoney(suggestion.sent - suggestion.received)}</b>
        <small className={styles.muted}>sent minus received</small>
      </span>
      {asking ? (
        <div className={styles.confirm}>
          <p>Add {suggestion.person} and link {count} {count === 1 ? "transfer" : "transfers"}: {formatMoney(suggestion.sent)} sent counts as lent, {formatMoney(suggestion.received)} received as paid back.</p>
          <div className={styles.confirmButtons}>
            <button type="button" className={styles.cancelButton} onClick={() => setAsking(false)} disabled={busy}>Cancel</button>
            <button type="button" className={styles.addButton} onClick={add} disabled={busy}>{busy ? "Adding…" : "Confirm add"}</button>
          </div>
        </div>
      ) : (
        <button type="button" className={styles.addButton} onClick={() => setAsking(true)}>Add</button>
      )}
      {error ? <p className={styles.rowError} role="alert">{error}</p> : null}
    </div>
  );
}

// Money lent and split bills: who owes what (with interest where a rate is set), the split bills, "I've paid" requests and transfers that may belong to someone.  Lent, paid back, mark paid, round off and Add (from a suggestion) are done here; the other actions come next.
export default function PeoplePanel() {
  const { data, loading, error, reload } = useApi<PeopleOverview>(ENDPOINTS.people.list);
  const [view, setView] = useState<View>("owing");
  const [adding, setAdding] = useState(false);
  const [reminding, setReminding] = useState(false);
  const [contacts, setContacts] = useState(false);

  if (loading && !data) return <StateMessage kind="loading" text="Loading your people…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "People could not be loaded."} onRetry={reload} />;

  const shown = data.people.filter((person) => !person.hidden);
  const owing = shown.filter((person) => !person.history);
  const history = shown.filter((person) => person.history);
  // Owing is ranked: the person who owes the most comes first.
  const list = view === "owing" ? [...owing].sort((a, b) => b.owed - a.owed) : history;
  const backShare = percent(data.totals.repaid, data.totals.lent);
  const tabs: Array<{ key: View; label: string; count: number }> = [
    { key: "owing", label: "Owing", count: owing.length },
    { key: "history", label: "History", count: history.length },
    { key: "splits", label: "Split bills", count: data.splits.length },
    { key: "maybe", label: "Maybe add", count: data.suggestions.length },
  ];

  return (
    <Stack>
      <PageHead title="People" sub="Money you lent and bills you shared. It is not part of your net worth.">
        <Button onClick={() => setContacts(!contacts)} aria-pressed={contacts}>{contacts ? "Close contacts" : "Contacts"}</Button>
        <Button onClick={() => setReminding(!reminding)} aria-pressed={reminding}>{reminding ? "Close reminders" : "Remind"}</Button>
        <Button look="primary" onClick={() => setAdding(!adding)} aria-expanded={adding}>{adding ? "Close" : <><PlusIcon />Add person</>}</Button>
      </PageHead>
      <StatRow items={[
        { label: "Owed to you", value: formatWhole(data.totals.owed), sub: [`${data.totals.people} ${data.totals.people === 1 ? "person" : "people"}`, data.totals.overdue > 0 ? `${data.totals.overdue} overdue` : "", data.totals.hidden > 0 ? `${data.totals.hidden} hidden` : ""].filter(Boolean).join(" · ") },
        { label: "Lent in all", value: formatWhole(data.totals.lent), sub: "Since you started" },
        { label: "Paid back", value: formatWhole(data.totals.repaid), sub: data.totals.lent > 0 ? `${percentLabel(backShare, data.totals.repaid)}% of what you lent` : undefined, tone: data.totals.repaid > 0 ? "pos" : undefined },
        { label: "Split bills", value: String(data.totals.splits), sub: "Shared with others" },
      ]} />
      <RefreshBar fetchedAt={data.fetchedAt} stale={data.stale} endpoint={ENDPOINTS.people.refresh} reload={reload} />

      <PossibleRepayments items={data.possibleRepayments ?? []} onChanged={reload} />

      {data.requests.length > 0 ? (
        <Panel title="I've paid" hint="People who say they paid you back.">
          {data.requests.map((request) => (
            <RequestRow key={request.id} request={request} onChanged={reload} />
          ))}
        </Panel>
      ) : null}

      <Panel title="People" hint={HINTS[view]}>
        {contacts ? <ContactsEditor people={shown} onChanged={reload} /> : null}
        {reminding ? <RemindAll people={shown} emailReminders={data.emailReminders === true} onChanged={reload} /> : null}
        {adding ? <PersonForm onSaved={() => { setAdding(false); reload(); }} onCancel={() => setAdding(false)} /> : null}
        <div className={styles.views}><Seg label="Show" look="pills" options={tabs} value={view} onChange={setView} /></div>
        {view === "splits" ? (
          data.splits.length === 0 ? (
            <StateMessage kind="empty" text="No split bills yet." />
          ) : (
            <div className={styles.groups}>
              {data.splits.map((split) => (
                <SplitCard key={split.id} split={split} />
              ))}
            </div>
          )
        ) : null}
        {view === "maybe" ? (
          data.suggestions.length === 0 ? (
            <StateMessage kind="empty" text="No names to add right now." />
          ) : (
            <div className={styles.groups}>
              {data.suggestions.map((suggestion) => (
                <SuggestionRow key={suggestion.key} suggestion={suggestion} onChanged={reload} />
              ))}
            </div>
          )
        ) : null}
        {view === "owing" || view === "history" ? (
          list.length === 0 ? (
            <StateMessage kind="empty" text={view === "owing" ? "Nobody owes you anything right now." : "No settled people yet."} />
          ) : (
            <div className={styles.groups}>
              {list.map((person) => (
                <PersonCard key={person.id} person={person} owedTotal={data.totals.owed} others={data.people.filter((other) => other.id !== person.id)} emailReminders={data.emailReminders === true} smsReady={data.smsReady === true} onChanged={reload} />
              ))}
            </div>
          )
        ) : null}
      </Panel>
    </Stack>
  );
}
