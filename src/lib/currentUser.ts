import { redirect } from "next/navigation";
import { cache } from "react";

import { bffPost } from "./bff";
import { BFF_PATHS, ROUTES } from "./constants";
import { getToken } from "./session";
import type { User } from "./types";

export interface Session {
  user: User | null;
  // True when a session cookie exists but the backend did not answer (a restart): the user is not signed out.
  unreachable: boolean;
}

// The session for this request. Cached per request, so a layout and a page asking for it make one BFF call.
export const getSession = cache(async (): Promise<Session> => {
  const token = await getToken();
  if (!token) return { user: null, unreachable: false };
  const result = await bffPost<User>(BFF_PATHS.me, undefined, { token });
  const user = result.body?.status === 1 ? result.body.data : null;
  return { user, unreachable: !user && result.httpStatus >= 500 };
});

// The signed-in user for this request, or null.
export const getCurrentUser = cache(async (): Promise<User | null> => (await getSession()).user);

// For a page: the signed-in user; no session goes to the login page. While the backend restarts it gives null and the page shows nothing,
// because a page is built at the same time as its layout and the layout then shows the waiting message.
export async function requireUser(): Promise<User | null> {
  const { user, unreachable } = await getSession();
  if (!user && !unreachable) redirect(ROUTES.login);
  return user;
}
