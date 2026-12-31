import type { AxiosError } from "axios";
import { useState } from "react";
import type { FieldValues, UseFormReturn } from "react-hook-form";

import { apiStatus } from "./api-error";
import type { Reread } from "./form-requests";

/**
 * How a failed save (or delete, or change) ended: the row is gone (the API
 * said so); it isn't known (a request that went out got no answer, or
 * something in between, such as a gateway, answered for a server that may
 * have saved it); or nothing was saved (the server refused it, or the
 * device was offline when it was sent, so it never left). A device that says
 * it is online but can't reach the server can only be told apart as unknown.
 */
export type SaveFailure = "gone" | "unknown" | "notSaved";


/** Whether the device was offline, read just before a save is sent (it says nothing once a save is on its way) */
export const offlineNow = () => typeof navigator !== "undefined" && navigator.onLine === false;

/** Whether an error's body is the API's own (its error filter's shape), so the API itself answered */
function fromApi(failed: AxiosError | undefined): boolean {
  const body = failed?.response?.data;
  return typeof body === "object" && body !== null && "statusCode" in body && "code" in body && "messageAr" in body;
}

export function saveFailure(error: unknown, sentOffline: boolean): SaveFailure {
  const failed = error as AxiosError | undefined;
  if (!failed?.isAxiosError) return "notSaved";
  if (!failed.response) return sentOffline ? "notSaved" : "unknown";
  const status = apiStatus(error) ?? 0;
  // (its own 500 can come after a write committed; its own 503, from the proxy check, comes before any)
  if (fromApi(failed)) return status === 404 ? "gone" : status >= 500 && status !== 503 ? "unknown" : "notSaved";
  // (an answer from something in between, such as a gateway's timeout, says nothing of the server)
  return status >= 500 || status === 404 ? "unknown" : "notSaved";
}

/** A row as the server has it just before a save: couldn't be read, gone, or found */
export type RowNow<Row> = { kind: "readFailed"; error: unknown } | { kind: "gone" } | { kind: "found"; latest: Row };

/** Reads the list again and finds the row being edited */
export async function rowNow<Row extends { id: string }>(reread: () => Promise<Reread<Row[]>>, id: string): Promise<RowNow<Row>> {
  const read = await reread();
  if (read.isError) return { kind: "readFailed", error: read.error };
  const latest = read.data.find((row) => row.id === id);
  return latest ? { kind: "found", latest } : { kind: "gone" };
}

/**
 * The dialog of an admin form that stays open while it saves, so what a save
 * comes back to is the form it came from: the admin can't close it then, and
 * the save itself closes it when it is done
 */
export function useSaveDialog<V extends FieldValues>(form: UseFormReturn<V>) {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const showDialog = (open: boolean) => {
    if (open || !form.formState.isSubmitting) setIsDialogOpen(open);
  };
  return { isDialogOpen, showDialog, closeDialog: () => setIsDialogOpen(false) };
}
