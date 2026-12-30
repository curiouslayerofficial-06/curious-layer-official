// Run with node --test (Node 20+). No browser or network required.
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");
const source = name => readFileSync(require.resolve("../" + name + ".js"),"utf8");
const api = vm.runInNewContext(source("geometry") + "\n" + source("pricing") +
  "\n({analyse,parseSTL,sampleGear,estimate,boxMetrics,materials})", { TextDecoder, File });

const config = {material:"PLA", infill:20, layer:0.2, quantity:1};
const model = api.boxMetrics([50,50,50]);

test("binary STL from the sample generator is a closed shape", async () => {
  const bytes = await api.sampleGear().arrayBuffer();
  const gear = api.analyse(api.parseSTL(bytes));
  assert.equal(gear.dims[2],17);
  assert.equal(Math.round(gear.volume),41595);
  assert.throws(() => api.parseSTL(bytes.slice(0,-1)));
});

test("ASCII STL uses enclosed volume, independent of translation", () => {
  const vertices = ["8 8 8","18 8 8","8 18 8","8 8 18"];
  const body = ["021","013","032","123"].map(indices =>
    "facet normal 0 0 0\nouter loop\n" +
    [...indices].map(i => "vertex " + vertices[i]).join("\n") +
    "\nendloop\nendfacet").join("\n");
  const bytes = new TextEncoder().encode("solid test\n" + body + "\nendsolid test");
  const points = api.parseSTL(bytes.buffer);
  assert.ok(Math.abs(api.analyse(points).volume - 1000/6)<1e-7);
  assert.throws(() => api.analyse(points.slice(9)));
  points[1] = NaN;
  assert.throws(() => api.analyse(points));
});

test("one setup fee, quantity scaling, material densities and a fixed floor", () => {
  assert.equal(Object.keys(api.materials).length,7);
  for (const [material, mat] of Object.entries(api.materials)) {
    const part = api.estimate(model,{...config,material,infill:100});
    const batch = api.estimate(model,{...config,material,infill:100,quantity:5});
    assert.equal(part.grams,125*mat.density);
    assert.equal(batch.grams,5*part.grams);
    assert.equal(batch.setup,150);
    assert.ok(batch.low >= 150);
    assert.ok(batch.high > batch.low);
    assert.ok(api.estimate(model,{...config,material}).grams < part.grams);
    assert.ok(api.estimate(model,{...config,material,infill:100,layer:0.12}).processing > part.processing);
  }
});

test("reject invalid quantities and parts outside the printer envelope", () => {
  for (const quantity of [0,1.5,101,NaN]) assert.equal(api.estimate(model,{...config,quantity}),null);
  for (const x of [0,-5,256.1,NaN]) assert.equal(api.estimate(api.boxMetrics([x,50,40]),config),null);
  assert.ok(api.estimate(api.boxMetrics([256,1,1]),config));
});
