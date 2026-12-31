import type { QueryClient, QueryKey } from "@tanstack/react-query";

/**
 * For a request an admin form waits on: sent even offline, so it fails at
 * once with a message instead of waiting, paused, with the form held open
 */
export const SEND_EVEN_OFFLINE = { networkMode: "always" } as const;

/**
 * The longest a form's re-read before saving waits (ms). Only reads give up:
 * a save waits for its answer (one that gave up could still land and be made
 * twice), with the form open meanwhile
 */
export const FORM_REQUEST_TIMEOUT = 20_000;

/** What a re-read just before a save gives back: the rows, or why they couldn't be read */
export type Reread<T> = { data: T; isError: false; error: null } | { data: undefined; isError: true; error: unknown };

/**
 * Reads a list again right now for a form about to save: its own request
 * (never joining a list read that waits offline), tried once, and the form
 * checks against what it read; the list keeps its own settings. A list read
 * already on its way is older, so it is stopped; if one lands meanwhile, it
 * stays in the cache. If this read fails, the list is read again the usual way
 */
export async function readNow<T>(queryClient: QueryClient, queryKey: QueryKey, queryFn: () => Promise<T>): Promise<Reread<T>> {
  await queryClient.cancelQueries({ queryKey });
  const before = queryClient.getQueryState(queryKey)?.dataUpdatedAt;
  try {
    const data = await queryFn();
    if (queryClient.getQueryState(queryKey)?.dataUpdatedAt === before) queryClient.setQueryData(queryKey, data);
    return { data, isError: false, error: null };
  } catch (error) {
    void queryClient.invalidateQueries({ queryKey });
    return { data: undefined, isError: true, error };
  }
}
