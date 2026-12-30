// One contiguous triangle list for analysis, rendering and the sample STL.
const maxTriangles = 500000;
function parseSTL(buffer) {
  const view = new DataView(buffer);
  const count = buffer.byteLength >= 84 ? view.getUint32(80, true) : 0;
  if (count && buffer.byteLength === 84 + 50 * count) {
    if (count > maxTriangles) throw Error("Please export a mesh with fewer than 500,000 triangles.");
    const points = new Float32Array(count * 9);
    for (let f = 0; f < count; f++) {
      for (let i = 0; i < 9; i++) points[f*9+i] = view.getFloat32(96 + f*50 + i*4, true);
    }
    return points;
  }
  const text = new TextDecoder().decode(buffer);
  if (!/^\s*solid\b/i.test(text) || !/endsolid\b/i.test(text)) throw Error("Invalid STL. Check the export or try a STEP file.");
  const points = [];
  for (const match of text.matchAll(/\bvertex\s+(\S+)\s+(\S+)\s+(\S+)/gi)) {
    points.push(Number(match[1]), Number(match[2]), Number(match[3]));
    if (points.length > 9 * maxTriangles) throw Error("Please reduce the mesh resolution.");
  }
  return new Float32Array(points);
}

function stepTriangles(occt, buffer) {
  const result = occt.ReadStepFile(new Uint8Array(buffer), {
    linearUnit: "millimeter", linearDeflectionType: "absolute_value",
    linearDeflection: 0.05, angularDeflection: 0.35
  });
  if (!result.success || !result.meshes.length) throw Error("No 3D solid found. Export the part as STEP or STL.");
  const count = result.meshes.reduce((n, m) => n + m.index.array.length, 0);
  if (count > 3 * maxTriangles) throw Error("This model is too detailed. Export a reduced STL.");
  const points = new Float32Array(count * 3);
  let i = 0;
  for (const mesh of result.meshes) {
    const positions = mesh.attributes.position.array;
    for (const k of mesh.index.array) {
      for (let j = 0; j < 3; j++) points[i++] = positions[3*k+j];
    }
  }
  return points;
}

function analyse(points) {
  if (points.length < 36 || points.length % 9) throw Error("Incomplete mesh. Export a closed solid.");
  const min = [Infinity, Infinity, Infinity], max = min.map(() => -Infinity);
  for (let i = 0; i < points.length; i++) {
    const n = points[i], axis = i % 3;
    if (!Number.isFinite(n)) throw Error("Invalid coordinates in the model.");
    min[axis] = Math.min(min[axis], n);
    max[axis] = Math.max(max[axis], n);
  }
  const dims = max.map((v, i) => v - min[i]);
  if (dims.some(n => n <= 0)) throw Error("The file is flat. Please export a solid model.");
  // Match opposite directed edges, welding duplicate vertices to a micron.
  const ids = new Map(), edges = new Set();
  function vertex(i) {
    const key = Math.round(points[i]*1000) + "," + Math.round(points[i+1]*1000) + "," + Math.round(points[i+2]*1000);
    if (!ids.has(key)) ids.set(key, ids.size);
    return ids.get(key);
  }
  function edge(a, b) {
    const radix = 3 * maxTriangles;
    if (!edges.delete(b*radix+a)) {
      if (edges.has(a*radix+b)) throw Error("Overlapping or reversed faces. Repair the solid and export again.");
      edges.add(a*radix+b);
    }
  }
  let area = 0, signedVolume = 0;
  for (let i = 0; i < points.length; i += 9) {
    const a = vertex(i), b = vertex(i+3), c = vertex(i+6);
    if (a === b || b === c || a === c) continue;
    edge(a,b); edge(b,c); edge(c,a);
    const x = points[i], y = points[i+1], z = points[i+2];
    const ux = points[i+3]-x, uy = points[i+4]-y, uz = points[i+5]-z;
    const vx = points[i+6]-x, vy = points[i+7]-y, vz = points[i+8]-z;
    const nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx;
    area += Math.hypot(nx,ny,nz)/2;
    signedVolume += ((x-min[0])*nx + (y-min[1])*ny + (z-min[2])*nz)/6;
  }
  const volume = Math.abs(signedVolume);
  if (edges.size || !volume || volume > dims[0]*dims[1]*dims[2]*1.001) {
    throw Error("Cannot measure a closed solid. Repair the mesh or export a single part.");
  }
  return { dims, volume, area, points };
}

// This example passes through exactly the same binary STL reader as a customer's part.
function sampleGear() {
  const triangles = [];
  const quad = (a,b,c,d) => triangles.push(...a,...b,...c,...a,...c,...d);
  const teeth = 18;
  const segments = teeth*6;
  function section(i) {
    const angle = (i % segments) * 2*Math.PI / segments;
    const point = (r,z) => [r*Math.cos(angle), r*Math.sin(angle), z];
    const radius = [32,32,36,36,36,32][i%6];
    return [point(radius,0),point(radius,11),point(15,11),point(15,17),point(7,17),point(7,0)];
  }
  for (let i=0; i<segments; i++) {
    const a = section(i), b = section(i+1);
    for (let j=0; j<a.length; j++) {
      const next = (j+1)%a.length;
      quad(a[j],b[j],b[next],a[next]);
    }
  }
  const count = triangles.length/9;
  const buffer = new ArrayBuffer(84+count*50);
  const view = new DataView(buffer);
  view.setUint32(80,count,true);
  triangles.forEach((v,i) => view.setFloat32(96+50*Math.floor(i/9)+(i%9)*4,v,true));
  return new File([buffer], "Curious-Layer-sample-gear.stl", {type:"model/stl"});
}
