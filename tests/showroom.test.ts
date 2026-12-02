import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";

test("showroom assets include a textured, bounded mesh payload and responsive WebP posters", async () => {
  const root = new URL("../public/art/showroom/", import.meta.url);
  const read = (name: string) => readFile(new URL(name, root));
  const [compressed, atlas, poster, mobile] = await Promise.all([
    read("store-v2.glb.gz"), read("packaging-v2.webp"), read("poster-v2.webp"), read("poster-mobile-v2.webp")
  ]);
  const model = gunzipSync(compressed);
  assert.equal(model.subarray(0, 4).toString(), "glTF");
  assert.equal(model.readUInt32LE(4), 2);
  assert.equal(model.readUInt32LE(8), model.length);
  const json = JSON.parse(model.subarray(20, 20 + model.readUInt32LE(12)).toString()) as {
    nodes: { name?: string }[];
    materials: { name?: string }[];
    meshes: { primitives: Array<{ attributes: { POSITION: number; TEXCOORD_0?: number } }> }[];
    accessors: { count: number }[];
  };
  assert(json.nodes.some(node => node.name === "CopierOutput"));
  assert(json.materials.some(material => material.name?.startsWith("PACKAGING_ATLAS_")));
  const primitives = json.meshes.flatMap(mesh => mesh.primitives);
  const triangles = primitives.reduce((sum, primitive) => sum + json.accessors[primitive.attributes.POSITION].count / 3, 0);
  assert(primitives.some(primitive => primitive.attributes.TEXCOORD_0 !== undefined));
  assert(triangles > 20_000 && triangles < 65_000);
  assert(primitives.length < 40);
  assert(compressed.length + atlas.length < 850_000);
  assert(mobile.length < 65_000 && mobile.length < poster.length);
  for (const file of [atlas, poster, mobile]) assert.equal(file.subarray(8, 12).toString(), "WEBP");
});
