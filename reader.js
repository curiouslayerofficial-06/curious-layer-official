importScripts("geometry.js");

onmessage = async ({data: file}) => {
  try {
    const buffer = await file.arrayBuffer();
    let points;
    if (/\.stl$/i.test(file.name)) {
      points = parseSTL(buffer);
    } else {
      importScripts("assets/occt/occt-import-js.js");
      const occt = await occtimportjs({ locateFile: name => "assets/occt/" + name });
      points = stepTriangles(occt, buffer);
    }
    postMessage(analyse(points), [points.buffer]);
  } catch (err) {
    postMessage({error: err.message || "Unable to read this model. Try a new STL export."});
  }
};
