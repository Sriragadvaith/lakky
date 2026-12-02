import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { demoData } from "./demo";
import { inventoryDay, printDepartment, type InventoryAction, type InventorySettings, type InventorySnapshot, type ItemDetails, type StockItem } from "./inventory";

const databasePath = () => resolve(process.env.INVENTORY_DB_PATH ||
  join(process.env.LOCALAPPDATA || process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"), "Lakky", "inventory.sqlite"));

const printSupplies: [string, string, string, number, number][] = [
  ["PRINT-A4", "A4 copier paper", "500-sheet ream", 3, 10],
  ["PRINT-A3", "A3 copier paper", "500-sheet ream", 2, 6],
  ["PRINT-LEGAL", "Legal-size copier paper", "Ream", 2, 5],
  ["PRINT-TONER-BK", "Copier toner, black", "Cartridge", 1, 3],
  ["PRINT-TONER-C", "Colour toner, cyan", "Cartridge", 1, 2],
  ["PRINT-TONER-M", "Colour toner, magenta", "Cartridge", 1, 2],
  ["PRINT-TONER-Y", "Colour toner, yellow", "Cartridge", 1, 2],
  ["PRINT-INK-BK", "Printer ink, black", "Bottle", 1, 3],
  ["PRINT-INK-C", "Printer ink, cyan", "Bottle", 1, 2],
  ["PRINT-INK-M", "Printer ink, magenta", "Bottle", 1, 2],
  ["PRINT-INK-Y", "Printer ink, yellow", "Bottle", 1, 2],
  ["PRINT-DRUM", "Copier drum unit", "Unit", 0, 1],
  ["PRINT-PHOTO", "Glossy photo paper", "Pack", 2, 5],
  ["PRINT-LAM-A4", "A4 lamination pouches", "Pack", 2, 5],
  ["PRINT-LAM-ID", "ID lamination pouches", "Pack", 2, 5],
  ["PRINT-BINDING", "Spiral binding coils", "Pack", 2, 5],
  ["PRINT-COVERS", "Clear binding covers", "Pack", 2, 5]
];

const itemProjection = `
  SELECT items.id, items.name, items.sku, items.pack, items.department, items.minimum, items.target,
    items.quantity, items.revision, items.search_terms AS searchTerms,
    (SELECT day FROM stock_checks WHERE item_id = items.id ORDER BY day DESC LIMIT 1) AS verifiedOn
  FROM items
`;

function transaction<T>(db: DatabaseSync, work: () => T) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const value = work();
    db.exec("COMMIT");
    return value;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function init(db: DatabaseSync) {
  transaction(db, () => {
    if (Number(db.prepare("PRAGMA user_version").get()?.user_version) === 1) return;
    db.exec(`
      CREATE TABLE items (
        id INTEGER PRIMARY KEY, sku TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL, pack TEXT NOT NULL,
        department TEXT NOT NULL, minimum INTEGER NOT NULL CHECK (minimum >= 0),
        target INTEGER NOT NULL CHECK (target > minimum AND target <= 1000000),
        quantity INTEGER CHECK (quantity >= 0 AND quantity <= 1000000),
        search_terms TEXT NOT NULL DEFAULT '', revision INTEGER NOT NULL DEFAULT 0
      ) STRICT;
      CREATE TABLE stock_checks (
        item_id INTEGER NOT NULL REFERENCES items(id), day TEXT NOT NULL, quantity INTEGER NOT NULL,
        PRIMARY KEY (item_id, day)
      ) STRICT;
      CREATE TABLE preferences (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
    `);
    const insert = db.prepare("INSERT INTO items (sku, name, pack, department, minimum, target, search_terms) VALUES (?, ?, ?, ?, ?, ?, ?)");
    for (const product of demoData.products.filter(product => product.active)) {
      for (const variant of product.variants.filter(variant => variant.active)) {
        insert.run(variant.sku, product.name.en, variant.size, product.department, variant.lowStock,
          Math.max(variant.lowStock + 1, variant.lowStock * 2), [product.name.te, product.brand, variant.barcode, ...product.aliases].join(" "));
      }
    }
    for (const [sku, name, pack, minimum, target] of printSupplies) {
      insert.run(sku, name, pack, printDepartment, minimum, target, "xerox photocopy printer printing");
    }
    db.exec("PRAGMA user_version = 1");
  });
}

let cached: { path: string; db: DatabaseSync } | undefined;
function openInventory() {
  const path = databasePath();
  if (cached?.path === path) return cached.db;
  if (cached) cached.db.close();
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  try {
    db.exec("PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON");
    if (Number(db.prepare("PRAGMA user_version").get()?.user_version) !== 1) init(db);
    cached = { path, db };
    return db;
  } catch (error) {
    db.close();
    cached = undefined;
    throw error;
  }
}

function settings(db: DatabaseSync): InventorySettings {
  const location = db.prepare("SELECT value FROM preferences WHERE key = 'weatherLocation'").get()?.value;
  const supplier = db.prepare("SELECT value FROM preferences WHERE key = 'supplierPhone'").get()?.value;
  return { weatherLocation: typeof location === "string" ? JSON.parse(location) : null, supplierPhone: typeof supplier === "string" ? supplier : "" };
}

export function inventoryPreferences() {
  return settings(openInventory());
}

export function inventorySnapshot(): InventorySnapshot {
  const db = openInventory();
  const rows = db.prepare(`${itemProjection} ORDER BY name COLLATE NOCASE, id`).all();
  return { items: rows.map(row => ({ ...row }) as StockItem), today: inventoryDay(), settings: settings(db) };
}

export class InventoryProblem extends Error {
  constructor(public status: number, message: string, public current?: StockItem) { super(message); }
}

function itemById(db: DatabaseSync, id: number): StockItem {
  const item = db.prepare(`${itemProjection} WHERE items.id = ?`).get(id) as StockItem | undefined;
  if (!item) throw new InventoryProblem(404, "This item could not be found.");
  return { ...item };
}

function uniqueSku(db: DatabaseSync, sku: string, id = 0) {
  if (db.prepare("SELECT id FROM items WHERE sku = ? AND id <> ?").get(sku, id)) {
    throw new InventoryProblem(409, "This SKU is already in the stock register.");
  }
}

function fields(details: ItemDetails): [string, string, string, string, number, number] {
  return [details.sku, details.name, details.pack, details.department, details.minimum, details.target];
}

export function saveInventory(action: InventoryAction) {
  const db = openInventory();
  if (action.action === "location" || action.action === "supplier") {
    const [key, value] = action.action === "location"
      ? ["weatherLocation", JSON.stringify(action.location)]
      : ["supplierPhone", action.phone];
    const [sql, args] = value === "null"
      ? ["DELETE FROM preferences WHERE key = ?", [key]]
      : ["INSERT INTO preferences (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [key, value]];
    db.prepare(sql).run(...args);
    return { settings: settings(db) };
  }

  const today = inventoryDay();
  return transaction(db, () => {
    const recordCount = (id: number, quantity: number) => db.prepare(`
      INSERT INTO stock_checks (item_id, day, quantity) VALUES (?, ?, ?)
      ON CONFLICT (item_id, day) DO UPDATE SET quantity = excluded.quantity
    `).run(id, today, quantity);

    if (action.action === "create") {
      uniqueSku(db, action.details.sku);
      const inserted = db.prepare("INSERT INTO items (sku, name, pack, department, minimum, target, quantity) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .run(...fields(action.details), action.quantity);
      const id = Number(inserted.lastInsertRowid);
      if (action.quantity !== null) recordCount(id, action.quantity);
      return { item: itemById(db, id), today };
    }

    const current = itemById(db, action.id);
    if (current.revision !== action.revision) {
      throw new InventoryProblem(409, "This item changed in another window. Review the latest quantity before saving again.", current);
    }
    if (action.action === "edit") {
      uniqueSku(db, action.details.sku, action.id);
      db.prepare("UPDATE items SET sku = ?, name = ?, pack = ?, department = ?, minimum = ?, target = ?, revision = revision + 1 WHERE id = ?")
        .run(...fields(action.details), action.id);
    } else {
      const quantity = action.action === "count" ? action.quantity : current.quantity;
      if (quantity === null) throw new InventoryProblem(400, "Enter a physical count before verifying this item.");
      if (current.quantity !== quantity || current.verifiedOn !== today) {
        db.prepare("UPDATE items SET quantity = ?, revision = revision + 1 WHERE id = ?").run(quantity, action.id);
        recordCount(action.id, quantity);
      }
    }
    return { item: itemById(db, action.id), today };
  });
}
