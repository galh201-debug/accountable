import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client";

interface Hit {
  id: number;
  name: string;
}

export interface SearchResults {
  organizations: Hit[];
  contacts: Hit[];
  deals: Hit[];
}

const GROUPS = [
  { key: "organizations", label: "Organizations" },
  { key: "contacts", label: "Contacts" },
  { key: "deals", label: "Deals" },
] as const;

/** The results as groups to show, each option numbered in the order the arrow keys visit them. */
function grouped(results: SearchResults) {
  let index = 0;
  return GROUPS.map(({ key, label }) => ({
    key,
    label,
    options: results[key].map((hit) => ({ ...hit, to: `/${key}/${hit.id}`, index: index++ })),
  })).filter((group) => group.options.length > 0);
}

export function useSearch(text: string) {
  const wanted = text.trim();
  const query = useQuery({
    queryKey: ["search", wanted],
    queryFn: () => api<SearchResults>("GET", `/search?q=${encodeURIComponent(wanted)}`),
    enabled: wanted !== "",
  });
  const groups = query.data ? grouped(query.data) : [];
  return {
    groups,
    options: groups.flatMap((group) => group.options),
    found: query.data !== undefined,
    failed: query.isError,
  };
}
