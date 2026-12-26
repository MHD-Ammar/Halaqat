/**
 * Mosque requests: a mosque signs up from the web (public), and the platform
 * owner approves or rejects it.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";

export type MosqueRequestStatus = "pending" | "approved" | "rejected";

export interface MosqueRequest {
  id: string;
  mosqueName: string;
  city: string | null;
  adminName: string;
  email: string;
  phoneNumber: string;
  note: string | null;
  status: MosqueRequestStatus;
  createdAt: string;
  decidedAt: string | null;
}

export interface NewMosqueRequest {
  mosqueName: string;
  city?: string;
  adminName: string;
  email: string;
  phoneNumber: string;
  password: string;
  note?: string;
}

const KEY = ["mosque-requests"] as const;

/** Send a mosque's request to join (no login needed). */
export function useSubmitMosqueRequest() {
  return useMutation({
    mutationFn: async (body: NewMosqueRequest) => {
      const { data } = await api.post<{ status: MosqueRequestStatus }>("/mosque-requests", body);
      return data;
    },
  });
}

/** The requests, for the platform owner. */
export function useMosqueRequests(enabled = true) {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => (await api.get<MosqueRequest[]>("/mosque-requests")).data,
    enabled,
  });
}

/** Approve or reject one request. */
export function useDecideMosqueRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, decision }: { id: string; decision: "approve" | "reject" }) =>
      (await api.post<MosqueRequest>(`/mosque-requests/${id}/${decision}`)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}
