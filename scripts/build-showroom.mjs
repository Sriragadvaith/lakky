import { mkdir, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import {
  BoxGeometry, Color, CylinderGeometry, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshPhysicalMaterial,
  MeshStandardMaterial, Object3D, Shape, Vector2
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";

// The exporter uses FileReader for the binary buffer. The model keeps its texture external.
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(result => { this.result = result; this.onloadend?.(); }, error => this.onerror?.(error));
  }
};

const scene = new Group();
scene.name = "Smart_General_Store_Showroom";
const surface = (name, color, roughness, metalness = 0, extra = {}) =>
  new MeshStandardMaterial({ name, color, roughness, metalness, ...extra });
const matte = {
  emerald: surface("Painted forest green", "#24483a", .47),
  deep: surface("Recessed lacquer", "#102921", .47),
  sage: surface("Satin green enamel", "#305949", .39),
  bronze: surface("Brushed antique brass", "#ac8755", .28, .74),
  wood: surface("Sealed pale oak", "#b0875c", .48),
  stone: surface("Honed limestone", "#9f8c73", .61),
  white: surface("Warm white ABS", "#ecece6", .34),
  light: surface("Cool white ABS", "#dce0df", .42),
  gray: surface("Graphite inserts", "#54625f", .43),
  black: surface("Matte graphite", "#262f30", .49),
  void: surface("Deep cavities", "#111816", .74),
  paper: surface("Uncoated copier paper", "#f1ebd8", .89),
  ink: surface("Printed ink", "#77938b", .67),
  cap: surface("Satin ivory caps", "#f4e9d4", .35),
  blue: surface("Deep blue caps", "#36607c", .37),
  red: surface("Crimson caps", "#af3431", .36),
  foil: surface("PACKAGING_ATLAS_SATIN", "#ffffff", .39, .07),
  wrap: surface("PACKAGING_ATLAS_PAPER", "#ffffff", .66),
  monitor: surface("Backlit display pixels", "#5f9880", .32, .04, { emissive: new Color("#244d48"), emissiveIntensity: .42 }),
  lamp: surface("Warm strip lights", "#ffda97", .24, 0, { emissive: new Color("#ffc577"), emissiveIntensity: 1.8 })
};

function liquid(name, color, clear = false) {
  return new MeshPhysicalMaterial({
    name, color, roughness: clear ? .18 : .28, metalness: .02, clearcoat: .72, clearcoatRoughness: .2,
    transmission: clear ? .18 : 0, thickness: clear ? .035 : 0
  });
}

const flavors = [
  { body: liquid("Dark cola in ribbed PET", "#3d241c"), tile: 5, cap: matte.red },
  { body: liquid("Lime PET", "#59813c", true), tile: 6, cap: matte.cap },
  { body: liquid("Mango drink in PET", "#d28324"), tile: 7, cap: matte.cap },
  { body: liquid("Clear water in PET", "#b8d1cc", true), tile: 8, cap: matte.blue },
  { body: liquid("Citrus drink in PET", "#b3ae56", true), tile: 6, cap: matte.cap },
  { body: liquid("Red fruit drink in PET", "#742a31"), tile: 5, cap: matte.red }
];

const transform = new Object3D();
const batches = new Map();
const parentFor = new Map();

function atlas(geometry, tile) {
  const uv = geometry.getAttribute("uv");
  const column = tile % 4;
  const row = Math.floor(tile / 4);
  const inset = .007;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (column + inset + uv.getX(i) * (1 - 2 * inset)) / 4,
      (row + inset + (1 - uv.getY(i)) * (1 - 2 * inset)) / 4);
  }
}

function add(geometry, material, position, { rotation = [0, 0, 0], tile, group = "Shop" } = {}) {
  transform.position.set(...position);
  transform.rotation.set(...rotation);
  transform.updateMatrix();
  geometry.applyMatrix4(transform.matrix);
  if (tile !== undefined) atlas(geometry, tile);
  const geometryForBatch = geometry.index ? geometry.toNonIndexed() : geometry;
  const id = group + "/" + material.name;
  const batch = batches.get(id) ?? { group, material, pieces: [] };
  batch.pieces.push(geometryForBatch);
  batches.set(id, batch);
}

function box(size, position, material, radius = 0, options) {
  const [x, y, z] = size;
  const geometry = radius ? new RoundedBoxGeometry(x, y, z, 1, Math.min(radius, ...size.map(value => value / 2))) : new BoxGeometry(x, y, z);
  add(geometry, material, position, options);
}

function cylinder(radius, height, position, material, tile) {
  add(new CylinderGeometry(radius, radius, height, 16), material, position, { tile });
}

function revolve(profile, position, material, tile) {
  add(new LatheGeometry(profile.map(point => new Vector2(...point)), 18), material, position, { tile });
}

function retailPouch(x, y, z, width, height, depth, tile, lean = 0) {
  // The welded edges are narrow and stiff. The filled middle has a rounded taper.
  const front = new Shape();
  front.moveTo(-width * .46, -.01);
  front.quadraticCurveTo(-width * .53, height * .47, -width * .41, height * .88);
  front.lineTo(-width * .46, height);
  front.lineTo(width * .46, height);
  front.lineTo(width * .41, height * .88);
  front.quadraticCurveTo(width * .52, height * .48, width * .47, -.01);
  front.closePath();
  const pouch = new ExtrudeGeometry(front, { depth, steps: 1, bevelEnabled: true,
    bevelSegments: 1, bevelThickness: .024, bevelSize: .018, curveSegments: 4 });
  // Extruded front faces are in local length units. Convert to pack-relative artwork coordinates.
  const uv = pouch.getAttribute("uv");
  const points = pouch.getAttribute("position");
  for (let i = 0; i < uv.count; i++) uv.setXY(i,
    Math.max(0, Math.min(1, points.getX(i) / (width + .035) + .5)),
    Math.max(0, Math.min(1, (points.getY(i) + .018) / (height + .04))));
  add(pouch, matte.foil, [x, y + .022, z], { tile, rotation: [0, lean, 0] });
  box([width * .88, .014, depth + .015], [x, y + height + .022, z + depth / 2], matte.wrap, .004, { tile, rotation: [0, lean, 0] });
}

function bottle(x, y, z, h, r, flavor) {
  const { body, tile, cap } = flavor;
  revolve([[r * .6, .015], [r * .91, .024], [r, h * .13], [r * .94, h * .20],
    [r, h * .26], [r * .95, h * .31], [r, h * .37], [r, h * .66], [r * .86, h * .75],
    [r * .65, h * .83], [r * .40, h * .9], [r * .38, h * .99]], [x, y, z], body);
  cylinder(r * .395, h * .245, [x, y + h * .516, z], body);
  // Full cylinder labels wrap around the PET. Front-aligned strip gives legible art at this scale.
  revolve([[r * 1.006, h * .39], [r * 1.006, h * .64]], [x, y, z], matte.foil, tile);
  cylinder(r * .445, h * .069, [x, y + h * .992, z], cap);
  cylinder(r * .416, h * .023, [x, y + h * .945, z], cap);
}

function dairyCup(x, y, z, tile) {
  revolve([[.086, .01], [.095, .025], [.134, .18], [.139, .196]], [x, y, z], matte.wrap, tile);
  cylinder(.144, .018, [x, y + .198, z], matte.cap);
  cylinder(.146, .009, [x, y + .187, z], matte.cap);
}

function jar(x, y, z) {
  const body = flavors[2].body;
  revolve([[.103, .006], [.116, .022], [.122, .07], [.122, .223], [.107, .244], [.095, .27]], [x, y, z], body);
  revolve([[.124, .081], [.124, .203]], [x, y, z], matte.wrap, 4);
  cylinder(.112, .026, [x, y + .266, z], matte.bronze);
}

// Plinth, stone tiles, enhanced shelf divisions and under-shelf luminaires.
box([10.92, .31, 4.52], [0, -.306, 0], matte.deep, .135);
box([10.94, .022, 4.54], [0, -.18, 0], matte.bronze, .011);
box([10.89, .18, 4.48], [0, -.091, 0], matte.emerald, .085);
box([10.49, .12, 4.17], [0, .025, 0], matte.stone, .048);
for (let x = -4.65; x < 5; x += .77) box([.009, .003, 4.08], [x, .087, 0], matte.wood);
for (const z of [-1.4, -.67, .05, .78, 1.5]) box([10.36, .003, .009], [0, .087, z], matte.wood);
box([10.43, 3.2, .16], [0, 1.69, -1.85], matte.emerald, .03);
box([10.52, .18, 1.14], [0, 3.31, -1.33], matte.deep, .039);
box([10.51, .028, .025], [0, 3.36, -.751], matte.bronze, .008);
for (const x of [-5.11, -1.42, 1.76, 5.06]) {
  box([.15, 3.13, .98], [x, 1.66, -1.32], matte.sage, .022);
  box([.021, 2.9, .019], [x, 1.7, -.818], matte.bronze, .004);
}
const shelves = [.45, 1.13, 1.82, 2.52];
for (const [cx, width] of [[-3.25, 3.56], [.16, 3.08]]) {
  for (const y of [...shelves, 3.17]) {
    box([width, .085, .98], [cx, y, -1.32], matte.wood, .021);
    box([width, .035, .048], [cx, y + .011, -.817], matte.bronze, .008);
    box([width * .92, .016, .045], [cx, y - .047, -.923], matte.lamp, .006);
  }
  for (let i = 0; i < 2; i++) {
    const offset = i ? .25 : -.25;
    box([width * .47, .21, .11], [cx + width * offset, .228, -.844], matte.deep, .015);
    box([.28, .025, .025], [cx + width * offset, .27, -.772], matte.bronze, .009);
  }
}

for (let i = 0; i < 9; i++) {
  const x = -4.83 + i * .393;
  retailPouch(x, 2.57, -1.22, .27, .43 + (i % 3) * .034, .118, i % 2, (i % 3 - 1) * .15);
  if (i < 5) retailPouch(x, 1.87, -1.23, .29, .39, .105, i % 3 === 0 ? 1 : 2, (i % 3 - 1) * .14);
  else bottle(x, 1.87, -1.14, .44, .099, { body: i % 2 ? matte.white : matte.blue, tile: i % 2 ? 14 : 13, cap: matte.cap });
  if (i % 3 === 0) jar(x, 1.18, -1.13);
  else if (i % 3 === 1) dairyCup(x, 1.18, -1.13, 3);
  else retailPouch(x, 1.18, -1.22, .28, .37, .095, 2, -.12);
  box([.245, .278, .16], [x, .63, -1.13], matte.wrap, .025, { tile: i % 2 ? 14 : 1 });
}
for (let i = 0; i < 10; i++) {
  const x = -1.17 + i * .303;
  bottle(x, 2.567, -1.13, .39 + (i % 3) * .035, .103 + (i % 3) * .004, flavors[i % flavors.length]);
  bottle(x, 1.867, -1.13, .45 + (i % 4) * .024, .106, flavors[(i + 2) % flavors.length]);
  if (i % 3 === 0) retailPouch(x, 1.18, -1.23, .242, .42, .085, 11, -.085);
  else box([.232, .32, .095], [x, 1.35, -1.08], matte.wrap, .022, { tile: i % 2 ? 9 : 10, rotation: [.06, .08, 0] });
  box([.216, .142, .284], [x, .574, -1.11], matte.foil, .018, { tile: i % 2 ? 10 : 9 });
}

// Low islands with inset panels, stationary stacks, real binding and small retail stock.
for (const [cx, width] of [[-3.3, 2.88], [.07, 2.21]]) {
  box([width, .60, 1.09], [cx, .39, .91], matte.deep, .046);
  box([width + .12, .085, 1.21], [cx, .735, .91], matte.wood, .035);
  for (const pos of [-.25, .25]) {
    box([width * .455, .39, .028], [cx + width * pos, .38, 1.47], matte.sage, .026);
    box([.135, .025, .038], [cx + width * pos, .42, 1.50], matte.bronze, .009);
  }
}
for (let i = 0; i < 7; i++) {
  const x = -4.42 + .352 * i;
  box([.266, .094, .427], [x, .833, .95], matte.foil, .021, { tile: i % 2 ? 9 : 10, rotation: [0, (i % 3 - 1) * .13, 0] });
}
for (let i = 0; i < 5; i++) {
  const x = -.738 + .364 * i;
  box([.279, .09, .44], [x, .826, .95], matte.paper, .014);
  box([.285, .013, .448], [x, .875, .95], matte.wrap, .005, { tile: i % 3 ? 12 : 15 });
  box([.023, .115, .448], [x - .136, .829, .95], matte.sage, .008);
}

function copier(x, y, z, scale, counterModel = false) {
  const pos = (a, b, c) => [x + a * scale, y + b * scale, z + c * scale];
  const part = (a, b, c, w, h, d, material, radius = .04, rotation) =>
    box([w * scale, h * scale, d * scale], pos(a, b, c), material, radius * scale, { rotation });
  const lower = counterModel ? .42 : .83;
  const top = lower + .56;
  part(0, .075, -.018, 1.18, .15, .98, matte.black, .065);
  part(0, lower / 2 + .07, -.11, 1.29, lower, .91, matte.light, .10);
  part(-.575, lower / 2 + .09, .003, .19, lower, 1.02, matte.white, .076);
  part(.572, lower / 2 + .09, .003, .19, lower, 1.02, matte.white, .076);
  const drawers = counterModel ? 1 : 3;
  for (let i = 0; i < drawers; i++) {
    const height = .21 + i * .195;
    part(0, height, .433, 1.099, .173, .093, matte.white, .035);
    part(0, height + .022, .478, .361, .031, .022, matte.void, .014);
    part(.465, height + .047, .479, .057, .013, .009, matte.gray, .004);
  }
  part(0, lower + .127, -.14, 1.29, .24, 1.0, matte.black, .082);
  part(-.545, lower + .195, .065, .224, .339, .942, matte.white, .065);
  part(.548, lower + .195, .065, .224, .339, .942, matte.white, .065);
  part(0, lower + .103, .405, .889, .059, .529, matte.gray, .025);
  part(0, lower + .15, .545, .728, .059, .407, matte.black, .018, [-.105, 0, 0]);
  part(0, top - .153, -.024, 1.424, .225, 1.096, matte.white, .073);
  part(-.12, top - .013, -.103, 1.14, .081, .866, matte.gray, .05);
  part(-.12, top + .034, -.12, 1.13, .072, .851, matte.light, .047);
  part(-.275, top + .104, -.27, .738, .14, .52, matte.white, .059);
  part(.10, top + .121, -.242, .395, .052, .409, matte.black, .033, [.135, 0, 0]);
  part(.079, top + .169, -.097, .37, .012, .29, matte.paper, .004, [.158, 0, 0]);
  part(.451, top + .015, .395, .512, .112, .32, matte.black, .033, [.23, 0, 0]);
  part(.444, top + .077, .382, .354, .023, .204, matte.monitor, .012, [.23, 0, 0]);
  part(.664, top + .063, .39, .031, .019, .043, matte.lamp, .007, [.23, 0, 0]);
  for (let i = 0; i < 7; i++) part(.657, lower + .018 - i * .024, .027, .018, .01, .26, matte.black, .004);
}

// Separate digital bay with a clear view of the floor-standing copier and the equipment counter.
box([2.82, .89, .88], [3.455, .54, -1.255], matte.deep, .055);
box([2.89, .082, 1.005], [3.455, 1.03, -1.255], matte.wood, .031);
for (const x of [2.51, 3.44, 4.37]) {
  box([.82, .64, .03], [x, .52, -.805], matte.sage, .027);
  box([.165, .026, .035], [x, .683, -.779], matte.bronze, .01);
}
copier(3.71, .086, 1.045, 1.13);
copier(4.45, 1.076, -1.305, .58, true);

const monitorX = 2.95;
box([.51, .045, .28], [monitorX, 1.104, -1.263], matte.black, .025);
box([.108, .35, .106], [monitorX, 1.283, -1.322], matte.black, .022);
box([.95, .607, .098], [monitorX, 1.544, -1.32], matte.black, .048);
box([.853, .486, .014], [monitorX, 1.565, -1.263], matte.monitor, .015);
box([.822, .091, .01], [monitorX, 1.747, -1.254], matte.void, .008);
for (let i = 0; i < 5; i++) box([.411 - .024 * i, .02, .008], [monitorX -.107, 1.641 - i * .065, -1.251], matte.ink, .004);
box([.747, .044, .263], [monitorX -.042, 1.101, -.934], matte.black, .028);
for (let row = 0; row < 3; row++) for (let i = 0; i < 11; i++) {
  box([.049, .012, .053], [monitorX -.369 + i * .061, 1.129, -.996 + row * .064], matte.gray, .008);
}
box([.095, .045, .154], [monitorX + .439, 1.102, -.938], matte.gray, .039);
box([.589, .117, .37], [2.264, 1.13, -1.143], matte.light, .042);
box([.572, .023, .357], [2.264, 1.196, -1.147], matte.gray, .01);
box([.556, .07, .232], [3.65, 1.119, -1.167], matte.black, .032);
box([.438, .017, .01], [3.65, 1.128, -1.042], matte.void, .004);
for (let i = 0; i < 2; i++) {
  const x = 2.665 + i * 1.26;
  box([.96, .657, .034], [x, 2.426 - i * .040, -1.74], matte.bronze, .019);
  box([.91, .605, .011], [x, 2.426 - i * .040, -1.718], matte.wrap, .006, { tile: i ? 8 : 15 });
}
for (let i = 0; i < 8; i++) box([.54, .008, .356], [2.21 + i * .004, .097 + i * .008, .992], matte.paper, .004);

// Animated output lives in its own group. The runtime eases its Z position once.
box([.67, .008, .39], [0, 0, 0], matte.paper, .004, { group: "CopierOutput" });
for (let i = 0; i < 5; i++) {
  box([.38 - .012 * i, .003, .016], [-.018, .006, -.098 + i * .046], matte.ink, .002, { group: "CopierOutput" });
}

for (const { group, material, pieces } of batches.values()) {
  if (!parentFor.has(group)) {
    const node = new Group();
    node.name = group;
    scene.add(node);
    parentFor.set(group, node);
  }
  const geometry = mergeGeometries(pieces);
  if (!geometry) throw new Error("Could not merge " + material.name);
  const mesh = new Mesh(geometry, material);
  mesh.name = material.name.replace(/[^a-zA-Z0-9]+/g, "_");
  parentFor.get(group).add(mesh);
}
parentFor.get("CopierOutput").position.set(3.71, 1.217, 1.442);
const model = await new GLTFExporter().parseAsync(scene, { binary: true });
const geometryCount = [...batches.values()].reduce((sum, batch) =>
  sum + batch.pieces.reduce((count, piece) => count + piece.getAttribute("position").count / 3, 0), 0);
const destination = new URL("../public/art/showroom/", import.meta.url);
const compressed = gzipSync(Buffer.from(model), { level: 9 });
await mkdir(destination, { recursive: true });
await writeFile(new URL("store-v2.glb.gz", destination), compressed);
console.log(`Showroom: ${Math.round(geometryCount)} triangles in ${batches.size} material groups. ${compressed.byteLength} bytes compressed.`);
