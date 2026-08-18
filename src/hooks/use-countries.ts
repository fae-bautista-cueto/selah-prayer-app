import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { REGIONS, type Region } from "@/lib/regions";

// Country list for filters/pickers. Reads the shared `countries` reference
// table and falls back to the bundled list while loading or offline.
export function useCountries(): Region[] {
  const { data } = useQuery({
    queryKey: ["countries"],
    staleTime: 24 * 60 * 60 * 1000,
    queryFn: async (): Promise<Region[]> => {
      const { data, error } = await supabase
        .from("countries")
        .select("code, name, lat, lng")
        .order("name");
      if (error || !data?.length) return REGIONS;
      return data as Region[];
    },
  });
  return data ?? REGIONS;
}
