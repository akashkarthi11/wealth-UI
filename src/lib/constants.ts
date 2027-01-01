// The one place for fixed values: bases, endpoints, routes, messages. Screens and routes import these and never write them out.

// Browser side: the only base is our own origin. Endpoints are appended to it.
export const API_BASE = "/api";
// Module calls go through our pass-through route: /bff/<module>/<action>. The token is added on the server.
const BFF_PROXY = "/bff";
export const ENDPOINTS = {
  auth: { login: "/auth/login", register: "/auth/register", logout: "/auth/logout", me: "/auth/me", passkeyStart: "/auth/passkey/start", passkeyFinish: "/auth/passkey/finish" },
  passkeys: { registerStart: `${BFF_PROXY}/passkeys/register/start`, registerFinish: `${BFF_PROXY}/passkeys/register/finish`, list: `${BFF_PROXY}/passkeys/list`, remove: `${BFF_PROXY}/passkeys/remove` },
  health: "/health",
  aiChatStream: "/ai-chat/stream",
  broker: { status: `${BFF_PROXY}/broker/status`, save: `${BFF_PROXY}/broker/save`, test: `${BFF_PROXY}/broker/test`, fetch: `${BFF_PROXY}/broker/fetch`, fetchAll: `${BFF_PROXY}/broker/fetch-all`, history: `${BFF_PROXY}/broker/history`, historyStatus: `${BFF_PROXY}/broker/history-status`, remove: `${BFF_PROXY}/broker/remove`, values: `${BFF_PROXY}/broker/values` },
  advisor: { list: `${BFF_PROXY}/advisor/stocks/list`, run: `${BFF_PROXY}/advisor/stocks/run`, runAll: `${BFF_PROXY}/advisor/stocks/run-all`, detail: `${BFF_PROXY}/advisor/stocks/detail`, scorecard: `${BFF_PROXY}/advisor/stocks/scorecard`, discover: `${BFF_PROXY}/advisor/stocks/discover` },
  life: { view: `${BFF_PROXY}/life/view`, plan: `${BFF_PROXY}/life/plan`, plannerView: `${BFF_PROXY}/life/planner/view`, plannerCalc: `${BFF_PROXY}/life/planner/calc`, plannerSave: `${BFF_PROXY}/life/planner/save`, plannerDelete: `${BFF_PROXY}/life/planner/delete` },
  evidence: { collect: `${BFF_PROXY}/advisor/evidence/collect`, status: `${BFF_PROXY}/advisor/evidence/status`, list: `${BFF_PROXY}/advisor/evidence/list` },
  upstox: { status: `${BFF_PROXY}/upstox/status`, save: `${BFF_PROXY}/upstox/save`, session: `${BFF_PROXY}/upstox/session`, fetch: `${BFF_PROXY}/upstox/fetch`, remove: `${BFF_PROXY}/upstox/remove` },
  tax: { summary: `${BFF_PROXY}/tax/summary`, saveInputs: `${BFF_PROXY}/tax/inputs/save`, saveHoldingDate: `${BFF_PROXY}/tax/holding-date/save` },
  blog: { view: `${BFF_PROXY}/blog/view`, post: `${BFF_PROXY}/blog/post` },
  videoIdeas: { view: `${BFF_PROXY}/video-ideas/view`, gather: `${BFF_PROXY}/video-ideas/gather`, decide: `${BFF_PROXY}/video-ideas/decide`, add: `${BFF_PROXY}/video-ideas/add`, channels: `${BFF_PROXY}/video-ideas/channels`, saveChannel: `${BFF_PROXY}/video-ideas/channels/save`, checkChannelYoutube: `${BFF_PROXY}/video-ideas/channels/youtube/check`, forgetChannelYoutube: `${BFF_PROXY}/video-ideas/channels/youtube/forget`, removeChannel: `${BFF_PROXY}/video-ideas/channels/remove`,
    connectChannelYoutube: `${BFF_PROXY}/video-ideas/channels/youtube/connect-url`, finishChannelYoutube: `${BFF_PROXY}/video-ideas/channels/youtube/connect-finish`,
    connectChannelBlog: `${BFF_PROXY}/video-ideas/channels/blog/connect-url`, finishChannelBlog: `${BFF_PROXY}/video-ideas/channels/blog/connect-finish`, setChannelBlog: `${BFF_PROXY}/video-ideas/channels/blog/set`,
    channelBlogs: `${BFF_PROXY}/video-ideas/channels/blog/blogs`, channelBlogPosts: `${BFF_PROXY}/video-ideas/channels/blog/posts`, checkChannelBlog: `${BFF_PROXY}/video-ideas/channels/blog/check`, forgetChannelBlog: `${BFF_PROXY}/video-ideas/channels/blog/forget`,
    runChannelBlogSeo: `${BFF_PROXY}/video-ideas/channels/blog/seo`,
    aiKeys: `${BFF_PROXY}/video-ideas/ai-keys`, createAiKey: `${BFF_PROXY}/video-ideas/ai-keys/create`, cutAiKey: `${BFF_PROXY}/video-ideas/ai-keys/revoke`, removeAiKey: `${BFF_PROXY}/video-ideas/ai-keys/remove`, aiKeyCalls: `${BFF_PROXY}/video-ideas/ai-keys/calls`,
    characters: `${BFF_PROXY}/video-ideas/characters`, renderLaptops: `${BFF_PROXY}/video-ideas/render-laptops`, createRenderLaptop: `${BFF_PROXY}/video-ideas/render-laptops/create`, cutRenderLaptop: `${BFF_PROXY}/video-ideas/render-laptops/revoke`, removeRenderLaptop: `${BFF_PROXY}/video-ideas/render-laptops/remove`, renderCloud: `${BFF_PROXY}/video-ideas/render-laptops/cloud`,
    guides: `${BFF_PROXY}/video-ideas/guides`, saveGuide: `${BFF_PROXY}/video-ideas/guides/save`, restoreGuide: `${BFF_PROXY}/video-ideas/guides/restore` },
  jobSearch: { get: `${BFF_PROXY}/jobs/get`, save: `${BFF_PROXY}/jobs/save`, clear: `${BFF_PROXY}/jobs/clear`, hide: `${BFF_PROXY}/jobs/hide`, fetchAlerts: `${BFF_PROXY}/jobs/alerts/fetch`, parseResume: `${BFF_PROXY}/jobs/resume/parse` },
  rewards: { view: `${BFF_PROXY}/rewards/view`, offers: `${BFF_PROXY}/rewards/offers`, saveOffer: `${BFF_PROXY}/rewards/offers/save`, deleteOffer: `${BFF_PROXY}/rewards/offers/delete` },
  stocks: { search: `${BFF_PROXY}/stocks/search` },
  zerodha: { status: `${BFF_PROXY}/zerodha/status`, save: `${BFF_PROXY}/zerodha/save`, session: `${BFF_PROXY}/zerodha/session`, fetch: `${BFF_PROXY}/zerodha/fetch`, remove: `${BFF_PROXY}/zerodha/remove` },
  indstocks: { status:`${BFF_PROXY}/indstocks/status`, save: `${BFF_PROXY}/indstocks/save`, test: `${BFF_PROXY}/indstocks/test`, remove: `${BFF_PROXY}/indstocks/remove` },
  groww: { status: `${BFF_PROXY}/groww/status`, save: `${BFF_PROXY}/groww/save`, test: `${BFF_PROXY}/groww/test`, remove: `${BFF_PROXY}/groww/remove` },
  admin: {
    rolesList: `${BFF_PROXY}/admin/roles/list`,
    updateMenus: `${BFF_PROXY}/admin/roles/update-menus`,
    recordsList: `${BFF_PROXY}/admin/records/list`,
    createRole: `${BFF_PROXY}/admin/roles/create`,
    apiUsageList: `${BFF_PROXY}/advisor/api-usage/list`,
    jvmStatus: `${BFF_PROXY}/system/jvm/status`,
    jvmCompact: `${BFF_PROXY}/system/jvm/compact`,
    providersList: `${BFF_PROXY}/admin/connections/list`,
    providersSave: `${BFF_PROXY}/admin/connections/save`,
    providersTest: `${BFF_PROXY}/admin/connections/test`,
    providersRemove: `${BFF_PROXY}/admin/connections/remove`,
    providersFetch: `${BFF_PROXY}/admin/connections/fetch`,
    usersList: `${BFF_PROXY}/admin/users/list`,
    setUserRole: `${BFF_PROXY}/admin/users/set-role`,
    setUserActive: `${BFF_PROXY}/admin/users/set-active`,
    removeUser: `${BFF_PROXY}/admin/users/remove`,
  },
  connections: {
    bff: { get: `/connections/bff/get`, update: `/connections/bff/update`, reset: `/connections/bff/reset` },
    bss: { get: `${BFF_PROXY}/admin/connections/bss/get`, update: `${BFF_PROXY}/admin/connections/bss/update`, reset: `${BFF_PROXY}/admin/connections/bss/reset` },
    overview: `${BFF_PROXY}/admin/connections/overview`,
  },
  environment: {
    redis: { get: `${BFF_PROXY}/admin/environment/redis/get`, update: `${BFF_PROXY}/admin/environment/redis/update`, reset: `${BFF_PROXY}/admin/environment/redis/reset`, active: `${BFF_PROXY}/admin/environment/redis/active` },
    postgres: { get: `${BFF_PROXY}/admin/environment/postgres/get`, update: `${BFF_PROXY}/admin/environment/postgres/update`, reset: `${BFF_PROXY}/admin/environment/postgres/reset`, active: `${BFF_PROXY}/admin/environment/postgres/active` },
    postgresStandby: { get: `${BFF_PROXY}/admin/environment/postgres-standby/get`, active: `${BFF_PROXY}/admin/environment/postgres-standby/active` },
    kafka: { get: `${BFF_PROXY}/admin/environment/kafka/get`, update: `${BFF_PROXY}/admin/environment/kafka/update`, reset: `${BFF_PROXY}/admin/environment/kafka/reset`, active: `${BFF_PROXY}/admin/environment/kafka/active`, refresh: `${BFF_PROXY}/admin/environment/kafka/refresh-time` },
  },
  evidenceJob: { get: `${BFF_PROXY}/admin/environment/jobs/evidence/get`, update: `${BFF_PROXY}/admin/environment/jobs/evidence/update`, reset: `${BFF_PROXY}/admin/environment/jobs/evidence/reset` },
  interestJob: { get: `${BFF_PROXY}/admin/environment/jobs/interest/get`, update: `${BFF_PROXY}/admin/environment/jobs/interest/update`, reset: `${BFF_PROXY}/admin/environment/jobs/interest/reset` },
  researchJob: { get: `${BFF_PROXY}/admin/environment/jobs/research/get`, update: `${BFF_PROXY}/admin/environment/jobs/research/update`, reset: `${BFF_PROXY}/admin/environment/jobs/research/reset` },
  discoveryJob: { get: `${BFF_PROXY}/admin/environment/jobs/discovery/get`, update: `${BFF_PROXY}/admin/environment/jobs/discovery/update`, reset: `${BFF_PROXY}/admin/environment/jobs/discovery/reset` },
  kafkaClusters: { get: `${BFF_PROXY}/admin/environment/kafka/clusters/get`, save: `${BFF_PROXY}/admin/environment/kafka/clusters/save`, remove: `${BFF_PROXY}/admin/environment/kafka/clusters/delete`, purpose: `${BFF_PROXY}/admin/environment/kafka/purposes/set` },
  databaseCopyJob: { get: `${BFF_PROXY}/admin/environment/jobs/database-copy/get`, update: `${BFF_PROXY}/admin/environment/jobs/database-copy/update`, reset: `${BFF_PROXY}/admin/environment/jobs/database-copy/reset` },
  gmailJobs: { get: `${BFF_PROXY}/admin/environment/jobs/gmail/get`, update: `${BFF_PROXY}/admin/environment/jobs/gmail/update`, reset: `${BFF_PROXY}/admin/environment/jobs/gmail/reset` },
  allJobs: { get: `${BFF_PROXY}/admin/environment/jobs/all/get`, update: `${BFF_PROXY}/admin/environment/jobs/all/update` },
  jobs: { get: `${BFF_PROXY}/admin/environment/jobs/get`, update: `${BFF_PROXY}/admin/environment/jobs/update`, reset: `${BFF_PROXY}/admin/environment/jobs/reset` },
  signupCode: { get: `${BFF_PROXY}/admin/environment/signup/get`, update: `${BFF_PROXY}/admin/environment/signup/update`, close: `${BFF_PROXY}/admin/environment/signup/close`, reset: `${BFF_PROXY}/admin/environment/signup/reset` },
  finvu: {
    config: `${BFF_PROXY}/aa/finvu/config`,
    consentRequest: `${BFF_PROXY}/aa/finvu/consent/request`,
    consentStatus: `${BFF_PROXY}/aa/finvu/consent/status`,
    fiRequest: `${BFF_PROXY}/aa/finvu/fi/request`,
    fiStatus: `${BFF_PROXY}/aa/finvu/fi/status`,
    fiFetch: `${BFF_PROXY}/aa/finvu/fi/fetch`,
  },
  users: { passwordReset: `${BFF_PROXY}/customers/users/password/reset`, profileSave: `${BFF_PROXY}/customers/users/profile/save`, passwordChange: `${BFF_PROXY}/customers/users/password/change`, accountDelete: `${BFF_PROXY}/customers/users/account/delete` },
  bills: {
    alerts: `${BFF_PROXY}/bills/alerts`,
    confirm: `${BFF_PROXY}/bills/alerts/confirm`,
    skip: `${BFF_PROXY}/bills/alerts/skip`,
    subscriptions: `${BFF_PROXY}/bills/subscriptions`,
    saveSubscription: `${BFF_PROXY}/bills/subscriptions/save`,
    subscriptionStatus: `${BFF_PROXY}/bills/subscriptions/status`,
    subscriptionPayments: `${BFF_PROXY}/bills/subscriptions/payments`,
    subscriptionLink: `${BFF_PROXY}/bills/subscriptions/link`,
    subscriptionSkip: `${BFF_PROXY}/bills/subscriptions/skip`,
  },
  interest: {
    view: `${BFF_PROXY}/interest/view`,
    accountUpdate: `${BFF_PROXY}/interest/accounts/update`,
  },
  accounts: {
    list: `${BFF_PROXY}/accounts/list`,
    refresh: `${BFF_PROXY}/accounts/refresh`,
    netWorthHistory: `${BFF_PROXY}/accounts/net-worth/history`,
    detail: `${BFF_PROXY}/accounts/detail`,
    subtypes: `${BFF_PROXY}/accounts/subtypes`,
    create: `${BFF_PROXY}/accounts/create`,
    recordBalance: `${BFF_PROXY}/accounts/balances/record`,
    fdTermsUpdate: `${BFF_PROXY}/accounts/fd-terms/update`,
    billingUpdate: `${BFF_PROXY}/accounts/billing/update`,
    cardUpdate: `${BFF_PROXY}/accounts/card/update`,
    update: `${BFF_PROXY}/accounts/update`,
    close: `${BFF_PROXY}/accounts/close`,
    reopen: `${BFF_PROXY}/accounts/reopen`,
    splitsList: `${BFF_PROXY}/accounts/splits/list`,
  },
  discover2: { list: `${BFF_PROXY}/discover2/list`, settingsGet: `${BFF_PROXY}/discover2/settings/get`, settingsUpdate: `${BFF_PROXY}/discover2/settings/update`, settingsReset: `${BFF_PROXY}/discover2/settings/reset` },
  orderBlocks: { scan: `${BFF_PROXY}/investments/order-blocks/scan`, board: `${BFF_PROXY}/investments/order-blocks/board` },
  movies: {
    list: `${BFF_PROXY}/movies/list`,
    action: `${BFF_PROXY}/movies/action`,
    uploadStart: `${BFF_PROXY}/movies/upload/start`,
    uploadComplete: (id: string) => `${BFF_PROXY}/movies/upload/${id}/complete`,
    link: `${BFF_PROXY}/movies/upload/link`,
    ticket: `${BFF_PROXY}/movies/ticket`,
    stream: "/api/movie-stream",
    partyList: `${BFF_PROXY}/movies/party/list`,
    partyCreate: `${BFF_PROXY}/movies/party/create`,
    partyJoin: `${BFF_PROXY}/movies/party/join`,
    partyState: `${BFF_PROXY}/movies/party/state`,
    partyControl: `${BFF_PROXY}/movies/party/control`,
    partyClose: `${BFF_PROXY}/movies/party/close`,
    partySignal: `${BFF_PROXY}/movies/party/signal`,
  },
  investments: { list: `${BFF_PROXY}/investments/list`, priceHistory: `${BFF_PROXY}/investments/price-history`, priceCloses: `${BFF_PROXY}/investments/price-closes`, refresh: `${BFF_PROXY}/investments/refresh`, saveHolding: `${BFF_PROXY}/investments/holdings/save`, closeHolding: `${BFF_PROXY}/investments/holdings/close`, bondList: `${BFF_PROXY}/investments/bond/list`, bondLookup: `${BFF_PROXY}/investments/bond/lookup`, bondSave: `${BFF_PROXY}/investments/bond/save` },
  people: { repaymentDecide: `${BFF_PROXY}/people/repayments/decide`, aliasOptions: `${BFF_PROXY}/people/aliases/options`, aliasLink: `${BFF_PROXY}/people/aliases/link`, list: `${BFF_PROXY}/people/list`, refresh: `${BFF_PROXY}/people/refresh`, splitCreate: `${BFF_PROXY}/people/splits/create`, splitCancel: `${BFF_PROXY}/people/splits/cancel`, entryCreate: `${BFF_PROXY}/people/entries/create`, sharePaid: `${BFF_PROXY}/people/shares/paid`, roundOff: `${BFF_PROXY}/people/roundoff`, recordsUpdate: `${BFF_PROXY}/people/records/update`, personSave: `${BFF_PROXY}/people/persons/save`, shareUpdate: `${BFF_PROXY}/people/share/update`, reminderEmail: `${BFF_PROXY}/people/reminders/email`, reminderSms: `${BFF_PROXY}/people/reminders/sms`, reminderSmsCancel: `${BFF_PROXY}/people/reminders/sms/cancel`, reminderSmsTest: `${BFF_PROXY}/people/reminders/sms/test`, mergePeople: `${BFF_PROXY}/people/persons/merge`, commentCreate: `${BFF_PROXY}/people/comments/create`, entryNote: `${BFF_PROXY}/people/entries/note`, requestDecide: `${BFF_PROXY}/people/requests/decide` },
  sms: {
    config: "/sms-config",
    deviceCreate: `${BFF_PROXY}/sms/device/create`,
    deviceList: `${BFF_PROXY}/sms/device/list`,
    deviceRevoke: `${BFF_PROXY}/sms/device/revoke`,
    sendersList: `${BFF_PROXY}/sms/senders/list`,
    sendersDecide: `${BFF_PROXY}/sms/senders/decide`,
    sendersAdd: `${BFF_PROXY}/sms/senders/add`,
    sendersUpdate: `${BFF_PROXY}/sms/senders/update`,
    sendersDelete: `${BFF_PROXY}/sms/senders/delete`,
  },
  claudeWork: { list: `${BFF_PROXY}/claude-work/list`, add: `${BFF_PROXY}/claude-work/add`, stop: `${BFF_PROXY}/claude-work/stop` },
  transactions: { list: `${BFF_PROXY}/transactions/list`, categorySimilar: `${BFF_PROXY}/transactions/category/similar`, categorySet: `${BFF_PROXY}/transactions/category/set`, categoryRules: `${BFF_PROXY}/transactions/category/rules`, categoryRuleDelete: `${BFF_PROXY}/transactions/category/rule/delete`, categoryRename: `${BFF_PROXY}/transactions/category/rename`, refresh: `${BFF_PROXY}/transactions/refresh`, create: `${BFF_PROXY}/transactions/create`, remove: `${BFF_PROXY}/transactions/delete`, summary: `${BFF_PROXY}/transactions/summary`, workflowList: `${BFF_PROXY}/transactions/workflow/list`, workflowDecide: `${BFF_PROXY}/transactions/workflow/decide`, workflowJudge: `${BFF_PROXY}/transactions/workflow/judge` },
  gmail: {
    status: `${BFF_PROXY}/gmail/status`,
    connectUrl: `${BFF_PROXY}/gmail/connect-url`,
    connectFinish: `${BFF_PROXY}/gmail/connect-finish`,
    test: `${BFF_PROXY}/gmail/test`,
    testMailbox: `${BFF_PROXY}/gmail/test-mailbox`,
    disconnectMailbox: `${BFF_PROXY}/gmail/disconnect-mailbox`,
    disconnect: `${BFF_PROXY}/gmail/disconnect`,
    appSave: `${BFF_PROXY}/gmail/app-save`,
    appRemove: `${BFF_PROXY}/gmail/app-remove`,
    fetch: `${BFF_PROXY}/gmail/fetch`,
    pending: `${BFF_PROXY}/gmail/pending`,
    review: `${BFF_PROXY}/gmail/review`,
    autoSave: `${BFF_PROXY}/gmail/auto-save`,
    statementSave: `${BFF_PROXY}/gmail/statement-save`,
    statementClear: `${BFF_PROXY}/gmail/statement-clear`,
    statementReveal: `${BFF_PROXY}/gmail/statement-reveal`,
    statements: `${BFF_PROXY}/gmail/statements`,
    statementList: `${BFF_PROXY}/gmail/statement-list`,
    statementHistory: `${BFF_PROXY}/gmail/statement-history`,
    statementUpload: `${BFF_PROXY}/gmail/statement-upload`,
    statementRetry: `${BFF_PROXY}/gmail/statement-retry`,
    statementDownload: `${BFF_PROXY}/gmail/statement-download`,
    statementAi: `${BFF_PROXY}/gmail/statement-ai`,
    statementAccept: `${BFF_PROXY}/gmail/statement-accept`,
    statementRows: `${BFF_PROXY}/gmail/statement-rows`,
    syncStart: `${BFF_PROXY}/gmail/sync-start`,
    syncStatus: `${BFF_PROXY}/gmail/sync-status`,
  },
} as const;

// Page routes.
export const ROUTES = { login: "/login", signup: "/signup", overview: "/overview", banks: "/banks", transactions: "/transactions", investments: "/investments", stockAdvisor: "/investments/stock-advisor", priceHistory: "/investments/price-history", people: "/people", settings: "/settings", records: "/settings/records", myConnections: "/my-connections", interest: "/interest", alerts: "/alerts", subscriptions: "/subscriptions", rewards: "/rewards", tax: "/tax", jobs: "/jobs", videoIdeas: "/video-ideas", blog: "/blog", aiDiscover: "/ai-discover", aiLife: "/ai-life", orderBlocks: "/order-blocks", movies: "/relax", partyWatch: "/relax-party", aiDiscover2: "/ai-discover-2", connectionHealth: "/settings/connection-health", dataQuality: "/data-quality" } as const;

// Where Google sends the browser back to after the Gmail consent; it must be registered on the Google OAuth client.
export const GMAIL_CALLBACK_PATH = `${ROUTES.myConnections}/gmail/callback`;
// Google returns to the same address for Connect with Google on Channels; the server marks that state so the page can tell the two apart.
export const YOUTUBE_STATE_MARK = "yt.";
export const BLOG_STATE_MARK = "blog.";
export const GOOGLE_SIGNIN_ROOT = "https://accounts.google.com/";

// One account's page: /banks/<id>.
export const bankRoute = (accountId: string) => `${ROUTES.banks}/${accountId}`;

// The menu keys the pages built so far check (the keys are rows of the table wealth_menus; what the menu shows, its order and route come from there).
export const MENU = { overview: "overview", banks: "banks", investments: "investments", lending: "lending", transactions: "transactions", myConnections: "my-connections", dataQuality: "data-quality", statementHistory: "statement-history", connectionHealth: "connection-health", records: "records", settings: "settings", settingsMenus: "settings-menus", settingsUsers: "settings-users", settingsPassword: "settings-password", settingsConnections: "settings-connections", settingsSmsSenders: "settings-sms-senders", settingsClaudeWork: "settings-claude-work", settingsJvm: "settings-jvm", settingsApiUsage: "settings-api-usage", settingsEnvironment: "settings-environment", interest: "interest", alerts: "alerts", subscriptions: "subscriptions", rewards: "rewards", tax: "tax", jobs: "jobs", videoIdeas: "video-ideas", blog: "blog", aiDiscover: "ai-discover", aiLife: "ai-life", aiDiscover2: "ai-discover-2", orderBlocks: "order-blocks", movies: "movies", partyWatch: "party-watch" } as const;

export const ROLE = { admin: "admin", user: "user", demo: "demo" } as const;

// Pages about the account itself. All but the profile open without sign-in; Google Play links to deleteAccount.
export const ACCOUNT_ROUTES = { profile: "/profile", privacy: "/privacy", deleteAccount: "/delete-account", accountDeleted: "/account-deleted" } as const;
// Where a person writes to have an account deleted that they cannot sign in to. Empty until the owner names one.
export const PRIVACY_CONTACT = "";

// Server side only: paths under the BFF base (the address itself is WEALTH_BFF_URL, read once in bff.ts).
export const BFF_API_PREFIX = "/wealth/api/v1/";
export const BFF_PATHS = {
  login: "customers/users/login",
  register: "customers/users/register",
  me: "customers/users/me",
  logout: "customers/users/logout",
  passkeyLoginStart: "passkeys/login/start",
  passkeyLoginFinish: "passkeys/login/finish",
  health: "health",
  menus: "menus/list",
  addressSave: "admin/environment/address/save",
  pick: "internal/settings/pick",
  openMenu: "open/menu",
  openBankRates: "open/bank-rates",
  lendView: "lend-view/view",
  lendPaid: "lend-view/paid",
  lendRemark: "lend-view/remark",
  smsPush: "sms-ingest/push",
  smsBanks: "sms-ingest/banks",
  smsOutbox: "sms-ingest/outbox",
  smsSent: "sms-ingest/sent",
  smsSuggest: "sms-ingest/suggest",
  aiKeyCall: "ai-key/call",
  renderKeyCall: "ai-key/render",
} as const;
// The public page's own routes (no sign-in); they call the BFF from the server with the link's secret in the body.
export const LEND_VIEW_API = { paid: "/api/lend-view/paid", remark: "/api/lend-view/remark" } as const;
// The public blog. Its pages may read /api/open/blog-menu, and the public pages link back to it.
export const BLOG_SITE = "https://rupeekanakku-in.blogspot.com";
// Public pages that have their own page on the blog (menu key = the page's name there, finance-videos/blog-pages): the menu opens that one, which shows ours inside it.
export const BLOG_PAGES: readonly string[] = ["bank-rates", "vda-report"];
export const BFF_ACTUATOR_HEALTH = "/actuator/health";
export const BFF_TIMEOUT_MS = 20000;
// A removal walks every table of the user, so the screen waits longer for it than for a normal save.
export const REMOVE_TIMEOUT_MS = 60000;
export const HEALTH_TIMEOUT_MS = 8000;
// The address check a new server instance makes before its first BFF call waits this long at most.
export const BOOT_PICK_TIMEOUT_MS = 1500;
export const CONNECTION_URL_MAX_LENGTH = 200;
export const SMS_APP_FILE = "/downloads/wealth-sms.apk";
// Used when the server gives no app link.
export const SMS_APP_FALLBACK_URL = "https://github.com/akashkarthi11/wealth-sms-android/releases/download/latest/wealth-sms.apk";
// The Play Store app shows this site in its own web view and ends its user agent with this. It reads the SMS itself, so nothing else is installed.
export const PLAY_APP_AGENT = /\bWealthApp\//;

// Error codes the UI reacts to (BaseError in wealth-common).
export const ERROR_CODE = { invalidRequest: "611", wrongCredentials: "602", tooManyAttempts: "6003" } as const;

// Fixed limits shown to the user (the BSS decides; these only drive the form hints).
export const PASSWORD_MIN_LENGTH = 10;
export const SEARCH_DEBOUNCE_MS = 300;
// How long the Restore button stays after an Ignore.
export const UNDO_TOAST_MS = 10000;

export const MESSAGES = {
  notReachable: "The service is busy or restarting. Please try again in a minute.",
  somethingWrong: "Something went wrong. Please try again.",
  signInRequired: "Please sign in.",
  notFound: "Not found",
  aiChatEmpty: "Type a question first (up to 4000 characters).",
  restarting: "The server is restarting. This takes about a minute. Trying again…",
  stillDown: "The server is still not answering. You are still signed in.",
} as const;

// While the backend restarts, a signed-in user waits on a message and the page asks again every few seconds, instead of being sent to the login page.
export const RESTART_RETRY_MS = 4000;
export const RESTART_GIVE_UP_MS = 90000;

// The movie server by its plain IP address (http, so a browser only plays it when the page is also http, and the port must be open to the outside).
export const MOVIE_IP_BASE = "http://140.245.200.17:8081";

// The movie server through an SSH tunnel on this computer (ssh -L 18081:10.0.1.54:8081 to the BFF server); for testing from a local screen.
export const MOVIE_TUNNEL_BASE = "http://127.0.0.1:18081";
