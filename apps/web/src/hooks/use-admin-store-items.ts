import { StoreItemType } from "@halaqat/types";
import { useQuery, useMutation, useMutationState, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { FORM_REQUEST_TIMEOUT, readNow, SEND_EVEN_OFFLINE, isReplayedRow, savedRow, withSaveKey } from "@/lib/form-requests";

export interface StoreItem {
  id: string;
  name: string;
  nameAr: string;
  description: string | null;
  descriptionAr: string | null;
  type: StoreItemType;
  xpCost: number;
  rewardValue: string;
  icon: string;
  isActive: boolean;
  maxPerStudent: number | null;
  stock: number | null;
  minLevel: number;
  createdAt: string;
}

/** A change to an item: the fields changed, and the stock it was read at when the stock changes */
export type StoreItemChange = Partial<StoreItem> & { stockWas?: number | null };

export const adminStoreKeys = {
  all: ["admin", "store-items"] as const,
};

const readStoreItems = async (timeout?: number) => {
  const { data } = await api.get<StoreItem[]>("/gamification/admin/store-items", { timeout });
  return data;
};

export function useAdminStoreItems() {
  return useQuery({ queryKey: adminStoreKeys.all, queryFn: () => readStoreItems() });
}

/** Reads the items again right now, for the form about to save */
export function useRereadStoreItems() {
  const queryClient = useQueryClient();
  return () => readNow(queryClient, adminStoreKeys.all, () => readStoreItems(FORM_REQUEST_TIMEOUT));
}

export function useCreateStoreItem() {
  const queryClient = useQueryClient();
  return useMutation({
    ...SEND_EVEN_OFFLINE,
    mutationFn: async ({ dto, saveKey }: { dto: Partial<StoreItem>; saveKey: string }) => {
      return savedRow(await api.post<StoreItem>("/gamification/admin/store-items", dto, withSaveKey(saveKey)));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: adminStoreKeys.all });
    },
  });
}

export function useUpdateStoreItem() {
  const queryClient = useQueryClient();
  return useMutation({
    ...SEND_EVEN_OFFLINE,
    mutationFn: async ({ id, dto, saveKey }: { id: string; dto: StoreItemChange; saveKey: string }) => {
      return savedRow(await api.put<StoreItem>(`/gamification/admin/store-items/${id}`, dto, withSaveKey(saveKey)));
    },
    // The saved row goes in the list at once, so a form opened again right away starts from it
    onSuccess: (item) => {
      // (an answer given back from an earlier save may be old: the read that follows brings the row)
      if (isReplayedRow(item)) return;
      queryClient.setQueryData<StoreItem[]>(adminStoreKeys.all, (items) => items?.map((one) => (one.id === item.id ? item : one)));
    },
    // (read again either way: an item deleted elsewhere leaves the list)
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: adminStoreKeys.all });
    },
  });
}

export function useDeleteStoreItem() {
  const queryClient = useQueryClient();
  return useMutation({
    ...SEND_EVEN_OFFLINE,
    mutationFn: async (id: string) => {
      await api.delete(`/gamification/admin/store-items/${id}`);
    },
    // (read again either way: an item already deleted elsewhere leaves the list)
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: adminStoreKeys.all });
    },
  });
}

const SET_ITEM_ACTIVE_KEY = ["admin", "store-items", "active"] as const;

/** The items whose on-sale change is being saved now (every call, not only the latest) */
export function useItemsBeingSaved(): string[] {
  return useMutationState({
    filters: { mutationKey: SET_ITEM_ACTIVE_KEY, status: "pending" },
    select: (mutation) => (mutation.state.variables as { id: string } | undefined)?.id ?? "",
  });
}

/** Puts an item on sale or takes it off, as the switch shows it */
export function useSetStoreItemActive() {
  const queryClient = useQueryClient();
  return useMutation({
    ...SEND_EVEN_OFFLINE,
    mutationKey: SET_ITEM_ACTIVE_KEY,
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      const { data } = await api.put<StoreItem>(`/gamification/admin/store-items/${id}/active`, { isActive });
      return data;
    },
    // The switch shows the new state as soon as it is saved, so a second tap starts from it
    onSuccess: (item) => {
      queryClient.setQueryData<StoreItem[]>(adminStoreKeys.all, (items) => items?.map((one) => (one.id === item.id ? item : one)));
    },
    // Read again either way: a refused change (an item deleted meanwhile) shows the list as it is
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: adminStoreKeys.all });
    },
  });
}
