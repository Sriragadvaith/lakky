import Link from "next/link";

export default function NotFound() {
  return <main className="inventory-not-found"><h1>Page unavailable</h1>
    <p>Open the stock register to manage your inventory.</p>
    <Link className="inv-button inv-primary" href="/">Open inventory workspace</Link>
  </main>;
}
