// The UPI ID shape the BSS accepts (the same rule as the profile), and the links built from it. Nothing here is sent anywhere: the link carries only what the owner chose to share.
export const UPI_ID = /^[A-Za-z0-9._-]{2,}@[A-Za-z][A-Za-z0-9]{1,}$/;

export interface PayRequest {
  upiId: string;
  name: string;
  amount: number | null;
  note: string;
}

const money = (amount: number) => amount.toFixed(2);

// upi://pay?...: opens a UPI app on the phone (and is what a UPI app's scanner reads from the QR code).
export function upiUri(request: PayRequest): string {
  // The UPI address keeps its @ as it is: some UPI apps do not decode %40 when a link opens them (a QR scanner does).
  const parts = [`pa=${encodeURIComponent(request.upiId).replace(/%40/g, "@")}`];
  if (request.name) parts.push(`pn=${encodeURIComponent(request.name)}`);
  if (request.amount !== null && request.amount > 0) parts.push(`am=${money(request.amount)}`);
  parts.push("cu=INR");
  if (request.note) parts.push(`tn=${encodeURIComponent(request.note)}`);
  return `upi://pay?${parts.join("&")}`;
}

// The same details on a Wealth page (/pay) that opens as a normal web link in WhatsApp or SMS and has one button for the UPI app.
export function payPageUrl(origin: string, request: PayRequest): string {
  const parts = [`pa=${encodeURIComponent(request.upiId)}`];
  if (request.name) parts.push(`pn=${encodeURIComponent(request.name)}`);
  if (request.amount !== null && request.amount > 0) parts.push(`am=${money(request.amount)}`);
  if (request.note) parts.push(`tn=${encodeURIComponent(request.note)}`);
  return `${origin}/pay?${parts.join("&")}`;
}

export interface PayApp {
  name: string;
  href: string;
}

// One link per well-known UPI app, from the same details: iPhone has no app chooser for upi:// links, so the page offers the apps by name. Android gets an intent link that names the app's package.
export function payApps(request: PayRequest, android: boolean): PayApp[] {
  const query = upiUri(request).slice("upi://pay?".length);
  const apps = [
    { name: "GPay", ios: `gpay://upi/pay?${query}`, scheme: "tez", host: "upi/pay", pkg: "com.google.android.apps.nbu.paisa.user" },
    { name: "PhonePe", ios: `phonepe://pay?${query}`, scheme: "phonepe", host: "pay", pkg: "com.phonepe.app" },
    { name: "Paytm", ios: `paytmmp://pay?${query}`, scheme: "paytmmp", host: "pay", pkg: "net.one97.paytm" },
    { name: "BHIM", ios: `bhim://pay?${query}`, scheme: "upi", host: "pay", pkg: "in.org.npci.upiapp" },
  ];
  return apps.map((app) => ({ name: app.name, href: android ? `intent://${app.host}?${query}#Intent;scheme=${app.scheme};package=${app.pkg};end` : app.ios }));
}
