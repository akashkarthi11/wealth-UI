import { NextResponse } from "next/server";

import { MESSAGES } from "@/lib/constants";
import { getToken } from "@/lib/session";

// What the SMS card on Connections needs from the server's environment, for a signed-in user:
// - address: the website address the phone app connects to (WEALTH_PUBLIC_URL, for example https://wealth.example.com). Without it the address the browser used is given, which a phone cannot reach from localhost.
// - appUrl: where the Wealth SMS app file is downloaded from: WEALTH_SMS_APP_URL when set, else the file this website serves itself (public/downloads/wealth-sms.apk). The card checks that the file is there.
const OWN_APP_PATH = "/downloads/wealth-sms.apk";
const clean = (value: string | undefined) => (value ?? "").trim().replace(/\/+$/, "");
const isWebAddress = (value: string) => /^https?:\/\/[^\s/]+/i.test(value);

export async function GET(request: Request) {
  if (!(await getToken())) {
    return NextResponse.json({ error: MESSAGES.signInRequired }, { status: 401 });
  }
  const configured = clean(process.env.WEALTH_PUBLIC_URL);
  const fromEnv = isWebAddress(configured);
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const host = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || request.headers.get("host") || "";
  const asked = host ? `${forwarded || new URL(request.url).protocol.replace(":", "")}://${host}` : new URL(request.url).origin;
  // Opened as localhost on the PC: a phone cannot use that, so in local development the PC's own address (WEALTH_DEV_HOST) is given instead.
  const devHost = (process.env.WEALTH_DEV_HOST ?? "").trim();
  const requested = devHost && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(asked) ? asked.replace(/\/\/(localhost|127\.0\.0\.1)/i, `//${devHost}`) : asked;
  const appUrl = clean(process.env.WEALTH_SMS_APP_URL);
  return NextResponse.json({ address: fromEnv ? configured : requested, fromEnv, appUrl: isWebAddress(appUrl) ? appUrl : OWN_APP_PATH });
}
