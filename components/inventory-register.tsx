"use client";

import Image from "next/image";
import { Check, ChevronLeft, ChevronRight, ClipboardCheck, Minus, PackageOpen, Pencil, Plus, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { departmentName, inventoryDepartments, printDepartment, quantityLimit, stockStatus, type ItemDetails, type StockItem } from "@/lib/inventory";

export type StockFilter = "all" | "missing" | "low" | "uncounted" | "unchecked" | "checked";
export type ItemChange = { action: "count"; quantity: number } | { action: "verify" } | { action: "edit"; details: ItemDetails };
type Props = {
  items: StockItem[];
  today: string;
  mode: "overview" | "inventory" | "daily" | "printing";
  filter: StockFilter;
  onFilter: (value: StockFilter) => void;
  ready: boolean;
  onChange: (item: StockItem, change: ItemChange) => Promise<void>;
  onEdit: (item: StockItem) => void;
};
const statusNames = { uncounted: "Uncounted", missing: "Out of stock", low: "Low stock", healthy: "In stock" };
const stockFilters = [["all", "All items"], ["missing", "Out of stock"], ["low", "Low stock"], ["uncounted", "Uncounted"]] as const;
const dailyFilters = [["all", "All items"], ["unchecked", "To check"], ["checked", "Checked today"]] as const;
const pageSize = 16;
const measuredPack = (text: string) => text.toLocaleLowerCase()
  .match(/\b\d+(?:\.\d+)?\s*(?:ml|kg|g|l|packs?|reams?|sheets?)\b/)?.[0].replace(/\s+/g, "");

export function CategoryTile({ department }: { department: string }) {
  const source = inventoryDepartments.find(item => item.id === department)?.image;
  return <span className="inv-item-art">{source ? <Image src={`/art/${source}.webp`} width={43} height={43} alt="" unoptimized/> : <PackageOpen size={19}/>}</span>;
}

function QuantityControl({ item, today, ready, onChange }: Pick<Props, "today" | "ready" | "onChange"> & { item: StockItem }) {
  const [draft, setDraft] = useState<string | null>(null);
  const id = useId();
  const count = draft ?? item.quantity?.toString() ?? "";
  const editSequence = useRef(0);

  function countItem(text: string) {
    if (!/^\d{0,7}$/.test(text) || Number(text) > quantityLimit) return;
    setDraft(text);
    const sequence = ++editSequence.current;
    if (!text) return;
    const quantity = Number(text);
    if (item.quantity === quantity && item.verifiedOn === today && draft === null) {
      setDraft(null);
      return;
    }
    void onChange(item, { action: "count", quantity }).then(() => {
      if (editSequence.current === sequence) setDraft(null);
    }, () => {
      if (editSequence.current === sequence) setDraft(null);
    });
  }

  return <div className="inv-quantity">
    <button type="button" disabled={!ready || Number(count) <= 0} aria-label={`Decrease ${item.sku}`}
      onClick={() => countItem(String(Number(count) - 1))}><Minus size={14}/></button>
    <label className="inv-sr-only" htmlFor={id}>{`Quantity for ${item.name} (${item.sku})`}</label>
    <input id={id} type="text" inputMode="numeric" autoComplete="off" placeholder="—" value={count} disabled={!ready}
      onChange={event => countItem(event.target.value)}
      onBlur={() => { if (draft === "") setDraft(null); }}
      onKeyDown={event => {
        if (event.key === "Enter" && count && Number(count) === item.quantity && item.verifiedOn !== today) {
          void onChange(item, { action: "verify" }).catch(() => {});
        }
      }}/>
    <button type="button" disabled={!ready || Number(count) >= quantityLimit} aria-label={`Increase ${item.sku}`}
      onClick={() => countItem(String(Number(count) + 1))}><Plus size={14}/></button>
  </div>;
}

export function InventoryRegister({ items, today, mode, filter, onFilter, ready, onChange, onEdit }: Props) {
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("all");
  const [page, setPage] = useState(1);
  const daily = mode === "daily";
  const printing = mode === "printing";
  const scoped = printing ? items.filter(item => item.department === printDepartment) : items;
  const tokens = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const requestedPack = measuredPack(query);
  const matches = scoped.filter(item => {
    if (department !== "all" && item.department !== department) return false;
    if (filter === "checked" ? item.verifiedOn !== today : filter === "unchecked" ? item.verifiedOn === today
      : filter !== "all" && stockStatus(item) !== filter) return false;
    if (requestedPack && measuredPack(item.pack) !== requestedPack) return false;
    const text = [item.name, item.sku, item.pack, item.searchTerms, departmentName(item.department)].join(" ").toLocaleLowerCase();
    return tokens.every(token => text.includes(token));
  }).sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id);
  const lastPage = Math.max(1, Math.ceil(matches.length / pageSize));
  const activePage = Math.min(page, lastPage);
  const start = (activePage - 1) * pageSize;
  const visible = matches.slice(start, start + pageSize);
  const title = daily ? "Today’s checklist" : printing ? "Printing stock register" : mode === "inventory" ? "Products and packs" : "Stock register";

  return <section className="inv-card inv-register" aria-labelledby="register-title">
    <div className="inv-register-head">
      <div><h2 id="register-title">{title}</h2>
        <p>{daily ? "Enter a fresh count or verify an unchanged quantity." : "Search by product, pack or SKU. Quantity changes save automatically."}</p></div>
    </div>
    <div className="inv-table-toolbar">
      <div className="inv-search"><Search size={17} aria-hidden/><input type="search" aria-label="Search stock"
        placeholder="Search stock…" value={query} disabled={!ready} onChange={event => { setQuery(event.target.value); setPage(1); }}/></div>
      {!printing && <select aria-label="Department" value={department} disabled={!ready} onChange={event => { setDepartment(event.target.value); setPage(1); }}>
        <option value="all">All departments</option>
        {inventoryDepartments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>}
    </div>
    <div className="inv-filters" aria-label={daily ? "Verification filters" : "Stock status filters"}>
      {(daily ? dailyFilters : stockFilters).map(([value, label]) => <button type="button" key={value}
        aria-pressed={filter === value} disabled={!ready} onClick={() => { onFilter(value); setPage(1); }}>{label}</button>)}
    </div>
    {visible.length ? <table className="inv-table">
      <caption className="inv-sr-only">{title}</caption>
      <thead><tr><th scope="col">Product</th><th scope="col" className="inv-stock-column">On hand</th><th scope="col">Status</th><th scope="col">{daily ? "Daily check" : "Actions"}</th></tr></thead>
      <tbody>{visible.map(item => {
        const status = stockStatus(item);
        const verified = item.verifiedOn === today;
        return <tr key={item.id}>
          <th scope="row"><div className="inv-product">
            <CategoryTile department={item.department}/>
            <div><strong>{item.name}</strong><span>{item.pack} <span aria-hidden="true">·</span> {item.sku}</span></div>
          </div></th>
          <td className="inv-stock-column"><QuantityControl item={item} today={today} ready={ready} onChange={onChange}/></td>
          <td className="inv-table-status"><span className={`inv-status inv-status-${status}`}>{statusNames[status]}</span>
            {!daily && <span className="inv-minimum">Reorder at {item.minimum}</span>}</td>
          <td className="inv-row-actions">
            {daily ? verified ? <span className="inv-checked"><Check size={15} aria-hidden/> Checked</span>
              : <button className="inv-action" type="button" disabled={!ready || item.quantity === null} aria-label={`Verify ${item.sku}`}
                onClick={() => void onChange(item, { action: "verify" }).catch(() => {})}><ClipboardCheck size={15} aria-hidden/> Verify</button>
              : <button className="inv-icon-button" type="button" disabled={!ready} aria-label={`Edit ${item.sku}`} onClick={() => onEdit(item)}><Pencil size={15}/></button>}
          </td>
        </tr>;
      })}</tbody>
    </table> : <div className="inv-empty"><PackageOpen size={29} aria-hidden/>
      <h3>No matching items</h3><p>Try another search or clear the filters.</p>
      <button className="inv-button inv-secondary" type="button" onClick={() => { setDepartment("all"); setQuery(""); onFilter("all"); setPage(1); }}>Clear filters</button>
    </div>}
    {matches.length > 0 && <div className="inv-pagination">
      <span>Showing {start + 1}–{start + visible.length} of {matches.length} items</span>
      <div><button type="button" className="inv-icon-button" aria-label="Previous page" disabled={activePage === 1} onClick={() => setPage(activePage - 1)}><ChevronLeft size={17}/></button>
        <button type="button" className="inv-icon-button" aria-label="Next page" disabled={activePage === lastPage} onClick={() => setPage(activePage + 1)}><ChevronRight size={17}/></button></div>
    </div>}
  </section>;
}

export function ItemEditor({ item, department, onClose, onSave }: {
  item: StockItem | null; department: string; onClose: () => void;
  onSave: (details: ItemDetails, quantity: number | null) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { dialog.current?.showModal(); }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const quantity = form.get("quantity");
    setBusy(true);
    setError("");
    try {
      await onSave({
        name: String(form.get("name")), sku: String(form.get("sku")), pack: String(form.get("pack")), department: String(form.get("department")),
        minimum: Number(form.get("minimum")), target: Number(form.get("target"))
      }, quantity === null || quantity === "" ? null : Number(quantity));
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The item could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return <dialog className="inv-dialog" ref={dialog} aria-labelledby="item-dialog-title" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <form method="post" onSubmit={submit}>
      <header><h2 id="item-dialog-title">{item ? "Edit item" : "Add an item"}</h2>
        <button type="button" className="inv-icon-button" aria-label="Close item editor" disabled={busy} onClick={onClose}><X size={19}/></button></header>
      <label>Product name<input name="name" required maxLength={120} defaultValue={item?.name}/></label>
      <div className="inv-form-row"><label>SKU<input name="sku" required maxLength={64} defaultValue={item?.sku} placeholder="E.g. PRINT-A4"/></label>
        <label>Pack or unit<input name="pack" required maxLength={60} defaultValue={item?.pack} placeholder="E.g. 500-sheet ream"/></label></div>
      <label>Department<select name="department" defaultValue={item?.department ?? department}>
        {inventoryDepartments.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
      </select></label>
      <div className="inv-form-row">
        <label>Reorder level<input name="minimum" type="number" min={0} max={quantityLimit - 1} step={1} required defaultValue={item?.minimum ?? 5}/></label>
        <label>Target stock<input name="target" type="number" min={1} max={quantityLimit} step={1} required defaultValue={item?.target ?? 10}/></label>
      </div>
      {item === null && <label>Starting count <span className="inv-muted">(optional)</span><input name="quantity" type="number" min={0} max={quantityLimit} step={1} placeholder="Leave blank to count later"/></label>}
      {error && <p role="alert" className="inv-error">{error}</p>}
      <div className="inv-dialog-actions"><button className="inv-button inv-secondary" disabled={busy} type="button" onClick={onClose}>Cancel</button>
        <button className="inv-button inv-primary" disabled={busy} type="submit">{busy ? "Saving…" : item ? "Save item" : "Add item"}</button></div>
    </form>
  </dialog>;
}
