import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { applyMove } from "../lib/board";
import type { Stage } from "../lib/stages";
import { api } from "./client";
import type {
  Activity,
  Board,
  Contact,
  ContactDetail,
  Dashboard,
  Deal,
  DealDetail,
  Organization,
  OrganizationDetail,
} from "./types";

export const useOrganizations = () =>
  useQuery({ queryKey: ["organizations"], queryFn: () => api<Organization[]>("GET", "/organizations") });
export const useOrganization = (id: number) =>
  useQuery({ queryKey: ["organization", id], queryFn: () => api<OrganizationDetail>("GET", `/organizations/${id}`) });
export const useContacts = () =>
  useQuery({ queryKey: ["contacts"], queryFn: () => api<Contact[]>("GET", "/contacts") });
export const useContact = (id: number) =>
  useQuery({ queryKey: ["contact", id], queryFn: () => api<ContactDetail>("GET", `/contacts/${id}`) });
export const useDeals = () => useQuery({ queryKey: ["deals"], queryFn: () => api<Deal[]>("GET", "/deals") });
export const useDeal = (id: number) =>
  useQuery({ queryKey: ["deal", id], queryFn: () => api<DealDetail>("GET", `/deals/${id}`) });
export const usePipeline = () => useQuery({ queryKey: ["pipeline"], queryFn: () => api<Board>("GET", "/pipeline") });
export const useDashboard = () =>
  useQuery({ queryKey: ["dashboard"], queryFn: () => api<Dashboard>("GET", "/dashboard") });

export type Resource = "organizations" | "contacts" | "deals";

export function useDeleteImpact(resource: Resource, id: number | null) {
  return useQuery({
    queryKey: ["impact", resource, id],
    queryFn: () => api<Record<string, number>>("GET", `/${resource}/${id}/delete-impact`),
    enabled: id !== null,
    gcTime: 0,
  });
}

/** After any change, everything is refetched so every screen agrees. */
function useRefreshAll() {
  const client = useQueryClient();
  return () => client.invalidateQueries();
}

export function useSave(resource: Resource) {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: Record<string, unknown> }) =>
      id === undefined ? api("POST", `/${resource}`, body) : api("PATCH", `/${resource}/${id}`, body),
    onSettled: refresh,
  });
}

const SINGULAR: Record<Resource, string> = { organizations: "organization", contacts: "contact", deals: "deal" };

export function useRemove(resource: Resource) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api("DELETE", `/${resource}/${id}`),
    // Refresh everything except what was just deleted: its own page and its delete-impact counts
    // would come back as "not found".
    onSettled: (_data, _error, id) =>
      client.invalidateQueries({
        predicate: (query) => {
          const [key, keyId] = query.queryKey;
          return key !== "impact" && !(key === SINGULAR[resource] && keyId === id);
        },
      }),
  });
}

export function useSaveActivity() {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: Record<string, unknown> }) =>
      id === undefined ? api<Activity>("POST", "/activities", body) : api<Activity>("PATCH", `/activities/${id}`, body),
    onSettled: refresh,
  });
}

export function useRemoveActivity() {
  const refresh = useRefreshAll();
  return useMutation({ mutationFn: (id: number) => api("DELETE", `/activities/${id}`), onSettled: refresh });
}

export function useFollowUpDone(onError: (message: string) => void) {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: ({ id, done }: { id: number; done: boolean }) =>
      api<Activity>(done ? "POST" : "DELETE", `/activities/${id}/done`),
    onError: (error) => onError(error.message || "The follow-up was not changed. Try again."),
    onSettled: refresh,
  });
}

/** Optimistic: the board changes at once, rolls back if the server says no, refetches when settled. */
export function useMoveDeal(onError: (message: string) => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, stage, beforeId }: { id: number; stage: Stage; beforeId: number | null }) =>
      api<Board>("POST", `/deals/${id}/move`, { stage, before_id: beforeId }),
    onMutate: async ({ id, stage, beforeId }) => {
      await client.cancelQueries({ queryKey: ["pipeline"] });
      const previous = client.getQueryData<Board>(["pipeline"]);
      if (previous) client.setQueryData<Board>(["pipeline"], applyMove(previous, id, stage, beforeId));
      return { previous };
    },
    onError: (error, _vars, context) => {
      if (context?.previous) client.setQueryData(["pipeline"], context.previous);
      onError(error.message || "The move did not go through. The card is back where it was.");
    },
    onSettled: () => client.invalidateQueries(),
  });
}
