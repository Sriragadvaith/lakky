import { InventoryWorkspace } from "@/components/inventory-workspace";
import { inventorySnapshot } from "@/lib/inventory-db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default function Page() {
  return <InventoryWorkspace initial={inventorySnapshot()}/>;
}
