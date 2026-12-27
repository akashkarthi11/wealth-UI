"use client";

import { createContext, ReactNode, useContext } from "react";

import { ENDPOINTS } from "@/lib/constants";
import type { AllJobsSwitch } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type Shared = { data: AllJobsSwitch | null; loading: boolean; error: string; reload: () => void };

const Context = createContext<Shared>({ data: null, loading: false, error: "", reload: () => undefined });

// One read of the overall jobs switch for the whole Jobs list, so the cards below show "Stopped" the moment it is turned off.
export function AllJobsProvider({ children }: { children: ReactNode }) {
  const { data, loading, error, reload } = useApi<AllJobsSwitch>(ENDPOINTS.allJobs.get, {});
  return <Context.Provider value={{ data: data ?? null, loading, error, reload }}>{children}</Context.Provider>;
}

export const useAllJobs = () => useContext(Context);

// True only when the overall switch is known to be off.
export const useJobsStopped = () => useAllJobs().data?.enabled === false;
