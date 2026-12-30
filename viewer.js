// Orthographic preview with a depth buffer so openings and concave parts remain visible.
// Canvas pixels keep this usable on phones and browsers without GPU acceleration.
function previewModel(canvas, model, initialColour) {
  const ctx = canvas.getContext("2d");
  const points = model.points;
  const center = [Infinity, Infinity, Infinity];
  for (let i=0; i<points.length; i++) center[i%3] = Math.min(center[i%3], points[i]);
  const extent = Math.hypot(...model.dims);
  center.forEach((v,i) => center[i] = v + model.dims[i]/2);
  const transformed = new Float32Array(points.length);
  let tilt, yaw, zoom, hex = initialColour, frame, drag;

  function render() {
    frame = null;
    const ratio = drag ? 1 : Math.min(2, window.devicePixelRatio);
    const width = Math.round(canvas.clientWidth*ratio);
    const height = Math.round(canvas.clientHeight*ratio);
    if (!width || !height) return;
    canvas.width = width;
    canvas.height = height;
    const image = ctx.createImageData(width,height);
    const pixels = image.data;
    const depth = new Float32Array(width*height).fill(-Infinity);
    const rgb = hex.match(/\w\w/g).map(s => parseInt(s,16));
    const scale = zoom*Math.min(width,height)/extent;
    const c = Math.cos(yaw), s = Math.sin(yaw), t = Math.sin(tilt), u = Math.cos(tilt);
    for (let i=0; i<points.length; i+=3) {
      const x = (points[i]-center[0])*scale, y = (points[i+1]-center[1])*scale, z = (points[i+2]-center[2])*scale;
      const back = x*s+y*c;
      transformed[i] = width/2 + x*c - y*s;
      transformed[i+1] = height/2 - back*t - z*u;
      transformed[i+2] = z*t - back*u;
    }
    for (let i=0; i<points.length; i+=9) {
      const a = transformed[i], b = transformed[i+1], z = transformed[i+2];
      const ax = transformed[i+3]-a, ay = transformed[i+4]-b, az = transformed[i+5]-z;
      const bx = transformed[i+6]-a, by = transformed[i+7]-b, bz = transformed[i+8]-z;
      const nx = ay*bz-az*by, ny = az*bx-ax*bz, nz = ax*by-ay*bx;
      if (!nz) continue;
      const light = (nz*.5 - nx*.42 - ny*.75)*Math.sign(nz)/Math.hypot(nx,ny,nz);
      const shade = Math.max(.28,.59+.53*light);
      const shine = 28*Math.max(0,light)**5;
      const left = Math.max(0,Math.ceil(a+Math.min(0,ax,bx)));
      const right = Math.min(width-1,Math.floor(a+Math.max(0,ax,bx)));
      const top = Math.max(0,Math.ceil(b+Math.min(0,ay,by)));
      const bottom = Math.min(height-1,Math.floor(b+Math.max(0,ay,by)));
      for (let y=top; y<=bottom; y++) {
        for (let x=left; x<=right; x++) {
          const v = ((x-a)*by-(y-b)*bx)/nz;
          const w = ((y-b)*ax-(x-a)*ay)/nz;
          if (v<0 || w<0 || v+w>1) continue;
          const d = z+v*az+w*bz;
          const p = y*width+x;
          if (depth[p] >= d) continue;
          depth[p] = d;
          pixels[4*p] = rgb[0]*shade+shine;
          pixels[4*p+1] = rgb[1]*shade+shine;
          pixels[4*p+2] = rgb[2]*shade+shine;
          pixels[4*p+3] = 255;
        }
      }
    }
    ctx.putImageData(image,0,0);
  }
  function draw() {
    if (!frame) frame = requestAnimationFrame(render);
  }
  function rotate(dx,dy) {
    yaw += dx;
    tilt = Math.max(-Math.PI/2, Math.min(Math.PI/2, tilt+dy));
    draw();
  }
  function reset() {
    tilt = .62;
    yaw = -.48;
    zoom = 1.1;
    draw();
  }
  const events = new AbortController();
  const listen = (target,type,fn) => target.addEventListener(type,fn,{signal:events.signal});
  listen(canvas,"pointerdown",e => {
    canvas.setPointerCapture(e.pointerId);
    drag = e;
  });
  listen(canvas,"pointermove",e => {
    if (!drag || drag.pointerId !== e.pointerId) return;
    rotate((e.clientX-drag.clientX)/95,(e.clientY-drag.clientY)/95);
    drag = e;
  });
  listen(canvas,"lostpointercapture",() => { drag = null; draw(); });
  listen(canvas,"keydown",e => {
    const delta = {ArrowLeft:[-.16,0], ArrowRight:[.16,0], ArrowUp:[0,-.16], ArrowDown:[0,.16]}[e.key];
    if (delta) { e.preventDefault(); rotate(...delta); }
  });
  listen(document.getElementById("reset"),"click",reset);
  listen(document.getElementById("zoom-in"),"click",() => { zoom = Math.min(3, zoom*1.15); draw(); });
  listen(document.getElementById("zoom-out"),"click",() => { zoom = Math.max(.35, zoom/1.15); draw(); });
  const observer = new ResizeObserver(draw);
  observer.observe(canvas);
  reset();
  return {
    colour(value) { if (value !== hex) { hex = value; draw(); } },
    dispose() { observer.disconnect(); events.abort(); cancelAnimationFrame(frame); }
  };
}
