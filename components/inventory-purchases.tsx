"use client";

import { Check, ClipboardCopy, Download, ExternalLink, MessageCircle, ShoppingBag } from "lucide-react";
import { useState, type FormEvent } from "react";
import { whatsappLink } from "@/lib/business";
import { departmentName, purchaseList, type StockItem } from "@/lib/inventory";
import { CategoryTile } from "./inventory-register";

const csvCell = (value: string | number) => {
  const text = typeof value === "string" && /^[\s]*[=+@\-]/.test(value) ? `'${value}` : String(value);
  return `"${text.replaceAll('"', '""')}"`;
};

export function InventoryPurchases({ items, today, supplierPhone, ready, onSave }: {
  items: StockItem[]; today: string; supplierPhone: string; ready: boolean; onSave: (phone: string) => Promise<void>;
}) {
  const lines = purchaseList(items);
  const [copyState, setCopyState] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reviewShare, setReviewShare] = useState(false);
  const message = [`Shop purchase list — ${today}`, ...lines.map(item => `• ${item.buy} × ${item.name} (${item.pack}) [${item.sku}]`)].join("\n");
  const share = lines.length > 0 ? whatsappLink(supplierPhone, message) : null;
  const shareTooLong = (share?.length ?? 0) > 7000;
  const unknown = items.filter(item => item.quantity === null).length;

  function download() {
    const data = [["SKU", "Product", "Pack", "Department", "On hand", "Target stock", "Buy quantity"],
      ...lines.map(item => [item.sku, item.name, item.pack, departmentName(item.department), item.quantity!, item.target, item.buy])];
    const url = URL.createObjectURL(new Blob(["\ufeff", data.map(row => row.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `purchase-list-${today}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopyState("Purchase list copied.");
    } catch {
      setCopyState("Clipboard unavailable. Download the CSV instead.");
    }
  }

  async function savePhone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const phone = String(new FormData(event.currentTarget).get("supplier"));
    setBusy(true);
    setError("");
    try {
      await onSave(phone);
      setReviewShare(false);
      setEditing(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save this number.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="inv-columns inv-purchase-layout">
    <section className="inv-card inv-register" aria-labelledby="purchase-heading">
      <div className="inv-register-head"><div><h2 id="purchase-heading">Items to replenish</h2>
        <p>{lines.length} {lines.length === 1 ? "item" : "items"} at or below their reorder level.</p></div>
        <div className="inv-export"><button className="inv-button inv-secondary" type="button" disabled={!ready || !lines.length} onClick={() => void copy()}><ClipboardCopy size={16}/> Copy</button>
          <button className="inv-button inv-primary" type="button" disabled={!ready || !lines.length} onClick={download}><Download size={16}/> Download CSV</button></div></div>
      {copyState && <p className="inv-purchase-note" role="status">{copyState}</p>}
      {lines.length > 0 ? <table className="inv-table inv-purchase-table">
        <caption className="inv-sr-only">Suggested quantities by product</caption>
        <thead><tr><th scope="col">Product</th><th scope="col">On hand</th><th scope="col">Target</th><th scope="col">Buy</th></tr></thead>
        <tbody>{lines.map(item => <tr key={item.id}><th scope="row"><div className="inv-product"><CategoryTile department={item.department}/>
          <div><strong>{item.name}</strong><span>{item.pack} · {item.sku}</span></div></div></th>
          <td>{item.quantity}</td><td>{item.target}</td><td><strong className="inv-buy">{item.buy}</strong></td></tr>)}</tbody>
      </table> : <div className="inv-empty"><ShoppingBag size={28} aria-hidden/><h3>No items to buy yet</h3>
        <p>Count stock in the register to see which products need replenishing.</p></div>}
      {unknown > 0 && <p className="inv-purchase-note">{unknown} uncounted {unknown === 1 ? "item is" : "items are"} excluded until counted.</p>}
    </section>

    <aside className="inv-card inv-share">
      <header><div className="inv-side-icon"><MessageCircle size={18}/></div><h2>Share purchase list</h2></header>
      <p>Send the list to a supplier using WhatsApp, or copy it into any messaging app.</p>
      {editing ? <form method="post" onSubmit={savePhone}>
        <label>Supplier WhatsApp number<input name="supplier" type="tel" autoComplete="off" maxLength={15}
          placeholder="+91 followed by 10 digits" defaultValue={supplierPhone}/></label>
        {error && <p role="alert" className="inv-error">{error}</p>}
        <div className="inv-weather-actions"><button type="submit" className="inv-button inv-primary" disabled={busy}>Save number</button>
          <button type="button" className="inv-clean-button" disabled={busy} onClick={() => { setEditing(false); setError(""); }}>Cancel</button></div>
      </form> : <>
        {supplierPhone && <p className="inv-supplier"><Check size={15}/> {supplierPhone}</p>}
        <button className="inv-button inv-secondary" type="button" disabled={!ready} onClick={() => setEditing(true)}>
          {supplierPhone ? "Change supplier number" : "Set supplier number"}</button>
        {shareTooLong && <p>The list is too long for a sharing link. Use Copy or Download CSV.</p>}
        {share && !shareTooLong && (reviewShare ? <>
          <textarea className="inv-share-preview" aria-label="Purchase message preview" readOnly value={message}/>
          <a className="inv-button inv-primary" href={share} target="_blank" rel="noreferrer">Open WhatsApp <ExternalLink size={15}/></a>
        </> : <button className="inv-clean-button" type="button" onClick={() => setReviewShare(true)}>Preview WhatsApp message</button>)}
      </>}
    </aside>
  </div>;
}
