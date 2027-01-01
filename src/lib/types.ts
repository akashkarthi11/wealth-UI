export interface ApiResponse<T> {
  data: T | null;
  status: number;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface User {
  id: string;
  email: string;
  role: "admin" | "user";
  // null means every menu
  menus: string[] | null;
  // Profile details (My profile); null when not set. dateFormat is short, numeric or iso; homeScreen is a menu key.
  displayName?: string | null;
  mobile?: string | null;
  dateFormat?: "short" | "numeric" | "iso" | null;
  homeScreen?: string | null;
  // The user's own UPI ID, used for the payment link on a lend; null when not set.
  upiId?: string | null;
}

export interface LoginResponse {
  token: string;
  expiresIn: number;
  user: User;
}

// Result of our /api/health route: the BFF health API (bff, bss, db, redis) as seen from the server.
export interface HealthReport {
  configured: boolean;
  reachable: boolean;
  status: string | null;
  bss: string | null;
  db: string | null;
  redis: string | null;
}

// Admin module (BFF admin/…, DTOs in wealth-common).
export interface MenuItem {
  key: string;
  label: string;
  group: string;
  // The menu this entry is a submenu of (null for a top-level menu), and whether its page exists yet.
  parentKey: string | null;
  active: boolean;
  // Only the admin has it: shown, but a role cannot be given it.
  adminOnly: boolean;
}

export interface RoleInfo {
  role: string;
  label: string;
  users: number;
  locked: boolean;
  menus: string[];
}

export interface RolesOverview {
  menus: MenuItem[];
  roles: RoleInfo[];
}

export interface RoleMenusSaved {
  role: string;
  menus: string[];
}

export interface RecordItem {
  id: string;
  sourceKey: string;
  sourceName: string;
  // YYYY-MM-DD
  snapshotDate: string;
  // JSON text; not in the list, read when a record is opened
  payload?: string;
  createdAt: string | null;
}

// Accounts module (BFF accounts/…, DTOs in wealth-common). Money is a number in the account's currency.
export type BalanceStatus = "verified" | "reported" | "estimated" | "stale" | "unknown" | "pending_reconciliation";

export interface Account {
  id: string;
  accountKey: string;
  bankName: string;
  accountName: string;
  subtypeCode: string;
  // CASA, INVESTMENT or LIABILITY
  category: string | null;
  maskedIdentifier: string | null;
  currency: string;
  status: string;
  balance: number | null;
  balanceAsOf: string | null;
  balanceStatus: BalanceStatus | null;
  fdPrincipal: number | null;
  fdBookedOn: string | null;
  fdMaturityOn: string | null;
  fdPayout: string | null;
  fdCompounding: string | null;
  // A card or loan: the bill day and the payment due day the owner set (1 to 31) and the next date of each (YYYY-MM-DD)
  billDay: number | null;
  dueDay: number | null;
  nextBillOn: string | null;
  nextDueOn: string | null;
  // A credit card: the limit, the last bill and what was spent since it, and when they were set
  creditLimit: number | null;
  billedAmount: number | null;
  unbilledAmount: number | null;
  cardAmountsAsOf: string | null;
  cardAmountsRolled?: boolean;
  combinedCardId?: string | null;
}

export interface AccountTotals {
  casa: number;
  investment: number;
  liability: number;
  netWorth: number;
  // What the credit cards are billed and not yet billed (from the amounts the owner set)
  billed?: number;
  unbilled?: number;
}

// One active holding (BFF investments/list). Money fields are in the instrument's currency; gain is null when there is no price or two currencies would be mixed.
export interface Holding {
  accountId: string;
  bankName: string;
  accountName: string;
  instrumentId: string;
  symbol: string;
  name: string;
  assetClass: string;
  unit: string;
  currency: string;
  priceSourceSymbol: string | null;
  // What the broker reports besides the quantity; null until the next fetch fills it.
  isin: string | null;
  exchange: string | null;
  product: string | null;
  t1Quantity: number | null;
  collateralQuantity: number | null;
  haircut: number | null;
  brokerClose: number | null;
  brokerPnl: number | null;
  brokerPnlPercent: number | null;
  quantity: number;
  investedValue: number | null;
  averagePrice: number | null;
  price: number | null;
  priceAsOf: string | null;
  priceSource: string | null;
  currentValue: number | null;
  gain: number | null;
  gainPercent: number | null;
  holdingAsOf: string | null;
  status: string;
  // The newest finished Stock Advisor decision for the stock and when it ran; null when never run.
  advisorDecision: string | null;
  advisorAt: string | null;
}

// Totals are in rupees over the priced rupee holdings.
export interface Investments {
  invested: number;
  currentValue: number;
  gain: number;
  gainPercent: number | null;
  holdingCount: number;
  unpricedCount: number;
  // The cash in the broker account as the broker last reported it (an estimate; it may include margin), and when. Not in the value above or in net worth. Null when none.
  cash: number | null;
  cashAsOf: string | null;
  // The same cash, one row per broker account; missing in a copy saved before it existed.
  brokerCash?: { accountId: string; broker: string; amount: number; asOf: string | null }[] | null;
  holdings: Holding[];
  fetchedAt: string | null;
  stale: boolean;
}

// What a bond pays and when (BondTermsDto). Dates are YYYY-MM-DD; couponPercent is the yearly rate in percent.
export interface BondTerms {
  isin: string | null;
  issuer: string | null;
  faceValue: number | null;
  couponPercent: number | null;
  couponType: string | null;
  payoutFrequency: string | null;
  // The day of the month the interest is paid (1 to 31); null: counted back from the maturity date.
  payoutDay: number | null;
  dayCount: string | null;
  issueDate: string | null;
  maturityDate: string | null;
  repayment: string | null;
  // The principal repaid in parts (BondPartDto): the day and the percent of the face value. Empty when repaid at maturity.
  parts: Array<{ dueOn: string; percent: number }>;
  secured: boolean | null;
  seniority: string | null;
  rating: string | null;
  ratingAgency: string | null;
  sourceUrls: string[];
  confirmedAt: string | null;
}

// One payout date of a bond holding; amounts are before tax. id is null in a preview.
export interface BondPayout {
  id: string | null;
  dueOn: string;
  kind: string;
  expectedAmount: number;
  status: string;
  receivedAmount: number | null;
  tdsAmount: number | null;
  receivedOn: string | null;
}

// A bond holding with its terms and payout calendar. terms is null until entered; saved is false for a preview or a refused save, whose problems say why.
export interface Bond {
  accountId: string | null;
  instrumentId: string | null;
  name: string | null;
  symbol: string | null;
  quantity: number | null;
  boughtOn: string | null;
  terms: BondTerms | null;
  payouts: BondPayout[];
  nextPayoutOn: string | null;
  nextPayoutAmount: number | null;
  saved: boolean;
  problems: string[];
}

export interface BondList {
  bonds: Bond[];
}

// What a web lookup found about a bond: the terms most pages agree on, what only one page says, where pages differ, and the pages.
export interface BondLookup {
  found: boolean;
  note: string | null;
  terms: BondTerms | null;
  unconfirmed: string[];
  disagreements: string[];
  sources: Array<{ url: string; title: string; terms: BondTerms | null }>;
}

export interface Bank {
  name: string;
  totals: AccountTotals;
  accounts: Account[];
}

export interface AccountsOverview {
  totals: AccountTotals;
  banks: Bank[];
  // Accounts valued by their holdings (demat, funds, digital gold ...): not banks.
  investmentAccounts: Account[];
  // Closed accounts: shown greyed on Banks, not in any total.
  closedAccounts?: Account[];
  // When the totals were read from the database (the server caches them briefly) and whether a refresh is on its way.
  fetchedAt: string | null;
  stale: boolean;
}

export interface AccountBalance {
  asOf: string;
  balance: number;
  status: BalanceStatus;
  note: string | null;
  enteredBy: string | null;
}

export interface SplitMove {
  occurredAt: string;
  amount: number;
  transactionId: string | null;
  note: string | null;
}

export interface AccountSplit {
  id: string;
  splitKey: string;
  name: string;
  kind: string | null;
  goalAmount: number | null;
  purpose: string | null;
  estimatedBalance: number | null;
  balanceStatus: BalanceStatus | null;
  balanceAsOf: string | null;
  moves: SplitMove[];
}

export interface AccountDetail {
  account: Account;
  balances: AccountBalance[];
  splits: AccountSplit[];
}

// Settings > Environment: one address (BFF admin/connections and admin/environment, and our own /api/connections/bff/… for the UI to BFF address).
export interface ConnectionInfo {
  url: string;
  defaultUrl: string;
  customised: boolean;
  // OFF: an admin switched the service to Inactive, so the BSS does not use it (Redis and Kafka only).
  status: "UP" | "DOWN" | "NOT_CONFIGURED" | "OFF";
  // Only for the data services (Redis, Kafka, Postgres): the user it signs in as, and whether a password is set. The password is never returned.
  username?: string;
  passwordSet?: boolean;
  // The Active / Inactive switch (Redis and Kafka): false when switched off.
  enabled?: boolean;
  // Kafka only: after this many seconds a cached read counts as stale and is refreshed (5 to 60).
  refreshSeconds?: number;
  // The Postgres standby answer only: the second standby (blank secondUrl when there is none).
  secondUrl?: string;
  secondUsername?: string;
  secondStatus?: "UP" | "DOWN" | "NOT_CONFIGURED" | "OFF";
  secondServing?: boolean;
  secondEnabled?: boolean;
}

// Settings > Environment > Sign-up access code. status: the admin's saved code, closed (nobody can sign up), or the server's deployed key. The code is never returned.
export interface SignupCodeInfo {
  status: "saved" | "closed" | "deployed";
  customised: boolean;
  // True when sign-up has a code to match (a saved one, or a deployed key that is not empty).
  passwordSet: boolean;
}

// The navigation (BFF menus/list, built from the table wealth_menus): the entries the signed-in user may see.
export interface NavMenu {
  key: string;
  label: string;
  route: string;
  group: string;
  children: NavMenu[];
}

// A user and their role, for the admin's Users screen (BFF admin/users/list).
export interface UserAccess {
  id: string;
  email: string;
  role: string;
  // false when the admin deactivated the user: they cannot sign in. An older server leaves it out, which means active.
  active?: boolean;
}

// What removing a user deleted (BFF admin/users/remove).
export interface UserRemoved {
  email: string;
  tables: number;
  rows: number;
}

// API usage (BFF advisor/api-usage/list): one row per API (internal) or per outside call (external). success: 2xx answers or calls that worked;
// clientErrors: 4xx answers (internal only); failures: 5xx answers or outside calls that failed; averageMs: total time divided by calls.
export interface ApiUsageRow {
  name: string;
  calls: number;
  success: number;
  clientErrors: number;
  failures: number;
  averageMs: number;
}

// One user with website calls in the period, for the user choice. email is empty when the user no longer exists.
export interface ApiUsageUser {
  userId: string;
  email: string;
  calls: number;
  me: boolean;
}

export interface ApiUsage {
  days: number;
  // The user the counts are narrowed to; empty for all users. users lists everyone with usage, whatever is chosen.
  userId: string;
  users: ApiUsageUser[];
  // When this BSS last saved the counts to the database; null until the first save after it started.
  savedAt: string | null;
  // Our own APIs: what the website calls (bff) and what the BFF calls (bss).
  bff: ApiUsageRow[];
  bss: ApiUsageRow[];
  // The outside APIs we call; a call made by a scheduled job is a separate row ending "(job <name>)".
  external: ApiUsageRow[];
  // The scheduled jobs: calls = runs, success = worked, failures = failed.
  jobs: ApiUsageRow[];
}

// One line of the connections overview (Data quality > Connections): a service in the main table, a key in the common table, or a user's own connection. The key itself is never
// returned: only whether one is set and its last characters. userEmail is set only on user rows.
export interface ConnectionOverviewRow {
  provider: string;
  label: string;
  scope: "shared" | "user";
  enabled: boolean;
  keySet: boolean;
  keyHint: string | null;
  status: "ok" | "failed" | null;
  checkedAt: string | null;
  updatedAt: string | null;
  userEmail: string | null;
}

// All connection data in three parts: the API settings (main), the one key for everyone (common; empty unless admin) and the user connections (all users for an admin, the caller's own otherwise).
export interface ConnectionsOverview {
  admin: boolean;
  main: ConnectionOverviewRow[];
  common: ConnectionOverviewRow[];
  user: ConnectionOverviewRow[];
}

// A third-party service (BFF admin/connections/…). The key itself is never returned: only whether one is set and its last characters.
export interface Provider {
  provider: string;
  label: string;
  baseUrl: string;
  enabled: boolean;
  priority: number;
  keySet: boolean;
  keyHint: string | null;
  // The result of the last Test connection; null when never tested or changed since.
  status: "ok" | "failed" | null;
  checkedAt: string | null;
  // Angel One: the names of the login values that are saved (never the values), the daily fetch switch and the last fetch.
  extraSet: string[] | null;
  autoFetch: boolean;
  lastFetchAt: string | null;
  lastFetchNote: string | null;
}

// The signed-in user's Gmail connection (BFF gmail/…). The tokens and the Google client secret are never returned; the email is masked.
export interface GmailStatus {
  // The Google client id and secret are saved and the service is on, so a user can connect.
  appConfigured: boolean;
  // How far back (days) and how many mails a read looks at, set in Connections > Common; null until the Google client is set up.
  // The start of the saved Google client id followed by dots (admin only); never the whole id or the secret.
  clientIdMasked?: string | null;
  statementDays?: number | null;
  statementMax?: number | null;
  alertDays?: number | null;
  connected: boolean;
  email: string | null;
  // The result of the last read or test; null when never checked.
  status: "ok" | "failed" | null;
  checkedAt: string | null;
  // The PAN and date of birth (the statement passwords) are saved. Never the values.
  statementPasswordsSet: boolean;
  // Which of the two is saved (never the values).
  panSaved: boolean;
  // What the last read found, kept for next time (for reference; not added to any balance), with when it was read. Empty before the first read.
  // Bank mails the last alert read did not turn into a transaction (subject lines).
  lastUnread?: string[];
  lastBalances: string[];
  lastBalancesAt: string | null;
  lastFigures: string[];
  lastFiguresAt: string | null;
  lastStatementsOpened: number;
  lastStatementsLocked: number;
  dobSaved: boolean;
  nameSaved?: boolean;
  // The labels of the extra statement passwords the user added (never the passwords).
  extraLabels?: string[];
  // Every connected mailbox (a user can connect several, up to maxMailboxes). connected, email, status and checkedAt above describe the first one.
  mailboxes: GmailMailbox[];
  maxMailboxes: number;
  // The timed read of bank alerts and statements: the user's switch and interval, the intervals an admin allows, and false when an admin switched the job off.
  autoFetch: boolean;
  intervalMinutes: number;
  intervalOptions: number[];
  // The same for the statements read; intervalMinutes and intervalOptions are the bank alerts read.
  statementIntervalMinutes: number;
  statementIntervalOptions: number[];
  jobOn: boolean;
}

// The daily stock evidence job an admin keeps in Settings > Environment: on or off and the start time each weekday (IST, between 16:00 and 23:59). lastRunAt (ISO time) and lastNote say how the
// last run ended (empty before the first run since the BSS started). customised: differs from the deployed settings.
export interface EvidenceJobSettings {
  enabled: boolean;
  runHour: number;
  runMinute: number;
  customised: boolean;
  lastRunAt: string | null;
  lastNote: string | null;
}

// The nightly interest job an admin keeps in Settings > Environment: on or off and the start time each day (IST, any time of the day). lastRunAt and lastNote say how the last run ended.
export interface AllJobsSwitch {
  enabled: boolean;
}

export interface InterestJobSettings {
  enabled: boolean;
  runHour: number;
  runMinute: number;
  customised: boolean;
  lastRunAt: string | null;
  lastNote: string | null;
}

export interface DatabaseCopyJobSettings {
  enabled: boolean;
  cron: string;
  // Which standby the copy goes into: the first, the second or both.
  target: "standby" | "second" | "both";
  customised: boolean;
}

// The news research job an admin keeps in Settings > Environment: on or off and how often it runs (1 to 24 hours). lastRunAt and lastNote say how the last run ended.
export interface ResearchJobSettings {
  enabled: boolean;
  intervalHours: number;
  customised: boolean;
  lastRunAt: string | null;
  lastNote: string | null;
}

// AI Discover's daily debate cap, kept in Settings > Environment: at most this many debates a day (1 to 50).
export interface DiscoveryJobSettings {
  maxDebatesPerDay: number;
  customised: boolean;
}

// AI Discover 2's shortlist size: how many shares the scan researches, the range allowed and the deployed default.
export interface Discover2Settings {
  shortlistSize: number;
  minShortlistSize: number;
  maxShortlistSize: number;
  defaultShortlistSize: number;
  customised: boolean;
}

// One connected Gmail mailbox: its number (1 to 5), the masked address and the result of its last read or test. Never a token.
export interface GmailMailbox {
  slot: number;
  email: string | null;
  status: "ok" | "failed" | null;
  checkedAt: string | null;
}

// The Gmail timed read settings an admin keeps in Settings > Environment: on or off, the default interval and the intervals a user may pick. customised: differs from the deployed settings.
export interface GmailJobSettings {
  enabled: boolean;
  defaultMinutes: number;
  minutes: number[];
  // The same for the statements read; defaultMinutes and minutes are the bank alerts read.
  statementDefaultMinutes: number;
  statementMinutes: number[];
  customised: boolean;
}

// What one read of the statement mails did. figures are labelled amounts read from the opened PDFs (for example "slice Oct 2026: Closing Balance ₹40,000.00"): shown only, never saved.
// The caller's own saved statement passwords, returned only when they tap reveal (never part of the status). An empty text means that value is not saved.
export interface GmailStatementSecrets {
  pan: string;
  dob: string;
  name4: string;
  // The extra passwords the user added, label to password.
  extras?: Record<string, string>;
}

export interface GmailStatementResult {
  // The statements that stayed locked, by file name.
  lockedNames: string[];
  // How many statements with no known row layout were read by the AI provider, with personal details hidden before sending.
  aiStatements?: number;
  // Statement mails Gmail would not give this time; the rest were read, and reading again picks these up.
  failed?: number;
  read: number;
  opened: number;
  locked: number;
  // The transaction rows read from the opened statements: stored as transactions, matched one already there, sent to the Data quality screen, or read before. Every row is one of these.
  stored?: number;
  matched?: number;
  review?: number;
  repeated?: number;
  // The transaction rows read in this read. They wait for the user's Accept on the statement; nothing is saved as a transaction until then.
  rows?: number;
  figures: string[] | null;
}

// What accepting a statement did: rows saved as new transactions, rows that matched a transaction already there, rows sent to the Data quality review, and rows accepted before.
// One transaction row read from a statement (BFF gmail/statement-rows): day is YYYY-MM-DD, amount is always positive, debit says it went out and sure is false when the reader was not certain of it.
export interface StatementRow {
  day: string;
  time: string | null;
  description: string;
  amount: number;
  debit: boolean;
  sure: boolean;
}

export interface BankImportResult {
  stored: number;
  same: number;
  review: number;
  repeated: number;
  // Rows saved earlier without an account that now have one.
  mapped?: number;
  // Rows that were already stored (the same payment) and gave the stored one a detail it lacked: the account, the exact time or the description.
  filled?: number;
}

// One statement read from Gmail, as kept: where it came from, when it was read, and its figures as label to value. Each bank has different labels, so the table builds its columns from them.
export interface GmailStatementRow {
  // So the table can offer Accept: the statement's id, how many transaction rows it kept, and when they were accepted (null = not yet).
  id: string;
  rowCount: number;
  acceptedAt: string | null;
  source: string;
  receivedAt: string | null;
  readAt: string | null;
  figures: Record<string, string>;
}

// One statement received in Gmail or uploaded. status: opened, locked (the saved passwords did not open it) or failed; origin: gmail or upload. figures are empty when it did not open.
export interface StatementHistoryRow {
  id: string;
  name: string;
  fileName: string | null;
  origin: "gmail" | "upload";
  status: "opened" | "locked" | "failed";
  receivedAt: string | null;
  readAt: string | null;
  figures: Record<string, string>;
  // The transaction rows read from the statement, and when the user accepted them (null = not accepted yet).
  rowCount?: number;
  acceptedAt?: string | null;
}

// A statement PDF fetched from Gmail for the user to save: the file name and the file as base64.
export interface StatementFile {
  fileName: string;
  data: string;
}

// The Angel One timed fetch settings an admin keeps in Settings > Environment: on or off, the default interval, the intervals a user may pick, and the holiday guard
// (identical holdings in holidayRuns runs over holidayMinutes minutes pause a user for the day). customised: differs from the deployed settings.
export interface JobSettings {
  enabled: boolean;
  defaultMinutes: number;
  minutes: number[];
  holidayRuns: number;
  holidayMinutes: number;
  customised: boolean;
}

// The one call for all holdings: how the fetch of each broker ended, and every holding after it.
export interface BrokerFetchRow {
  provider: string;
  state: "done" | "failed" | "sign_in_needed" | "not_connected" | "running";
  note: string | null;
}
export interface BrokerFetchAll {
  brokers: BrokerFetchRow[];
  investments: Investments;
}

// The signed-in user's own Angel One connection: which login values are saved (never the values), the last test and the last fetch.
export interface BrokerUserStatus {
  providerOn: boolean;
  saved: boolean;
  apiKeySet: boolean;
  clientCodeSet: boolean;
  pinSet: boolean;
  totpSet: boolean;
  macSet: boolean;
  autoFetch: boolean;
  // How often the market-hours fetch runs for this user, and the intervals an admin allows (Settings > Environment > Jobs). jobOn is false when an admin switched the timed fetch off.
  intervalMinutes: number;
  intervalOptions: number[];
  jobOn: boolean;
  status: string | null;
  checkedAt: string | null;
  fetchNote: string | null;
  fetchAt: string | null;
}

// What one Angel One price history fetch did: stocks asked, fetched, failed, daily closes newly stored, the most days any stock now has and the newest day.
export interface BrokerHistoryResult {
  running: boolean;
  stocks: number;
  processed: number;
  fetched: number;
  skipped: number;
  failed: number;
  stored: number;
  days: number;
  last: string | null;
  note: string | null;
}

// The signed-in user's own INDstocks connection: whether an admin has switched it on, whether a token is saved (never the token) and the last test.
export interface IndstocksStatus {
  providerOn: boolean;
  tokenSet: boolean;
  clientIdSet: boolean;
  mpinSet: boolean;
  totpSet: boolean;
  autoSignIn: boolean;
  fetchAt: string | null;
  fetchNote: string | null;
  status: "ok" | "failed" | null;
  checkedAt: string | null;
}

// The signed-in user's own Groww connection: whether the details are saved (never the details), whether the automatic sign-in is set up, and the last fetch.
export interface GrowwStatus {
  providerOn: boolean;
  tokenSet: boolean;
  apiKeySet: boolean;
  totpSet: boolean;
  autoSignIn: boolean;
  fetchAt: string | null;
  fetchNote: string | null;
  status: "ok" | "failed" | null;
  checkedAt: string | null;
}

// The signed-in user's own Zerodha (Kite Connect) connection: whether the keys are saved (never the keys), whether today's sign-in is still good, where to sign in, and the last fetch.
export interface ZerodhaStatus {
  providerOn: boolean;
  apiKeySet: boolean;
  secretSet: boolean;
  signedIn: boolean;
  loginUrl: string | null;
  status: "ok" | "failed" | null;
  checkedAt: string | null;
  fetchNote: string | null;
  fetchAt: string | null;
}

// The signed-in user's own Upstox connection: whether the keys are saved (never the keys), the registered redirect URL, whether today's sign-in is still good, where to sign in, and the last fetch.
export interface UpstoxStatus {
  providerOn: boolean;
  apiKeySet: boolean;
  secretSet: boolean;
  pinSet: boolean;
  totpSet: boolean;
  // The key, PIN and TOTP secret are saved and Upstox has not refused them: the server signs in by itself each day.
  autoSignIn: boolean;
  redirectUri: string | null;
  signedIn: boolean;
  loginUrl: string | null;
  status: "ok" | "failed" | null;
  checkedAt: string | null;
  fetchNote: string | null;
  fetchAt: string | null;
}

export interface GmailConnectUrl {
  url: string;
}

// From the server's environment: the website address the phone app connects to, whether it was set there, and the app download link.
export interface SmsConfig {
  address: string;
  fromEnv: boolean;
  appUrl: string;
}

// A phone linked for bank SMS. The token is only in the answer to the link call and is never shown again.
// One shared SMS sender-name row, as Settings > SMS senders shows it.
export interface SmsSender {
  id: string;
  bank: string;
  sender: string;
  status: "approved" | "pending" | "rejected";
  suggestedBy?: string | null;
  createdAt?: string | null;
}

export interface SmsDevice {
  id: string;
  label: string;
  token?: string | null;
  createdAt?: string | null;
  lastSeenAt?: string | null;
  lastRead: number;
  lastSaved: number;
  sentToday?: number;
  lastSentAt?: string | null;
  status?: SmsPhoneStatus | null;
}

// What the phone app last reported about itself.
export interface SmsPhoneStatus {
  appVersion?: string | null;
  autoSending?: "on" | "limited" | "off" | null;
  syncMinutes?: number | null;
  lastSeen?: string | null;
  lastSync?: string | null;
  reportedAt?: string | null;
  canSend?: boolean | null;
}

// What one read of the bank alert emails did. balancesSeen are balances an alert states, shown only: never saved as the account balance.
export interface GmailFetchResult {
  read: number;
  added: number;
  duplicates: number;
  mapped?: number;
  skipped: number;
  // Alerts sent to Data quality because they look like a duplicate or fake.
  review: number;
  // Bank mails that were not turned into a transaction (subject lines).
  unread?: string[];
  balancesSeen: string[] | null;
}

// Where the background Gmail read is (BFF gmail/sync-status). stage: idle before the first read, then queued, reading_alerts, reading_statements, done or failed (also when a read stopped moving).
// note on a failed read lists what failed as part=errorCode (alerts=6039); alerts and statements hold what the last read of each found.
export interface GmailSyncStatus {
  kind: "alerts" | "statements" | "all" | null;
  stage: "idle" | "queued" | "reading_alerts" | "reading_statements" | "done" | "failed";
  inProgress: boolean;
  note: string | null;
  startedAt: string | null;
  updatedAt: string | null;
  alerts: GmailFetchResult | null;
  statements: GmailStatementResult | null;
}

// A transaction read from an alert, waiting to be accepted or dismissed. date is YYYY-MM-DD; account is empty when no single account matched.
export interface GmailPendingItem {
  id: string;
  kind: "income" | "expense";
  amount: number;
  date: string;
  description: string;
  account: string;
}

// Money lent and split bills (the People screen). Amounts are rupees; days are YYYY-MM-DD. A remark on an entry or a share, from the person or the owner.
export interface LendComment {
  id: string;
  author: string;
  body: string;
  at: string | null;
}

// One line of a person's account: money lent, money paid back, a carried amount, or their share of a split bill.
export interface PersonItem {
  type: "transfer" | "carried" | "manual" | "bill";
  direction: "out" | "in";
  amount: number;
  on: string;
  transactionId: string | null;
  entryId: string | null;
  splitId: string | null;
  shareId: string | null;
  rollupId: string | null;
  writtenOff: boolean;
  label: string;
  detail: string | null;
  note: string | null;
  comments: LendComment[];
  account: string | null;
  paid: boolean;
  paidOn: string | null;
}

export interface Unlinked {
  id: string;
  direction: "out" | "in";
  amount: number;
  day: string;
  description: string;
}

export interface PersonRollup {
  id: string;
  on: string;
  totalOwed: number;
  alreadyBack: number;
  newAmount: number;
  closedItems: number;
  note: string | null;
  items: PersonItem[];
}

export interface Person {
  id: string;
  name: string;
  kind: string;
  sharedSince: string | null;
  hidden: boolean;
  aliases: string[];
  unlinked: Unlinked[];
  unlinkedCount: number;
  requests: number;
  dueOn: string | null;
  // A fraction of a year (0.12 = 12 % a year); null when no interest is charged.
  annualRate: number | null;
  status: string;
  note: string | null;
  // Where reminders go; null when not saved. lastRemindedAt is when the last email reminder went out.
  mobile: string | null;
  email: string | null;
  lastRemindedAt: string | null;
  // The newest SMS reminder sent by the owner's phone: queued, taken, sent, failed or cancelled; smsQueued is how many still wait for the phone.
  lastSmsId?: string | null;
  lastSmsStatus?: "queued" | "taken" | "sent" | "failed" | "cancelled" | null;
  lastSmsAt?: string | null;
  lastSmsError?: string | null;
  smsQueued?: number;
  // The day (yyyy-MM-dd, IST) a held-back SMS reminder will be sent; set only while it waits for that day.
  smsSendOn?: string | null;
  lent: number;
  repaid: number;
  interest: number;
  owed: number;
  overpaid: number;
  lastMovement: string | null;
  overdue: boolean;
  bills: number;
  unpaidShares: number;
  writtenOff: number;
  // Owes nothing (settled, written off or all paid back).
  history: boolean;
  items: PersonItem[];
  rollups: PersonRollup[];
}

export interface SplitShare {
  personId: string | null;
  name: string;
  base: number;
  tax: number;
  amount: number;
  paid: boolean;
}

export interface BillSplit {
  id: string;
  transactionId: string | null;
  title: string;
  on: string;
  total: number;
  tax: number;
  mode: string;
  myShare: number;
  othersOwe: number;
  shares: SplitShare[];
}

export interface LendRequest {
  id: string;
  personId: string;
  name: string;
  amount: number;
  paidOn: string;
  method: string;
  note: string | null;
  sentAt: string | null;
}

export interface Suggestion {
  person: string;
  key: string;
  sent: number;
  received: number;
  p2p: boolean;
  firstDay: string;
  lastDay: string;
  transactions: Unlinked[];
}

export interface PeopleTotals {
  owed: number;
  lent: number;
  repaid: number;
  hidden: number;
  people: number;
  overdue: number;
  splits: number;
}

// What adding entries, marking a share paid and a round-off did (or, for a dry run, would do).
export interface PersonEntryResult {
  stored: boolean;
  dryRun: boolean;
  personId: string | null;
  person: string;
  entries: number;
}

export interface SharePaidResult {
  stored: boolean;
  dryRun: boolean;
  already: string | null;
  amount: number | null;
  on: string | null;
}

export interface PersonMergeResult {
  stored: boolean;
  dryRun: boolean;
  from: string;
  into: string;
  personId: string;
}

export interface ShareUpdateResult {
  shared: boolean;
  path: string | null;
}

// What a person sees through their share link: their own summary and lines only.
// One of the person's own "I've paid" messages and what became of it (pending, accepted or declined).
// Public pages (no sign-in).
export interface OpenMenuItem {
  key: string;
  label: string;
  path: string;
}
// One step of a bank's rate: percent a year on the part of the balance up to upTo (null: no upper limit).
export interface OpenRateSlab {
  upTo: number | null;
  percent: number;
}
export interface OpenBankRate {
  bank: string;
  url: string;
  paid: string | null;
  checkedOn: string;
  slabs: OpenRateSlab[];
}

export interface LendViewRequest {
  amount: number;
  paidOn: string;
  method: string;
  status: string;
  sentAt: string | null;
  acceptedAmount: number | null;
}

export interface RequestDecideResult {
  stored: boolean;
  decision: string;
  amount: number | null;
  paidOn: string | null;
  closeLend: boolean;
}

export interface EntryNoteResult {
  stored: boolean;
  note: string | null;
}

export interface CommentCreateResult {
  stored: boolean;
  commentId: string | null;
}

export interface LendViewItem {
  entryId: string | null;
  shareId: string | null;
  on: string;
  label: string;
  amount: number;
  direction: "out" | "in";
  writtenOff: boolean;
  note: string | null;
  paid: boolean | null;
  comments: LendComment[];
}

export interface LendView {
  name: string;
  owed: number;
  lent: number;
  repaid: number;
  status: string;
  asOf: string;
  items: LendViewItem[];
  requests: LendViewRequest[];
  // Where the person can pay (the owner's UPI ID and name); absent when the owner has not saved a UPI ID.
  payUpiId?: string | null;
  payName?: string | null;
  // The owner's display name so the person sees who is asking; absent when the owner has none.
  ownerName?: string | null;
}

export interface PersonSaveResult {
  stored: boolean;
  dryRun: boolean;
  personId: string | null;
  changed: string[];
}

export interface RecordStatusResult {
  stored: boolean;
  dryRun: boolean;
  from: string | null;
  to: string;
}

export interface RoundOffResult {
  stored: boolean;
  dryRun: boolean;
  rollupId: string | null;
  closed: number;
  person: string;
  closedItems: number;
  totalOwed: number;
  alreadyBack: number;
  newAmount: number;
  closedOn: string;
  roundedBy: number;
}

export interface PeopleOverview {
  asOf: string;
  totals: PeopleTotals;
  requests: LendRequest[];
  people: Person[];
  splits: BillSplit[];
  suggestions: Suggestion[];
  // Money that came in from a person who owes you, waiting for Yes or No
  possibleRepayments: PossibleRepayment[];
  fetchedAt: string | null;
  stale: boolean;
  // Whether the server has an email sender set, so the email reminder button can work.
  emailReminders: boolean;
  // Whether a phone that can send SMS checked in recently, so Remind by SMS can work.
  smsReady?: boolean;
}

// What one email reminder run did. status: sent, already_today, no_email, nothing_owed, failed or limit.
export interface ReminderOutcome {
  personId: string;
  name: string;
  status: string;
  id?: string | null;
}

export interface ReminderResult {
  configured: boolean;
  sent: number;
  queued?: number;
  outcomes: ReminderOutcome[];
}

// An account type (savings, fixed deposit, digital gold ...). valuation: balance = the account has a recorded balance; holdings = valued by what it holds (quantity x price).
export interface AccountSubtype {
  code: string;
  category: string;
  label: string;
  valuation: "balance" | "holdings";
  sortOrder: number;
}

// The transactions list. kind decides the sign: income adds, transfer is neutral, the others take away.
export type TransactionKind = "income" | "expense" | "transfer" | "own_payment" | "investment" | "liability";

export interface Transaction {
  id: string;
  kind: TransactionKind;
  category: string;
  description: string;
  amount: number;
  accountId: string | null;
  // The account as a label (name and last digits), or Unassigned.
  account: string;
  occurredOn: string;
  // The exact time with seconds (ISO, UTC) when the source knew it (a bank SMS or mail); null for a statement row and for older transactions.
  occurredAt?: string | null;
  externalRef: string | null;
  reviewStatus: string | null;
  duplicateOf: string | null;
  // Marked as a duplicate or dismissed: shown dimmed and left out of the totals.
  inactive: boolean;
  // A bill split made from this transaction: how many people share it, its state and mode (equal or amounts). splitStatus is null/absent when it has none.
  splitPeople?: number;
  splitStatus?: string | null;
  splitMode?: string | null;
}

// One slice of the transactions dashboard: a category, an account or a month (yyyy-MM) with what came in and went out.
export interface TransactionSummaryItem {
  label: string;
  // expense, income, investment or liability on a category or kind row; absent on account and month rows.
  kind?: string | null;
  // A category's amount in each month of byMonth (oldest first); empty on other rows.
  trend?: number[];
  incoming: number;
  outgoing: number;
  count: number;
}

// The dashboard for the transactions the filters select (all of them, not one page). Transfers, copies and dismissed entries are left out.
// byCategory: every category of each kind, each row with its kind. byKind: one row per kind with its totals. byAccount: largest outgoing first, at most 8. byMonth: oldest first.
export interface TransactionSummary {
  incoming: number;
  outgoing: number;
  net: number;
  count: number;
  byCategory: TransactionSummaryItem[];
  byAccount: TransactionSummaryItem[];
  byKind?: TransactionSummaryItem[];
  // One row per day (label yyyy-MM-dd), newest first, at most the latest 371 days with transactions.
  byDay?: TransactionSummaryItem[];
  byMonth: TransactionSummaryItem[];
}

export interface TransactionPage {
  items: Transaction[];
  // Null on the last page.
  nextCursor: string | null;
  // Set only for the cached first page.
  fetchedAt: string | null;
  stale: boolean;
}

// A bank line waiting for the user's decision (Data quality). reason: possible_duplicate, suspicious, parse_unsure or balance_gap (the bank balance in an SMS differs from Wealth's figure; accepting records the gap). candidates are the payments it may be a copy of.
export interface WorkflowItem {
  id: string;
  source: "alert" | "statement";
  reason: "possible_duplicate" | "suspicious" | "parse_unsure" | "balance_gap";
  occurredOn: string;
  description: string;
  amount: number;
  direction: "debit" | "credit";
  accountId: string | null;
  account: string;
  // The account digits the bank's text named when the reader could not place the line.
  accountHint?: string | null;
  candidates: Transaction[];
}

// The AI agent's suggestion for one open line of the Review tab: the same payment as a candidate (verdict "same", candidateId) or not ("different"), or "unsure". reason is one sentence, confidence 0 to 100.
// note says why there is no suggestion (the agent is off or busy). The user still decides.
export interface WorkflowJudge {
  verdict: "same" | "different" | "unsure" | null;
  candidateId: string | null;
  reason: string | null;
  confidence: number | null;
  note: string | null;
}

// One held stock on the Price history screen: the daily closes stored for it (how many, the oldest and the newest day) and the other prices stored (live prices read with the holdings).
export interface PriceHistoryRow {
  symbol: string;
  name: string;
  exchange: string | null;
  days: number;
  firstDay: string | null;
  lastDay: string | null;
  otherRows: number;
  otherLast: string | null;
}

// One stored daily close and the closes of one stock, oldest first (the chart on the Price history screen).
export interface PriceClose {
  day: string;
  close: number;
}

export interface PriceChartData {
  symbol: string;
  name: string | null;
  closes: PriceClose[];
}

// Every stock the user holds with its stored daily closes; minDays = closes that make a history long enough for the technical figures.
export interface PriceHistory {
  source: string;
  minDays: number;
  everyone: boolean;
  stocks: PriceHistoryRow[];
}

// Where the stock evidence collection is, or how it ended: stocks to do, done, statements stored, already up to date, no statement listed by NSE, failed, the new announcements stored, the stocks whose
// announcements could not be asked for, and a note.
export interface EvidenceRun {
  running: boolean;
  stocks: number;
  processed: number;
  stored: number;
  skipped: number;
  none: number;
  failed: number;
  announcements: number;
  announcementsFailed: number;
  technicals: number;
  technicalsSkipped: number;
  note: string | null;
}

// The newest stored NSE-filed financial statement of one held stock (rupees; eps in rupees per share); status "stored" or "none".
export interface EvidenceStatement {
  symbol: string;
  company: string | null;
  period: string | null;
  consolidated: string | null;
  filedAt: string | null;
  revenue: number | null;
  netProfit: number | null;
  eps: number | null;
  totalAssets: number | null;
  totalEquity: number | null;
  status: "stored" | "none";
  announcements: number;
  newestAnnouncementAt: string | null;
  newestAnnouncementCategory: string | null;
  technicalAsOf: string | null;
  rsi14: number | null;
  sma50: number | null;
  sma200: number | null;
  macd: number | null;
  gate: "EVIDENCE_READY" | "DATA_REQUIRED" | null;
  missing: string | null;
}

export interface Evidence {
  run: EvidenceRun;
  statements: EvidenceStatement[];
}

// One evidence type the CIO's evidence gate reasoned over (for example "financial_statement"): present = verified and used, absent = required but missing.
export interface AdvisorEvidenceTag {
  label: string;
  present: boolean;
}

// Stock Advisor: a held stock with its newest run (status null when never run; step = steps done of totalSteps; decision and summary once completed; running = the server is advancing it now).
// confidence, biggestRisk and evidenceTags are null until the run has a completed report with them (a report saved before these fields existed also leaves them null).
export interface AdvisorStock {
  symbol: string;
  company: string | null;
  runId: string | null;
  status: "queued" | "running" | "completed" | "failed" | "partially_completed" | null;
  step: number;
  totalSteps: number;
  runAt: string | null;
  decision: string | null;
  summary: string | null;
  lastError: string | null;
  running: boolean;
  confidence: number | null;
  biggestRisk: string | null;
  evidenceTags: AdvisorEvidenceTag[] | null;
}

// AI Discover: a share that passed (complete evidence and a debate that ended in BUY). quantity and amount are the caller's own (null when they hold nothing priced; quantity 0 when one share costs more than the suggested part).
export interface DiscoverIdea {
  symbol: string;
  company: string | null;
  runId: string;
  foundAt: string;
  expiresAt: string;
  confidence: number | null;
  buyPrice: number;
  allocationPct: number;
  quantity: number | null;
  amount: number | null;
  reason: string | null;
  risk: string | null;
}

// The AI Discover screen: only the passed shares, and where the search stands.
export interface DiscoverList {
  ideas: DiscoverIdea[];
  wanted: number;
  agentReady: boolean;
  searching: boolean;
  status: string;
  examining: string | null;
  examiningRunId: string | null;
  examinedToday: number;
  examinedTotal: number;
  universe: number;
  lastExaminedAt: string | null;
  portfolioValue: number | null;
}

export interface AdvisorList {
  agentReady: boolean;
  // The caller is an admin and may start a run by hand; every user sees the same list.
  canRun: boolean;
  stocks: AdvisorStock[];
}

export interface AdvisorMessage {
  sequenceNo: number;
  roundNo: number;
  speaker: string;
  messageType: string;
  summary: string;
  text: string;
  position: string | null;
  model: string | null;
  createdAt: string | null;
}

// A run with its saved messages (messages is null on a start); note = why nothing was started or found.
export interface AdvisorRun {
  symbol: string;
  company: string | null;
  runId: string | null;
  status: AdvisorStock["status"];
  step: number;
  totalSteps: number;
  decision: string | null;
  summary: string | null;
  lastError: string | null;
  running: boolean;
  note: string | null;
  messages: AdvisorMessage[] | null;
  confidence: number | null;
  biggestRisk: string | null;
  evidenceTags: AdvisorEvidenceTag[] | null;
}

// One past Stock Advisor call, newest first. judged is false while its horizon has not passed yet or the daily job has not evaluated it; outcome/observedPrice/stockReturnPct/evaluatedAt stay
// null until then. correct compares the call with the stock's own move (no index price is stored): outperformed/underperformed/in_line against a BUY/SELL/HOLD call.
export interface AdvisorPrediction {
  ticker: string;
  company: string | null;
  action: "BUY" | "HOLD" | "SELL";
  asOf: string;
  referencePrice: number | null;
  horizonDays: number;
  totalSteps: number;
  outcome: "pending" | "outperformed" | "underperformed" | "in_line" | "invalid" | null;
  observedPrice: number | null;
  stockReturnPct: number | null;
  evaluatedAt: string | null;
  judged: boolean;
  correct: boolean;
}

// One row of a scorecard breakdown: label is the group ("BUY", "HOLD", "SELL", or a step count such as "27"); judged and correct count only the calls that already have a real outcome.
export interface AdvisorScorecardGroup {
  label: string;
  judged: number;
  correct: number;
}

// How the Stock Advisor's past BUY/HOLD/SELL calls have turned out. calls lists every prediction, newest first, for a per-stock history.
export interface AdvisorScorecard {
  judged: number;
  correct: number;
  pending: number;
  invalid: number;
  byAction: AdvisorScorecardGroup[];
  byDebateLength: AdvisorScorecardGroup[];
  calls: AdvisorPrediction[];
}

// ---- Interest (the nightly job writes the interest; the screen sets accounts up) ----
export interface InterestSource {
  accountId: string;
  bankName: string;
  accountName: string;
  maskedIdentifier: string | null;
  subtypeCode: string;
  // "fd" for a fixed deposit, else "savings"
  kind: "fd" | "savings";
  productKey: string;
  provider: string | null;
  creditFrequency: string | null;
  creditAnchor: string | null;
  balanceMaxAgeDays: number | null;
  maxAgeDays: number | null;
  paused: boolean;
  own: boolean;
  recordMode: string | null;
  // 6.5 means 6.5% a year
  ratePercent: number | null;
  rateFrom: string | null;
  lastAccrual: string | null;
  accruedMonth: number | null;
  accruedTotal: number | null;
  creditedTotal: number | null;
  periodAccrued: number | null;
  balance: number | null;
  balanceAsOf: string | null;
  status: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  nextCredit: string | null;
  fdPrincipal: number | null;
  fdBookedOn: string | null;
  fdMaturityOn: string | null;
  fdPayout: string | null;
  fdCompounding: string | null;
  payoutAccountId: string | null;
  payoutAccount: string | null;
}

export interface InterestUnlinked {
  accountId: string;
  bankName: string;
  accountName: string;
  maskedIdentifier: string | null;
  subtypeCode: string;
}

export interface InterestEntry {
  id: string;
  amount: number;
  occurredOn: string;
  description: string;
  accountId: string | null;
  account: string;
  externalRef: string | null;
}

export interface InterestDay {
  accountId: string;
  day: string;
  amount: number;
}

export interface InterestView {
  month: string;
  today: string;
  sources: InterestSource[];
  // The ledger summed per day and account for the last 180 days, oldest first
  days: InterestDay[];
  unlinked: InterestUnlinked[];
  history: InterestEntry[];
  frequencies: string[];
  fdPayouts: string[];
  fdCompoundings: string[];
  recordModes: string[];
  ownMaxAgeDays: number;
}

export interface InterestAccountResult {
  accountId: string;
  productKey: string;
  created: boolean;
  rateFrom: string | null;
  ratePercent: number | null;
  previousPercent: number | null;
  previewStatus: string | null;
  previewRows: number;
  previewTotal: number | null;
}

// Money that came in from someone in Lend who owes you: is it a repayment?
export interface PossibleRepayment {
  transactionId: string;
  personId: string;
  personName: string;
  amount: number;
  day: string;
  description: string;
  owed: number;
}

export interface RepaymentDecideResult {
  stored: boolean;
  repayment: boolean;
  person: string;
  owed: number;
}

// What a transaction offers to remember about its sender, and the person it already points to
export interface AliasOptions {
  description: string;
  name: string | null;
  upi: string | null;
  personId: string | null;
  personName: string | null;
}

export interface AliasLinkResult {
  person: string;
  aliases: string[];
}

// Alerts: a card or loan payment due, or a subscription's bill date, from 5 days before its date until it is paid. daysLeft is negative once the date has passed. state: open (no payment found in the
// transactions) or check (the candidates may be the payment; the user says which). A payment found for sure is linked and left out; linked counts those.
export interface AlertCandidate {
  transactionId: string;
  day: string;
  description: string;
  amount: number;
  account: string;
  linkedOn?: string | null;
}

export interface BillAlert {
  id: string;
  kind: "card" | "subscription";
  title: string;
  accountId: string | null;
  account: string | null;
  subscriptionId: string | null;
  dueOn: string;
  daysLeft: number;
  amount: number | null;
  state: "open" | "check";
  candidates: AlertCandidate[];
}

export interface AlertsData {
  items: BillAlert[];
  linked: number;
  windowDays: number;
}

// Subscriptions: what each costs, how often, the next payment date and the paying account; and the repeating charges found in the transactions that could be added.
export interface Subscription {
  id: string;
  name: string;
  amount: number | null;
  frequency: string;
  status: "active" | "paused" | "cancelled";
  nextDueOn: string | null;
  accountId: string | null;
  account: string | null;
}

export interface SubscriptionSuggestion {
  name: string;
  amount: number;
  frequency: string;
  lastOn: string;
  count: number;
  accountId: string | null;
  account: string | null;
  nextDueOn: string;
}

export interface SubscriptionPayments {
  payments: AlertCandidate[];
}

export interface SubscriptionsData {
  subscriptions: Subscription[];
  suggestions: SubscriptionSuggestion[];
}

// Rewards: cashback credited (from income transactions) and expected from the offers of a card.
export interface RewardLine {
  label: string;
  credited: number;
  expected: number;
  count: number;
}

export interface RewardItem {
  id: string;
  day: string;
  account: string;
  title: string;
  amount: number | null;
  benefit: number;
  kind: string;
  status: string;
}

export interface RewardsView {
  credited: number;
  creditedMonth: number;
  expected: number;
  expectedMonth: number;
  expectedPoints: number;
  accounts: RewardLine[];
  months: RewardLine[];
  expectedItems: RewardItem[];
  creditedItems: RewardItem[];
}

// A card offer kept by the user. merchants is comma separated words; weekdays is comma separated days, 0 = Sunday.
export interface Offer {
  id: string;
  accountId: string;
  accountLabel: string;
  title: string;
  merchants: string;
  paymentMode: "any" | "upi" | "card";
  weekdays: string;
  benefitType: "percent" | "flat" | "per_block";
  benefitValue: number;
  blockAmount: number | null;
  maxBenefit: number | null;
  minSpend: number | null;
  maxSpend: number | null;
  rewardUnit: "cashback" | "discount" | "coupon";
  frequency: "unlimited" | "one_time" | "limited";
  maxUses: number | null;
  period: "none" | "day" | "week" | "month" | "cycle" | "year";
  cycleDay: number | null;
  periodMaxUses: number | null;
  periodMaxBenefit: number | null;
  validFrom: string | null;
  validTo: string | null;
  active: boolean;
  verifyStatus: "to_verify" | "verified";
  applyMode: "auto" | "ask";
  exclusiveGroup: string | null;
  notes: string | null;
  uses: number;
}

export interface OffersData {
  offers: Offer[];
}

// One listed share from the stock list (Angel One instrument master).
export interface Stock {
  exchange: "NSE" | "BSE";
  token: string;
  symbol: string;
  name: string;
  lotSize: number | null;
  tickSize: number | null;
}

// A search of the stock list: the best matches, how many shares the list holds, and when it was refreshed (empty while the list is empty).
export interface StockList {
  stocks: Stock[];
  total: number;
  refreshedAt: string;
}

// Settings > Environment > Extra Kafka: the Kafka besides the deployed one (main) and the Kafka each purpose is sent to. The password is never returned.
export interface KafkaClusterInfo {
  name: string;
  servers: string;
  mechanism: "SCRAM-SHA-256" | "SCRAM-SHA-512" | "PLAIN";
  username: string;
  passwordSet: boolean;
  caPath: string;
  enabled: boolean;
  status: "UP" | "DOWN" | "NOT_CONFIGURED" | "OFF";
}

export interface KafkaPurposeInfo {
  purpose: string;
  topic: string;
  cluster: string;
  // False while no feature sends this purpose yet: the choice is kept for later.
  wired: boolean;
}

export interface KafkaClustersInfo {
  clusters: KafkaClusterInfo[];
  purposes: KafkaPurposeInfo[];
}

// Settings > Claude work: counts, the agents working now and the newest work items of the Claude agent queue.
export interface ClaudeWorkAgent {
  name: string;
  itemId: string;
  instruction: string | null;
  startedAt: string | null;
  runningSeconds: number;
}

export interface ClaudeWorkItem {
  id: string;
  instruction: string | null;
  requestedBy: string | null;
  worker: string | null;
  status: "pending" | "running" | "stalled" | "done" | "failed";
  attempts: number;
  createdAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  result: string | null;
  error: string | null;
  canContinue: boolean;
  stopRequested: boolean;
}

export interface ClaudeWork {
  pending: number;
  running: number;
  stalled: number;
  done: number;
  failed: number;
  doneLast24h: number;
  agentsWorking: number;
  agents: ClaudeWorkAgent[];
  items: ClaudeWorkItem[];
}

// One saved day of the net worth; source is nightly or backfill (rebuilt from balances, holdings not included).
export interface NetWorthPoint {
  date: string;
  casa: number;
  investment: number;
  liability: number;
  netWorth: number;
  source: string;
}

export interface NetWorthHistory {
  points: NetWorthPoint[];
}

// BFF system/jvm/status: the memory of the BSS Java process, in bytes. The Long-like fields are null when the server does not give them.
export interface JvmPool {
  name: string;
  kind: "heap" | "non-heap" | "buffer";
  used: number;
  committed: number;
  max: number;
}

export interface JvmStatus {
  uptimeSeconds: number;
  heapUsed: number;
  heapCommitted: number;
  heapMax: number;
  nonHeapUsed: number;
  nonHeapCommitted: number;
  processRss: number | null;
  processSwap: number | null;
  systemTotal: number | null;
  systemAvailable: number | null;
  threads: number;
  peakThreads: number;
  loadedClasses: number;
  gcCount: number;
  gcTimeMs: number;
  pools: JvmPool[];
  buffers: JvmPool[];
  takenAt: number;
}

// BFF system/jvm/compact: one "Free memory now" run, with the figures just before and just after it.
export interface JvmCompact {
  before: JvmStatus;
  after: JvmStatus;
  tookMs: number;
}

// AI Life: every figure and finding is worked out by rule on the server; the plan is the AI's wording of them.
export interface LifeMonth {
  month: string;
  income: number;
  spending: number;
  invested: number;
  debtPaid: number;
  partial: boolean;
}

export interface LifeGroup {
  key: string;
  label: string;
  type: "need" | "want" | "cost" | "people" | "other";
  last30: number;
  usual: number | null;
  share: number;
  back: number;
  count: number;
  high: boolean;
  top: string[];
}

export interface LifeFinding {
  id: string;
  kind: string;
  level: "act" | "watch" | "good";
  title: string;
  detail: string;
  amount: number | null;
  group: string | null;
}

export interface LifeStep {
  findingId: string;
  title: string;
  action: string;
  why: string | null;
  amount: number | null;
}

export interface LifeInsight {
  title: string;
  detail: string;
}

export interface LifePlan {
  status: "none" | "making" | "ready" | "failed";
  requestedAt: string | null;
  madeAt: string | null;
  model: string | null;
  summary: string | null;
  note: string | null;
  steps: LifeStep[];
  insights: LifeInsight[];
}

export interface LifeView {
  asOf: string | null;
  agentReady: boolean;
  historyDays: number;
  fromDay: string;
  toDay: string;
  income30: number;
  spending30: number;
  invested30: number;
  debtPaid30: number;
  fromPeople30: number;
  refunds30: number;
  usualIncome: number | null;
  usualSpending: number | null;
  rateDays: number;
  incomePerMonth: number;
  spendingPerMonth: number;
  savingsRate: number | null;
  keepGoal: number | null;
  emergencyGap: number | null;
  emergencyMonths: number | null;
  cashMonths: number | null;
  cash: number | null;
  investments: number | null;
  liabilities: number | null;
  netWorth: number | null;
  owedToYou: number | null;
  overduePeople: number;
  cardLimit: number | null;
  cardUsed: number | null;
  cardBilled: number | null;
  nextCardDue: string | null;
  holdingsValue: number | null;
  holdingsGain: number | null;
  largestHolding: string | null;
  largestHoldingShare: number | null;
  copies: number;
  copiesAmount: number;
  ownTransfers: number;
  ownTransfersAmount: number;
  ungroupedAmount: number;
  ungroupedShare: number;
  pendingReview: number;
  rowsRead: number;
  months: LifeMonth[];
  groups: LifeGroup[];
  findings: LifeFinding[];
  plan: LifePlan | null;
}

// What changing a transaction's category could reach: its payee, the earlier ones of that payee and kind, the rule in force.
export interface CategorySimilar {
  payee: string | null;
  count: number;
  ruleCategory: string | null;
  // True when the category belongs to another ledger (lending, interest, rewards, own transfers) and cannot be changed.
  locked: boolean;
  // The categories this transaction can be given, the most used first, each with the group (kind) it sits in.
  names?: CategoryName[];
}

export interface CategoryName {
  name: string;
  kind: string;
  count: number;
}

export interface CategorySetResult {
  category: string;
  payee: string | null;
  ruleSaved: boolean;
  // How many earlier transactions changed as well.
  changed: number;
}

export interface CategoryRule {
  id: string;
  payee: string;
  kind: TransactionKind;
  category: string;
}

export interface CategoryRuleList {
  rules: CategoryRule[];
}

// AI Life planner: what to save a month for a goal, worked out by rule on the server in today's money. Growth is the user's own assumption.
export interface LifePlannerAnswers {
  age: number;
  retireAge: number;
  dependants: number;
  varies: boolean;
  income: number;
  lowIncome: number;
  spend: number;
  emi: number;
  bank: number;
  invest: number;
  debts: number;
  cardLimit: number;
  cardUsed: number;
  bill: number;
  billDue: string | null;
  pension: number;
  rate: number;
  goal: string;
  target: number;
  months: number;
  have: number;
  growth: number;
  inflation: number;
  multiple: number;
  bankFirst: boolean;
  monthly: number | null;
}

export interface LifePlannerAlt {
  age: number;
  need: number | null;
}

export interface LifePlannerResult {
  error: string | null;
  goal: string;
  need: number | null;
  monthly: number;
  months: number;
  target: number;
  targetFuture: number;
  have: number;
  left: number;
  guide: number;
  verdict: string;
  reachMonths: number | null;
  reachOn: string | null;
  debtInterest: number | null;
  cushionMonths: number;
  cushionAmount: number;
  bankGap: number;
  bankGapMonths: number;
  realGrowth: number;
  growthUsed: number;
  lowMonthShare: number | null;
  retiringSoon: boolean;
  lastsMonths: number | null;
  lastsToAge: number | null;
  spendAfterPension: number;
  shareSaved: number;
  bankMonths: number | null;
  cardUse: number | null;
  emiShare: number;
  metShare: boolean;
  metBank: boolean;
  metCard: boolean;
  metEmi: boolean;
  alternatives: LifePlannerAlt[];
}

export interface LifePlannerView {
  prefill: LifePlannerAnswers;
  saved: LifePlannerAnswers | null;
  result: LifePlannerResult | null;
  savedAt: string | null;
}

// One candle of the Order Blocks chart (OrderBlockBarDto): time as Angel One gives it, prices in rupees.
export interface OrderBlockBar {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// One order block: bullish or bearish; fresh (price has not come back) or mitigated (touched). index is its candle's place in bars and can be below 0 when it began before them.
export interface OrderBlockZone {
  type: "bullish" | "bearish";
  state: "fresh" | "mitigated";
  low: number;
  high: number;
  time: string;
  index: number;
}

// The candles of one share and its order blocks (OrderBlockResultDto); bias is the latest break of structure: bullish, bearish or none.
export interface OrderBlockResult {
  symbol: string;
  interval: "ONE_DAY" | "FIFTEEN_MINUTE" | "ONE_WEEK" | "ONE_MONTH";
  bias: "bullish" | "bearish" | "none";
  lastPrice: number;
  asOf: string;
  bars: OrderBlockBar[];
  zones: OrderBlockZone[];
}

// One share on the Order Blocks board (OrderBlockBoardRowDto). label: bullish, bearish or choppy; score 0 to 100; zone* is the nearest block in the label's direction and zoneDistancePct its
// distance from the price; support* and resistance* are the closest bullish block under and bearish block over the price. Figures that do not apply are null.
export interface OrderBlockBoardRow {
  symbol: string;
  name: string;
  industry: string;
  lastPrice: number | null;
  changePct: number | null;
  biasDay: "bullish" | "bearish" | "none";
  bias15m: "bullish" | "bearish" | "none";
  label: "bullish" | "bearish" | "choppy";
  score: number;
  zoneType: "bullish" | "bearish" | null;
  zoneState: "fresh" | "mitigated" | null;
  zoneLow: number | null;
  zoneHigh: number | null;
  zoneDistancePct: number | null;
  supportLow: number | null;
  supportHigh: number | null;
  resistanceLow: number | null;
  resistanceHigh: number | null;
  atrPct: number | null;
  // The trading signal: bullish score above 65 BUY_CANDIDATE, 55 to 65 WATCH, a volume recovery BUY_CONFIRMATION, a close under a recent bullish block SELL_REVIEW, a weak business BLOCK_BUY.
  signal: "BUY_CANDIDATE" | "WATCH" | "BUY_CONFIRMATION" | "SELL_REVIEW" | "BLOCK_BUY" | null;
  // The AI agent's check of the setup; all null until it has been verified.
  aiVerdict: "confirm" | "caution" | "reject" | null;
  aiConfidence: number | null;
  aiRationale: string | null;
  aiDetail: string | null;
  aiVerifiedOn: string | null;
  weekBias: "bullish" | "bearish" | "none" | null;
  weekSupportLow: number | null;
  weekSupportHigh: number | null;
  weekSupportState: "fresh" | "mitigated" | null;
  weekSupportDistancePct: number | null;
  weekResistanceLow: number | null;
  weekResistanceHigh: number | null;
  weekResistanceState: "fresh" | "mitigated" | null;
  weekResistanceDistancePct: number | null;
  scannedAt: string;
}

// The latest scan of every share in the list; scannedAt is the newest scan time (empty before the first scan).
export interface OrderBlockBoard {
  rows: OrderBlockBoardRow[];
  scannedAt: string;
}

// AI Discover 2: where the scan stands and the latest ranked list (up to 10, fewer when fewer qualify).
export interface Discover2Note {
  role: string;
  label: string;
  available: boolean;
  score: number | null;
  finding: string;
  concern: string;
}

export interface Discover2Top {
  rank: number;
  symbol: string;
  name: string;
  sector: string;
  price: number | null;
  thesis: string;
  financialEvidence: string[];
  risks: string[];
  notAvailable: string[];
  bear: string;
  base: string;
  bull: string;
  assumptions: string;
  fairValue: number | null;
  entryPrice: number | null;
  score: number | null;
  held: boolean;
  sameSectorHeld: number;
  notes: Discover2Note[];
}

export interface Discover2Stock {
  symbol: string;
  name: string;
  sector: string;
  status: string;
  screenScore: number | null;
  note: string;
}

export interface Discover2List {
  status: string;
  note: string;
  universe: number;
  collected: number;
  shortlisted: number;
  researched: number;
  agentReady: boolean;
  scanId: string | null;
  updatedAt: string | null;
  top: Discover2Top[];
  shortlist: Discover2Stock[];
}

// One movie of the Upload Movie list (MovieDto): sizes in bytes, times in IST; status is uploading, ready, archived, failed or deleted.
export interface Movie {
  id: string;
  title: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedBytes: number;
  width: number | null;
  height: number | null;
  videoCodec: string | null;
  sourceType: "file" | "link";
  status: "uploading" | "ready" | "archived" | "failed" | "deleted";
  errorText: string | null;
  archivedAt: string;
  createdAt: string;
  ownerName: string | null;
  canManage?: boolean;
  youtubeId?: string;
}

// The movies and the movie disk figures (MovieListDto).
export interface MovieList {
  rows: Movie[];
  usedBytes: number;
  quotaBytes: number;
  freeBytes: number;
  maxFileBytes: number;
}

// The ticket for the movie address (MovieTicketDto); baseUrl is empty while that address is not set up.
export interface MovieTicket {
  ticket: string;
  baseUrl: string;
  expiresInSeconds: number;
}

// One person on a party's allow-list, or in the pick list for a new party (MoviePartyMemberDto).
export interface MoviePartyMember {
  userId: string;
  name: string;
  joined: boolean;
}

// An open watch party (MoviePartyDto).
export interface MovieParty {
  id: string;
  movieId: string;
  movieTitle: string;
  youtubeId?: string;
  hostId: string;
  hostName: string;
  status: string;
  host: boolean;
  members: MoviePartyMember[];
}

// The open parties of the caller; movies and invitable are filled for an admin only (MoviePartyListDto).
export interface MoviePartyList {
  parties: MovieParty[];
  movies: Movie[];
  invitable: MoviePartyMember[];
}

// The live state every viewer follows (MoviePartyStateDto): playing or paused at positionSec as of serverTimeMs.
export interface MoviePartyState {
  partyId: string;
  movieId: string;
  status: string;
  playing: boolean;
  positionSec: number;
  serverTimeMs: number;
  version: number;
  viewers: number;
  host: boolean;
  me: string;
  peers: string[];
  signals: MoviePartySignal[];
  source?: string;
}

// One voice set-up message from another member (MoviePartySignalDto): kind is hello, offer, answer, candidate or bye; data is the browser's JSON text.
export interface MoviePartySignal {
  from: string;
  kind: string;
  data: string;
}

// The Tax screen: one tax year, the income found in the user's transactions, what they typed in, and both regimes. Amounts are rupees.
export interface TaxIncomeLine {
  key: string;
  label: string;
  note: string | null;
  amount: number;
  count: number;
  counted: boolean;
}

export interface TaxRegime {
  regime: "new" | "old";
  grossIncome: number;
  standardDeduction: number;
  exemptions: number;
  deductions: number;
  taxableIncome: number;
  slabTax: number;
  rebate: number;
  gainsTax: number;
  surcharge: number;
  cess: number;
  totalTax: number;
  // Tax less what is already paid (TDS and advance tax); negative means a refund.
  payable: number;
}

export interface TaxInputs {
  taxYear: number;
  grossSalary: number | null;
  tdsSalary: number | null;
  professionalTax: number | null;
  hraExemption: number | null;
  tdsOther: number | null;
  advanceTaxPaid: number | null;
  deduction80c: number | null;
  deduction80d: number | null;
  deduction80ccd1b: number | null;
  homeLoanInterest: number | null;
  deductionOther: number | null;
  stcgEquity: number | null;
  ltcgEquity: number | null;
  stcgOther: number | null;
  ltcgOther: number | null;
}

export interface TaxAdvance {
  dueOn: string;
  percent: number;
  amount: number;
  passed: boolean;
}

export interface TaxSummary {
  taxYear: number;
  label: string;
  fromDay: string;
  toDay: string;
  years: number[];
  incomeLines: TaxIncomeLine[];
  inputs: TaxInputs;
  newRegime: TaxRegime;
  oldRegime: TaxRegime;
  betterRegime: "new" | "old";
  taxPaid: number;
  salaryEstimate: boolean;
  ratesVerified: boolean;
  unsortedAmount: number;
  unsortedCount: number;
  advance: TaxAdvance[];
  investments: TaxInvestments;
}

export interface Passkey {
  id: string;
  label: string;
  createdAt: string | null;
  lastUsedAt: string | null;
}

export interface PasskeyList {
  items: Passkey[];
}

// Start of a passkey ceremony: the challenge id to send back, and the browser options as JSON text.
export interface PasskeyStart {
  challengeId: string;
  options: string;
}

export interface TaxHolding {
  accountId: string;
  instrumentId: string;
  longTermFrom: string | null;
  symbol: string;
  name: string | null;
  assetClass: string;
  currency: string;
  accountCurrency: string;
  quantity: number | null;
  investedValue: number | null;
  currentValue: number | null;
  gain: number | null;
  boughtOn: string | null;
  closedOn: string | null;
  term: "long" | "short" | "unknown" | null;
}

// Investments for the Tax screen: totals cover rupee holdings only.
export interface TaxInvestments {
  holdings: TaxHolding[];
  closed: TaxHolding[];
  flows: TaxIncomeLine[];
  invested: number;
  currentValue: number;
  gain: number;
  foreignCount: number;
  unpricedCount: number;
  unknownTermCount: number;
}

// Job search: the user's answers, the search cards built from them, and what a resume suggests.
export interface JobProfile {
  targetRole: string;
  otherRoles: string[];
  experienceYears: number | null;
  skills: string[];
  locations: string[];
  workMode: string;
  expectedSalaryLakh: number | null;
  noticeDays: number | null;
}

export interface JobLink {
  site: "naukri" | "linkedin";
  title: string;
  location: string;
  url: string;
}

export interface JobPosting {
  id: string;
  source: string | null;
  title: string;
  company: string;
  location: string;
  postedOn: string | null;
  url: string;
  score: number;
}

export interface JobAlertResult {
  mails: number;
  jobs: number;
  search: JobSearch;
}

export interface JobSearch {
  profile: JobProfile | null;
  links: JobLink[];
  postings: JobPosting[];
}

export interface JobResumeSuggestion {
  targetRole: string | null;
  experienceYears: number | null;
  skills: string[];
}

// Video ideas: topics for the owner's explainer videos, gathered by the AI agent from what people search and the week's money news, or typed by the owner (origin manual).
// kind suggest: a phrase people type in YouTube's search box (url = YouTube's results for it). kind video: a much watched video. kind search: a search trending on Google.
export interface VideoIdeaSource {
  kind: "news" | "date" | "video" | "search" | "suggest";
  title: string;
  publisher: string | null;
  url: string | null;
  date: string | null;
  views?: number | null;
}

// How much an idea is in demand now: counted facts and the level worked out from them. videoData = the YouTube figures are part of it.
export interface VideoIdeaTrend {
  level: "high" | "medium" | "low";
  score: number;
  videoData: boolean;
  stories: number | null;
  storyDays: number;
  topStories: number;
  search: string;
  deadlineDays: number | null;
  videos7: number | null;
  views7: number | null;
  videos30: number | null;
  bigChannels30: number | null;
  topVideoTitle: string | null;
  topVideoChannel: string | null;
  topVideoUrl: string | null;
  topVideoViews: number | null;
}

export interface VideoIdea {
  id: string;
  title: string;
  angle: string;
  whyNow: string | null;
  format: "long" | "short";
  urgency: "this_week" | "this_month" | "evergreen";
  status: "proposed" | "approved" | "rejected" | "expired" | "built" | "uploaded";
  origin: "ai" | "manual";
  foundOn: string;
  plannedOn: string | null;
  videoId: string | null;
  // When YouTube makes the uploaded video public (UTC); empty when no time was set.
  publishAt?: string | null;
  // Empty for the owner's own idea and for one gathered before trends were counted.
  trend?: VideoIdeaTrend | null;
  sources: VideoIdeaSource[];
}

// One line of a channel report: a day (yyyy-MM-dd), a search or a place people came from, and its count. items = the videos or posts that came out on that day.
export interface ChannelCount {
  label: string;
  count: number;
  items?: number;
}

// The numbers of the whole YouTube channel or of the blog. days = what each counted day added, oldest first; late = the last count is more than a day old.
export interface ChannelReport {
  source: "youtube" | "blog";
  countedAt: string;
  late: boolean;
  items: number;
  views: number;
  views7: number;
  likes: number | null;
  comments: number | null;
  // Empty until the first count that has it.
  subscribers?: number | null;
  googleClicks: number | null;
  googleShown: number | null;
  days: ChannelCount[];
  searches: ChannelCount[];
  origins: ChannelCount[];
}

// One YouTube channel of the user. languages: codes, the first is the language of the sound. Days are weekdays, 1 = Monday to 7 = Sunday; times are HH:mm in India.
export interface VideoChannel {
  id: string;
  title: string;
  youtubeChannelId: string | null;
  topic: string;
  descriptionLine: string;
  cartoon: boolean;
  longTime: string;
  shortTime: string;
  active: boolean;
  languages: string[];
  // Empty = the AI uses its own list of money words.
  searchWords: string[];
  // The countries whose people the videos are for (IN, US, GB, CA, AU), the main one first.
  countries?: string[];
  longDays: number[];
  shortDays: number[];
  // Only in the list of channels.
  ideasToDecide?: number | null;
  nextVideoOn?: string | null;
  nextVideoAt?: string | null;
  // The YouTube sign-in the app keeps for the channel: its state only, never the sign-in. Empty = none kept.
  youtubeSignin?: "ok" | "ended" | null;
  // upload, manage, numbers.
  youtubeRights?: string[];
  // yyyy-MM-ddTHH:mm in India.
  youtubeSigninAt?: string | null;
  youtubeCheckedAt?: string | null;
  // The channel's own blog: a post for each video, the chosen blog, and the state of its sign-in like YouTube's.
  blogOn?: boolean;
  blogId?: string | null;
  blogUrl?: string | null;
  blogName?: string | null;
  blogSignin?: "ok" | "ended" | null;
  blogSigninAt?: string | null;
  blogCheckedAt?: string | null;
  // The laptop writes this channel's blog posts, so the switch stays off here.
  blogLaptop?: boolean;
  // The blog's fixed topics (empty = any), whether the sign-in also reaches Google Search, and the app's last SEO run.
  blogTopics?: string[];
  blogSearch?: boolean;
  blogSeo?: ChannelBlogSeo | null;
}

// One point of an online post that needs new text.
export interface ChannelBlogFix {
  title: string;
  url: string;
  point: string;
}

// What the app's own SEO run found for a channel's blog. Times are yyyy-MM-ddTHH:mm in India.
export interface ChannelBlogSeo {
  ranAt: string | null;
  // false = the run could not read the blog; the figures are then from the run before.
  ok: boolean;
  note: string | null;
  online: number;
  linked: number;
  sitemapAt: string | null;
  asked: number;
  listed: number;
  googleNote: string | null;
  toFix: ChannelBlogFix[];
  listedUrls: string[];
}

// A blog of the Google account connected for a channel.
export interface ChannelBlog {
  id: string;
  name: string;
  url: string;
}

// A video of the channel on YouTube with the state of its blog post. Times are yyyy-MM-ddTHH:mm in India.
export interface ChannelBlogPost {
  title: string;
  state: "none" | "failed" | "checked" | "sent";
  url: string | null;
  videoAt: string | null;
  onlineAt: string | null;
  online: boolean;
  linkAdded: boolean;
  // The points to repair after a failed check.
  points: number;
}

// One key an AI tool uses for the video part. The key itself is never sent after it is made, only hint (its last 4 letters).
// channelIds empty = every channel of the user. Times are yyyy-MM-ddTHH:mm in India.
export interface AiKey {
  id: string;
  name: string;
  hint: string | null;
  channelIds: string[];
  channelNames: string[];
  createdAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  cut: boolean;
  callsToday: number;
}

// One call an AI made with a key. ok false = refused, note says why. calledAt is yyyy-MM-ddTHH:mm:ss in India.
export interface AiKeyCall {
  id: string;
  keyId: string;
  keyName: string | null;
  channelId: string | null;
  channelName: string | null;
  ideaId: string | null;
  call: string;
  ok: boolean;
  note: string | null;
  calledAt: string;
}

// Render laptops: the laptops with their health and history, and the open video. newKey is filled only in the answer to a create.
// The Characters screen: one call, answered as { ok, note, data }.
export interface CharacterVersion { version: number; state: string; changes: string; note: string; progress: string; laptop: string; at: string; files: string[] }
// A form beside the normal one, such as "Power": when videos use it and what is different. Its files are f2-front, f3-model and so on.
export interface CharacterForm { name: string; when: string; look: string }
export type CharacterField = "kind" | "age" | "looks" | "clothes" | "colours" | "carries" | "role" | "power" | "famousFor" | "personality" | "line" | "family" | "speaks" | "voice" | "style" | "never";
export interface VideoCharacter { id: string; name: string; details: Partial<Record<CharacterField, string>> & { forms?: CharacterForm[] }; versions: CharacterVersion[]; channels?: string[]; refs?: string[]; refsNoAi?: string[]; models?: { form: number; name: string; size: number; madeWith: string; credit: string; at: string }[]; trial?: CharacterTrial | null }
// Three AI clips of a character, made on a designer laptop from the owner's images. clips = the numbers that arrived; result = what the laptop measured.
export interface CharacterTrialClip { n?: number; shot?: string; seconds?: number; pictures?: number; picturesASecond?: number; minutes?: number; peakMemoryGb?: number; weak?: string }
export interface CharacterTrial {
  state: string; progress: string; note: string; laptop: string; at: string; clips: number[];
  result?: { model?: string; software?: string; card?: string; memory?: string; ram?: string; size?: string; installMinutes?: number; diskGb?: number; fewerPictures?: string; clips?: CharacterTrialClip[] };
}
export interface CharacterAnswer { ok: boolean; note?: string | null; data?: { characters?: VideoCharacter[]; laptops?: { id: string; render: boolean; design: boolean }[]; motions?: { id: string; name: string; size: number }[]; id?: string; mime?: string; bytes?: string; size?: number } }

export interface RenderDone { title: string; part: number; parts: number; state: string; bytes: number; at: string }
export interface RenderLaptop {
  id: string; name: string; hint: string; createdAt?: string | null; lastUsedAt?: string | null; revokedAt?: string | null;
  cut: boolean; online: boolean; health?: Partial<Record<"node" | "chrome" | "ffmpeg" | "gpu" | "freeGb" | "os" | "video", string>>; did: RenderDone[];
}
export interface RenderJob { id: string; title: string; parts: number; width: number; blur: number; list: { part: number; laptop: string; state: string; bytes: number }[] }
export interface RenderView { note?: string | null; data?: { laptops?: RenderLaptop[]; job?: RenderJob | null; newKey?: string } }

// The AI access screen. newKey is filled only in the answer to a create, the one time the key is shown. A request not done says why in note.
export interface AiKeysView {
  note: string | null;
  newKey: string | null;
  address: string | null;
  keys: AiKey[];
  calls: AiKeyCall[];
}

export type VideoGuideKind = "cartoon" | "restrictions" | "creator" | "seo" | "viewer_test" | "lessons";

// One version of one guide of a channel. current = the version the AI reads. body is empty in a list of versions.
export interface VideoGuide {
  id: string;
  channelId: string;
  kind: VideoGuideKind;
  version: number;
  body: string | null;
  savedBy: string | null;
  createdAt: string | null;
  current: boolean;
}

// The Guides screen of one channel: guides = the current version of each kind; versions = every version of the kind asked for, newest first.
export interface VideoGuidesView {
  note: string | null;
  channelId: string | null;
  guides: VideoGuide[];
  versions: VideoGuide[];
}

// The start of Connect with Google for a channel: url is Google's page; a note says why it could not be started.
export interface VideoChannelConnect {
  id?: string | null;
  url?: string | null;
  note?: string | null;
}

// The Channels screen. After a save, savedId is the saved channel; a note says why nothing was saved.
export interface VideoChannelsView {
  note: string | null;
  savedId: string | null;
  channels: VideoChannel[];
  // Only in the answers of the blog calls. blogs is null when the account's blogs were not read.
  blogs?: ChannelBlog[] | null;
  blogPosts?: ChannelBlogPost[];
}

export interface VideoIdeasView {
  // The channel these ideas belong to (none when the user has no channel) and all of the user's channels.
  channelId?: string | null;
  channels?: VideoChannel[];
  agentReady: boolean;
  // A YouTube key is saved and on: a run also counts what people watch.
  youtubeReady: boolean;
  running: boolean;
  lastRunAt: string | null;
  lastRunStatus: "running" | "done" | "failed" | null;
  lastRunNote: string | null;
  lastRunHeadlines: number | null;
  lastRunKept: number | null;
  note: string | null;
  // The day in India (yyyy-MM-dd): the earliest day an idea can be planned for.
  today: string;
  ideas: VideoIdea[];
  // The YouTube report and the blog report, each only once it has been counted.
  reports?: ChannelReport[];
}

// One post of the Rupee Basics blog. onlineAt = when it goes or went online; html comes only with an opened post.
export interface BlogPost {
  slug: string;
  title: string;
  labels: string[];
  url: string;
  videoId: string | null;
  // The video is a Short (upright).
  videoTall: boolean;
  online: boolean;
  onlineAt: string;
  // The whole text when one post is opened; in the list only its first paragraph.
  html?: string | null;
  // The channel whose blog the post is on.
  channelId?: string | null;
  channelTitle?: string | null;
}
