import { getMetrics } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { requireAdmin } from "@/lib/admin";
import { Dashboard, RANGES } from "@/lib/dashboard";

export default async function AdminDashboard({ searchParams }: PageProps<"/admin">) {
  await requireAdmin();
  const asked = Number((await searchParams).days);
  const days = RANGES.find((r) => r === asked) ?? 30;
  return <Dashboard metrics={await getMetrics(getDb(), days)} />;
}
