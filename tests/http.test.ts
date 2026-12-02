import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { sameOrigin, validAttachment } from "../lib/http";
import { BodyError, readJson, readMultipart } from "../lib/request-body";

test("configured origin governs writes and cross-site browser requests are rejected", () => {
  const previous = process.env.SITE_URL;
  try {
    process.env.SITE_URL = "https://shop.example/";
    const incoming = (origin: string, site = "same-origin") => new Request("http://internal-proxy/admin", {
      headers: { origin, "sec-fetch-site": site }
    });
    assert(sameOrigin(incoming("https://shop.example")));
    assert(!sameOrigin(incoming("http://internal-proxy")));
    assert(!sameOrigin(incoming("https://shop.example", "cross-site")));
    assert(!sameOrigin(new Request("https://shop.example/")));
  } finally {
    if (previous === undefined) delete process.env.SITE_URL;
    else process.env.SITE_URL = previous;
  }
});

test("request parsing handles normal forms and caps bodies without a Content-Length header", async () => {
  const json = (body: string, type = "application/json") => new Request("http://shop.example/", {
    method: "POST", body, headers: { "content-type": type }
  });
  assert.deepEqual(await readJson(json('{"count":1}'), 32), { count: 1 });
  await assert.rejects(readJson(json('"long content"'), 5), { status: 413 });
  await assert.rejects(readJson(json('{"count":'), 32), { status: 400 });
  await assert.rejects(readJson(json('{"count":1}', "text/plain"), 32), { status: 415 });
  const form = new FormData();
  form.set("request", '{"service":"xerox"}');
  form.set("file", new File(["example"], "test.pdf", { type: "application/pdf" }));
  const multipart = () => new Request("http://shop.example/", { method: "POST", body: form });
  assert.equal((await readMultipart(multipart(), 1024)).get("request"), '{"service":"xerox"}');
  const large = multipart();
  const bytes = await large.arrayBuffer();
  const replay = new Request(large.url, { method: "POST", headers: large.headers, body: bytes });
  await assert.rejects(readMultipart(replay, 10), error => error instanceof BodyError && error.status === 413);
});

test("attachment checks validate real bundled image headers and the PDF envelope", async () => {
  const png = await readFile(new URL("../app/icon.png", import.meta.url));
  const webp = await readFile(new URL("../public/art/dairy.webp", import.meta.url));
  assert(await validAttachment(new File([png], "icon.PNG", { type: "image/png" })));
  assert(await validAttachment(new File([webp], "dairy.webp", { type: "image/webp" }), true));
  assert(!await validAttachment(new File([webp], "dairy.webp", { type: "image/webp" })));
  assert(!await validAttachment(new File([webp.subarray(0, 16)], "dairy.webp", { type: "image/webp" }), true));
  assert(!await validAttachment(new File([png], "icon", { type: "image/png" })));
  assert(!await validAttachment(new File(["%PDF-1.7\ntruncated without trailer"], "sheet.pdf", { type: "application/pdf" })));
  assert(await validAttachment(new File(["%PDF-1.7\nfixture\n%%EOF\n"], "sheet.pdf", { type: "application/pdf" })));
});
