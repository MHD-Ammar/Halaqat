import { SAVE_KEY_HEADER, SAVE_REPLAYED_HEADER } from "@halaqat/types";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { AxiosResponse } from "axios";

/**
 * For a request an admin form waits on: sent even offline, so it fails at
 * once with a message instead of waiting, paused, with the form held open
 */
export const SEND_EVEN_OFFLINE = { networkMode: "always" } as const;

/** A save's key in its request: the same save sent again is made once (a new key per save, kept for a resend) */
export const withSaveKey = (saveKey: string) => ({ headers: { [SAVE_KEY_HEADER]: saveKey } });

/** A new save key: 32 random hex digits (from getRandomValues, which every page has, even over plain HTTP) */
export const newSaveKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");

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

// (answers given back from a save made earlier: up to a day old, so never written over newer data)
const replayed = new WeakSet<object>();

/** A save's answer, noting whether the server gave it back from the same save made earlier */
export function savedRow<Row extends object>(response: AxiosResponse<Row>): Row {
  const body: unknown = response.data;
  if (response.headers[SAVE_REPLAYED_HEADER.toLowerCase()] === "true" && typeof body === "object" && body !== null) replayed.add(body);
  return response.data;
}

/** Marks a row as the answer of a save made earlier (a press that waited on it made nothing new) */
export function markSavedEarlier<Row extends object>(row: Row): Row {
  replayed.add(row);
  return row;
}

/** Whether a saved row is an answer given back from the same save made earlier */
export const isReplayedRow = (row: object) => replayed.has(row);
