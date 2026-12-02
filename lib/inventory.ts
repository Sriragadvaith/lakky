import { z } from "zod";
import { departments } from "./departments";

export const printDepartment = "printing-supplies";
export const inventoryDepartments = [
  ...departments.map(({ id, name, image }) => ({ id, name: name.en, image })),
  { id: printDepartment, name: "Xerox & printing", image: "printing" }
];
export const quantityLimit = 1_000_000;
export const indiaTimeZone = "Asia/Kolkata";

const stockCount = z.number().int().min(0).max(quantityLimit);
const itemDetails = z.object({
  name: z.string().trim().min(1).max(120),
  sku: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{1,64}$/),
  pack: z.string().trim().min(1).max(60),
  department: z.string().refine(id => inventoryDepartments.some(department => department.id === id)),
  minimum: stockCount,
  target: stockCount
}).refine(item => item.target > item.minimum, { message: "The target stock must exceed the reorder level.", path: ["target"] });
export type ItemDetails = z.infer<typeof itemDetails>;
export type StockItem = ItemDetails & {
  id: number;
  searchTerms: string;
  quantity: number | null;
  verifiedOn: string | null;
  revision: number;
};

export const weatherLocationSchema = z.object({
  name: z.string().trim().min(1).max(80),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180)
});
export type WeatherLocation = z.infer<typeof weatherLocationSchema>;
export type InventorySettings = { weatherLocation: WeatherLocation | null; supplierPhone: string };
export type InventorySnapshot = { today: string; items: StockItem[]; settings: InventorySettings };

const itemReference = { id: z.number().int().positive(), revision: z.number().int().nonnegative() };
export const inventoryActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), details: itemDetails, quantity: stockCount.nullable() }),
  z.object({ action: z.literal("edit"), ...itemReference, details: itemDetails }),
  z.object({ action: z.literal("count"), ...itemReference, quantity: stockCount }),
  z.object({ action: z.literal("verify"), ...itemReference }),
  z.object({ action: z.literal("location"), location: weatherLocationSchema.nullable() }),
  z.object({ action: z.literal("supplier"), phone: z.string().trim().regex(/^(?:|(?:\+91[ -]?)?[6-9]\d{9})$/) })
]);
export type InventoryAction = z.infer<typeof inventoryActionSchema>;

const businessDate = new Intl.DateTimeFormat("en-CA", { timeZone: indiaTimeZone, dateStyle: "short" });
export function inventoryDay(now = new Date()) {
  return businessDate.format(now);
}

export function stockStatus(item: StockItem) {
  if (item.quantity === null) return "uncounted";
  if (item.quantity === 0) return "missing";
  return item.quantity <= item.minimum ? "low" : "healthy";
}

export function purchaseList(items: StockItem[]) {
  return items.filter(item => item.quantity !== null && (item.quantity === 0 || item.quantity <= item.minimum))
    .sort((first, second) => first.quantity! - second.quantity! || first.name.localeCompare(second.name))
    .map(item => ({ ...item, buy: item.target - item.quantity! }));
}

export const departmentName = (id: string) => inventoryDepartments.find(item => item.id === id)?.name ?? id;

export type WeatherReading = { observedAt: string; temperature: number; humidity: number; wind: number; symbol: string };
export const weatherCities: WeatherLocation[] = [
  { name: "Guntur", latitude: 16.3067, longitude: 80.4365 },
  { name: "Vijayawada", latitude: 16.5062, longitude: 80.6480 },
  { name: "Amaravati", latitude: 16.5730, longitude: 80.3575 },
  { name: "Tenali", latitude: 16.2430, longitude: 80.6400 },
  { name: "Ongole", latitude: 15.5057, longitude: 80.0499 },
  { name: "Nellore", latitude: 14.4426, longitude: 79.9865 },
  { name: "Visakhapatnam", latitude: 17.6868, longitude: 83.2185 },
  { name: "Tirupati", latitude: 13.6288, longitude: 79.4192 },
  { name: "Hyderabad", latitude: 17.3850, longitude: 78.4867 }
];
