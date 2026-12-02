export const sceneSpots = [
  { id: "groceries", href: "/departments/groceries", position: [-3.63, 2.83, -.83] },
  { id: "sangam-dairy", href: "/departments/sangam-dairy", position: [-3.07, 1.47, -.79] },
  { id: "beverages", href: "/departments/beverages", position: [.32, 2.67, -.82] },
  { id: "chocolates", href: "/departments/chocolates", position: [-3.26, .98, 1.15] },
  { id: "stationery", href: "/departments/stationery", position: [.16, .92, 1.15] },
  { id: "printing", href: "/services/printing", position: [3.70, 1.1, 1.69] },
  { id: "online", href: "/services/online", position: [2.89, 1.73, -1.18] }
] as const;

export type SpotId = typeof sceneSpots[number]["id"];
