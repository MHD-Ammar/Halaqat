"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { refreshAfterXp } from "@/hooks/refresh-after-xp";
import { type Achievement } from "@/hooks/use-student-achievements";
import { api } from "@/lib/api";

export type StoreItemType =
  | "AVATAR_FRAME"
  | "TITLE"
  | "REAL_WORLD"
  | "DOUBLE_XP";

export interface StoreItem {
  id: string;
  name: string;
  nameAr: string;
  description: string | null;
  descriptionAr: string | null;
  type: StoreItemType;
  xpCost: number;
  rewardValue: string | null;
  isActive: boolean;
  stock: number | null;
  maxPerStudent: number | null;
  minLevel: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoreItemWithStatus extends StoreItem {
  canAfford: boolean;
  meetsLevelReq: boolean;
  withinLimit: boolean;
  inStock: boolean;
  canPurchase: boolean;
}

export interface PurchaseItemResponse {
  success: boolean;
  /** The store balance after the purchase */
  newTotalXp: number;
  itemName: string;
  itemType: string;
  /** The XP an XP boost gave (0 for anything else) */
  xpGained: number;
  /** An XP boost can lift the level */
  levelUp: boolean;
  newLevel: number;
  newEarnedXp: number;
  unlockedMilestones: unknown[];
  /** The badges an XP boost reached */
  newAchievements: Achievement[];
}

export function useStoreItems() {
  return useQuery({
    queryKey: ["student-store-items"],
    queryFn: async () => {
      const response = await api.get<StoreItemWithStatus[]>("/student-portal/store");
      return response.data;
    },
    staleTime: 60 * 1000,
  });
}

export function usePurchaseItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (itemId: string) => {
      const response = await api.post<PurchaseItemResponse>(
        `/student-portal/store/${itemId}/purchase`
      );
      return response.data;
    },
    onSuccess: () => {
      // The balance, a frame or title, and a level an XP boost lifts
      refreshAfterXp(queryClient);
      // The purchase history shows the new purchase straight away
      queryClient.invalidateQueries({ queryKey: ["student-store-purchases"] });
      queryClient.invalidateQueries({ queryKey: ["student-portal"] });
    },
  });
}

export interface PurchaseHistoryItem {
  id: string;
  itemName: string;
  itemNameEn: string;
  itemIcon: string;
  /** Can be STREAK_SHIELD for an old purchase: the store no longer sells shields */
  itemType: StoreItemType;
  xpSpent: number;
  purchasedAt: string;
  fulfillmentStatus: string | null;
  fulfillmentNotes: string | null;
  fulfilledAt: string | null;
}

export function usePurchaseHistory() {
  return useQuery({
    queryKey: ["student-store-purchases"],
    queryFn: async () => {
      const response = await api.get<PurchaseHistoryItem[]>("/student-portal/store/purchases");
      return response.data;
    },
    staleTime: 60 * 1000,
  });
}
