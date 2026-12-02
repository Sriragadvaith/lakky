import type { Metadata } from "next";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/playfair-display";
import "./inventory.css";

export const metadata: Metadata = {
  title: "Lakky Shop Ledger",
  description: "Private stock counts, daily verification and purchase planning.",
  robots: { index: false, follow: false }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
