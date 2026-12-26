import { REGIONS, type Region } from "@/lib/regions";

// Country list for filters/pickers served directly from the bundled reference list.
export function useCountries(): Region[] {
  return REGIONS;
}
