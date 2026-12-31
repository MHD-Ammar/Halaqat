import { changedFields, sameFieldValue, SAVE_ENDED_HEADER, SAVE_KEY_KEPT_MS, SAVE_KEY_MESSAGES, type FieldValue } from "@halaqat/types";
import type { AxiosError } from "axios";
import { useRef, useState } from "react";
import type { FieldValues, Path, UseFormReturn } from "react-hook-form";

import { apiStatus, extractApiMessage } from "./api-error";
import type { Reread } from "./form-requests";

/**
 * How a failed save (or delete, or change) ended: the row is gone (the API
 * said so); it isn't known (a request that went out got no answer, or
 * something in between, such as a gateway, answered for a server that may
 * have saved it); or nothing was saved (the server refused it, or the
 * device was offline when it was sent, so it never left). A device that says
 * it is online but can't reach the server can only be told apart as unknown.
 * Unsettled: a save sent again whose first send ended on the server without
 * an answer, so it may or may not have been made.
 */
export type SaveFailure = "gone" | "unknown" | "notSaved" | "unsettled";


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
  // (the same save, sent again while the first is still being made, or one whose first send ended unanswered)
  // (read in English: the client puts the Arabic message in its place on an Arabic screen)
  const said = fromApi(failed) ? extractApiMessage(error, true) : undefined;
  if (said === SAVE_KEY_MESSAGES.inProgress) return "unknown";
  if (said === SAVE_KEY_MESSAGES.unsettled) return "unsettled";
  if (fromApi(failed)) return status === 404 ? "gone" : status >= 500 && status !== 503 ? "unknown" : "notSaved";
  // (an answer from something in between, such as a gateway's timeout, says nothing of the server)
  return status >= 500 || status === 404 ? "unknown" : "notSaved";
}

/**
 * Whether a save sent again was answered about itself: by the API, past its
 * door (not its proxy check or rate limit). Anything else (offline, no
 * answer, a gateway) says nothing of the first send, so the save still waits.
 */
export function answeredAbout(error: unknown): boolean {
  const failed = error as AxiosError | undefined;
  const status = apiStatus(error);
  return fromApi(failed) && status !== 503 && status !== 429;
}

/** Whether a failed keyed save's claim ended unanswered on the server (its answer's header says so): it may have been made */
function endedUnanswered(error: unknown): boolean {
  const failed = error as AxiosError | undefined;
  return fromApi(failed) && failed?.response?.headers[SAVE_ENDED_HEADER.toLowerCase()] === "true";
}

/**
 * Whether a save sent again was refused for what changed since it was first
 * sent (the account's mosque or rights), not for the save itself: the first
 * send may still have been made
 */
function refusedForSince(error: unknown): boolean {
  return fromApi(error as AxiosError | undefined) && (apiStatus(error) === 403 || extractApiMessage(error, true) === SAVE_KEY_MESSAGES.reused);
}

/**
 * Fields the admin left as a save sent them follow the row as it is now (what
 * another admin changed since stays); the rest is what the admin typed after.
 * The form is read as it is now, and fields in a group (a kind and its value)
 * move together, only when all were left as sent. Gives the fields moved,
 * whose starting point is now that row.
 */
export function followRow<V extends FieldValues>(
  form: UseFormReturn<V>,
  sent: V,
  latest: V,
  { groups = [], asSent = (values) => values }: { groups?: ReadonlyArray<ReadonlyArray<Path<V>>>; asSent?: (values: V) => V } = {},
): Path<V>[] {
  // (the form as it is now, in the form a save sends it, such as an XP value in Western digits)
  const values = asSent(form.getValues());
  const leftAsSent = (field: Path<V>) => sameFieldValue(values[field], sent[field]);
  const moved = (Object.keys(values) as Path<V>[]).filter((field) => (groups.find((members) => members.includes(field)) ?? [field]).every(leftAsSent));
  moved.forEach((field) => form.setValue(field, latest[field]));
  return moved;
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
 * A save sent with its key whose answer didn't come: sending it again (same
 * key, same request) gives the first answer if it was made, or makes it now
 */
export interface PendingSave<V, Row> {
  send: () => Promise<Row>;
  /** The form's values it was sent from */
  sent: V;
  /** The fields an edit sends, with their values (all of a new one's) */
  changes: Readonly<Record<string, FieldValue>>;
  isNew: boolean;
  /** An edit's row, and the values it was opened with, which a resend is checked against */
  edited?: { id: string; opened: V };
  /** When it was first sent: past the time the server keeps its key, it is never sent again */
  sentAt: number;
}

/** Whether a waiting save is too old to send again (the server may no longer know its key); an hour to spare */
export const tooOldToResend = (save: { sentAt: number }, now = Date.now()) => now - save.sentAt > SAVE_KEY_KEPT_MS - 60 * 60 * 1000;

/**
 * Whether another admin changed a field an unanswered edit sends: the row
 * holds neither what the edit started from nor what it sent, so the edit
 * isn't sent again as it was
 */
export function changedSinceSent(changes: PendingSave<unknown, unknown>["changes"], opened: object, latest: object): boolean {
  const from = opened as Record<string, FieldValue>;
  const now = latest as Record<string, FieldValue>;
  return Object.entries(changes).some(([field, value]) => field in now && !sameFieldValue(now[field], value) && !sameFieldValue(now[field], from[field]));
}

/**
 * Whether an unanswered save may go again as it was: yes; no, since another
 * admin changed what it sends (it is dropped); or stop, since its row is gone
 * or couldn't be read (already said)
 */
export type MayResend = "resend" | "drop" | "stop";

/** What a form says and checks as its saves end */
export interface SaveOutcomes<V, Row> {
  noAnswer: () => void;
  failed: (error: unknown, failure: "gone" | "notSaved") => Promise<void> | void;
  /**
   * A save that may or may not have been made, left for the admin to check in
   * the list: dropped for another admin's change, ended unanswered, too old to
   * send again, or left unanswered when the form was closed
   */
  uncertain: (why: "dropped" | "unsettled" | "unsettledNow" | "left", save: PendingSave<V, Row>) => void;
  /** Checks an unanswered edit against its row as it is now, before it goes again */
  mayResend: (save: PendingSave<V, Row>) => Promise<MayResend>;
}

/**
 * How sending the unanswered save again ended: none was waiting (or it was
 * dropped), it failed (already said), done as it was sent, or saved before the
 * form changed (with the answer it was saved with, and the values it was sent from)
 */
export type Resent<V, Row> = { kind: "none" } | { kind: "failed" } | { kind: "done"; isNew: boolean } | { kind: "changedSince"; row: Row; sent: V };

/**
 * The dialog of an admin form that stays open while it saves, so what a save
 * comes back to is the form it came from: the admin can't close it then, and
 * the save itself closes it when it is done. Each save goes with a key; one
 * whose answer didn't come is kept while the form is open, and the next save
 * sends it again first (the server makes it once). Closing the form leaves it
 * to the admin to check the list.
 */
export function useSaveDialog<V extends FieldValues, Row>(form: UseFormReturn<V>, outcomes: SaveOutcomes<V, Row>) {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const pending = useRef<PendingSave<V, Row> | null>(null);

  /**
   * Says a save may or may not have been made; a new one's form then closes,
   * so it can't be made again before the list (read again) is checked
   */
  const uncertainNow = (why: "dropped" | "unsettled" | "unsettledNow", save: PendingSave<V, Row>) => {
    if (save.isNew) closeDialog();
    outcomes.uncertain(why, save);
  };

  /**
   * Sends a save and gives its row, or null once its failure is said. One with
   * no answer is kept; a kept one sent again stays kept unless the API answered
   * about it.
   */
  const sendSave = async (save: PendingSave<V, Row>): Promise<Row | null> => {
    const again = pending.current === save;
    const sentOffline = offlineNow();
    try {
      const row = await save.send();
      pending.current = null;
      return row;
    } catch (error) {
      // (a save whose claim ended unanswered may have been made; a resend refused for what changed
      // since leaves the first send unknown)
      const failure = endedUnanswered(error) || (again && refusedForSince(error)) ? "unsettled" : saveFailure(error, sentOffline);
      const unanswered = failure === "unknown" || (again && failure === "notSaved" && !answeredAbout(error));
      pending.current = unanswered ? save : null;
      if (unanswered) outcomes.noAnswer();
      else if (failure === "unsettled") uncertainNow(again ? "unsettled" : "unsettledNow", save);
      else await outcomes.failed(error, failure === "gone" ? "gone" : "notSaved");
      return null;
    }
  };

  /** Sends the unanswered save again, before anything else this form saves */
  const resendPending = async (values: V): Promise<Resent<V, Row>> => {
    const save = pending.current;
    if (!save) return { kind: "none" };
    // (too old: the server may no longer know its key, so the admin checks the list first)
    if (tooOldToResend(save)) {
      pending.current = null;
      uncertainNow("unsettled", save);
      return { kind: "failed" };
    }
    const may = await outcomes.mayResend(save);
    if (may === "stop") return { kind: "failed" };
    if (may === "drop") {
      pending.current = null;
      uncertainNow("dropped", save);
      return { kind: "none" };
    }
    const row = await sendSave(save);
    if (!row) return { kind: "failed" };
    return changedFields(values, save.sent).length === 0 ? { kind: "done", isNew: save.isNew } : { kind: "changedSince", row, sent: save.sent };
  };

  const showDialog = (open: boolean) => {
    if (!open && form.formState.isSubmitting) return;
    // (closed with a save unanswered: whether it was made is for the admin to check in the list)
    if (!open && pending.current) outcomes.uncertain("left", pending.current);
    pending.current = null;
    setIsDialogOpen(open);
  };

  /** Closes the form after a save ended (nothing is left to send again) */
  const closeDialog = () => {
    pending.current = null;
    setIsDialogOpen(false);
  };

  return { isDialogOpen, showDialog, closeDialog, sendSave, resendPending };
}
