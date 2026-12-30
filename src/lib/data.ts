import { getStore } from "@/lib/storage";
import type { DashboardData } from "@/lib/types";

export async function getDashboardData(): Promise<DashboardData> {
  const store = await getStore();
  return store.getDashboardData();
}
