import { notFound, redirect } from "next/navigation";

const shortcuts: Record<string, string> = {
  inventory: "inventory",
  "daily-check": "daily",
  "purchase-list": "purchase",
  "printing-supplies": "printing",
  "services/printing": "printing"
};

export default async function PreviousPage({ params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join("/");
  if (Object.hasOwn(shortcuts, path)) redirect(`/?view=${shortcuts[path]}`);
  notFound();
}
