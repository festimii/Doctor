import { useQuery } from "@tanstack/react-query";
import { mockApi } from "../api/mockApi";
import { queryKeys } from "../api/queryKeys";
import { defaultSystemSettings } from "./defaultSettings";

export function useSystemSettings() {
  return useQuery({
    queryKey: queryKeys.settings(),
    queryFn: () => mockApi.settings.get(),
    initialData: defaultSystemSettings,
  });
}
