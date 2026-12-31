(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const money = value => "₹" + value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const range = result => money(result.low) + " – " + money(result.high);
  const size = model => model.dims.map(n => +n.toFixed(2)).join(" × ") + " mm";
  const slicerFields = [$("slice-g"), $("slice-min")];
  function clearSlicer() {
    slicerFields.forEach(input => { input.value = ""; });
  }
  function slicerValues() {
    if (slicerFields.every(input => !input.value && input.validity.valid)) return null;
    const [grams, minutes] = slicerFields.map(input => input.validity.valid ? input.valueAsNumber : NaN);
    return { grams, minutes };
  }
  const options = () => ({
    slicer: slicerValues(),
    material, layer: +$("layer").value, infill: +$("infill").value, quantity: +$("quantity").value
  });
  let material = "PLA", colour = "Orange", file = null, model = null;
  let manual = false, worker = null, timeout, viewer, current = null;
  const dimFields = [...$("manual").querySelectorAll("input")];
  const email = window.CURIOUS_LAYER.contact.email;

  function route() {
    const quoting = location.hash === "#quote";
    $("home").hidden = quoting;
    $("quote").hidden = !quoting;
    $("learn").hidden = quoting;
    updateBar();
    if (quoting || location.hash === "#home") window.scrollTo(0, 0);
    else if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    document.querySelectorAll(".main-nav a").forEach(a => {
      if (a.hash === (location.hash || "#home") || (quoting && a.hash === "#home")) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }
  function showQuote() {
    location.hash = "quote";
    route();
  }
  window.addEventListener("hashchange", route);
  function updateBar() {
    const bounds = $("summary").getBoundingClientRect();
    $("mobile-total").hidden = !current || $("quote").hidden || bounds.top < innerHeight - 50;
  }
  $("mobile-total").onclick = () => $("summary").scrollIntoView();
  window.addEventListener("scroll", updateBar, { passive:true });
  window.addEventListener("resize", updateBar);

  function makeButton(parent, click, title) {
    const button = document.createElement("button");
    button.type = "button";
    button.onclick = click;
    if (title) {
      button.title = title;
      button.setAttribute("aria-label", title);
    }
    $(parent).append(button);
    return button;
  }
  function mark(container, value) {
    for (const b of $(container).children) b.setAttribute("aria-pressed", String(b.value === value));
  }

  Object.entries(materials).forEach(([name, mat], i) => {
    function choose() {
      if (material !== name) clearSlicer();
      material = name;
      $("comparison").close();
      showQuote();
      refresh();
    }
    const spool = '<span class="spool" style="--x:' + (i % 4 * 100/3) + '%;--y:' + Math.floor(i/4)*100 + '%"></span>';
    const card = makeButton("catalogue", choose);
    card.innerHTML = spool + "<b>" + name + "</b><small>" + mat.tag + "</small>";
    const row = makeButton("comparison-list", choose);
    row.innerHTML = spool + "<b>" + name + "</b><strong></strong><small>" + mat.use + "</small>";
    const button = makeButton("filaments", () => { if (material !== name) clearSlicer(); material = name; refresh(); });
    button.textContent = button.value = name;
  });

  function compare() {
    const rows = $("comparison-list").children;
    Object.keys(materials).forEach((key, i) => {
      const cost = estimate(measurements(), { ...options(), slicer:null, material:key });
      rows[i].querySelector("strong").textContent = cost ? range(cost) : "Select →";
    });
    $("comparison").showModal();
  }
  $("compare").onclick = $("guide").onclick = compare;
  document.querySelectorAll(".dismiss").forEach(button => button.onclick = () => button.closest("dialog").close());

  const filters = {
    Orange: "none", Black: "url(#black-part)", White: "url(#white-part)",
    Blue: "hue-rotate(200deg) saturate(.88)", Green: "hue-rotate(130deg) saturate(.78)",
    Red: "hue-rotate(-27deg)", Grey: "grayscale(1)", Yellow: "hue-rotate(24deg)", Natural: "grayscale(.86) brightness(1.34)"
  };
  for (const parent of ["preview-colours", "colours"]) {
    const list = parent === "colours" ? Object.keys(colours) : ["Orange", "Black", "White", "Blue", "Green"];
    list.forEach(name => {
      const button = makeButton(parent, () => { colour = name; refresh(); }, name);
      button.className = "swatch";
      button.style.setProperty("--colour", colours[name]);
      button.value = name;
    });
  }

  function measurements() {
    if (manual) return boxMetrics(dimFields.map(field => +field.value));
    if (!model) return null;
    const factor = +$("units").value;
    return { dims:model.dims.map(n => n*factor), area:model.area*factor**2, volume:model.volume*factor**3 };
  }

  function refresh() {
    const m = measurements();
    const settings = options();
    mark("filaments", material);
    mark("colours", colour);
    mark("preview-colours", colour);
    $("preview-name").textContent = material + " · " + colour;
    $("colour-name").textContent = colour;
    $("bearing").style.filter = filters[colour];
    $("bearing").alt = "Illustration of a printed bearing mount in " + colour.toLowerCase();
    viewer?.colour(colours[colour]);
    $("percent").textContent = settings.infill + "%";
    $("use").textContent = materials[material].use;
    $("manual").hidden = !manual;
    $("empty").hidden = manual || !!worker || !!model;
    $("preview").hidden = manual || !model;
    $("replace").hidden = manual || (!model && !worker);
    $("switch-mode").textContent = manual ? "Use a 3D file instead" : "Enter dimensions instead";
    if (model && !manual) $("metrics").textContent = size(m) + " · " + +(m.volume / 1000).toFixed(3) + " cm³";
    current = estimate(m, settings);
    let note = manual ? "Rough box estimate" : "Estimated total";
    if (!m) note = worker ? "Reading your model…" : "Add a model or enter dimensions.";
    else if (m.dims.some(n => n > rates.buildLimit + 0.00001)) note = "Exceeds the 256 × 256 × 256 mm build volume. Check units or split the part.";
    else if (manual && dimFields.some(field => !field.validity.valid)) {
      current = null;
      note = "Enter three dimensions between 0.01 and 256 mm.";
    } else if (settings.slicer && !current && slicerFields.some(field => !field.value || !field.validity.valid)) {
      note = "Add both positive slicer values or clear both to use geometry.";
    } else if (!current) note = "Enter a whole quantity from 1 to 100.";
    else note += " for " + settings.quantity + (settings.quantity === 1 ? " part" : " parts");
    if (current) note += settings.slicer ? " · Your slicer data" : " · Geometry only";
    $("estimate-note").textContent = note;
    $("review").disabled = !current;
    $("hours").textContent = current ? Math.ceil(current.hours * 60) + " min" : "—";
    $("weight").textContent = current ? current.grams.toFixed(2) + " g" : "—";
    $("total").textContent = current ? range(current) : "—";
    $("mobile-price").textContent = $("total").textContent;
    updateBar();
    $("cost").textContent = current ? money(current.filament) : "—";
    $("processing").textContent = current ? money(current.processing) : "—";
    $("setup").textContent = current ? money(current.setup) : "—";
  }
  $("quote").addEventListener("input", event => {
    if (dimFields.includes(event.target) || ["layer", "infill", "units"].includes(event.target.id)) clearSlicer();
    refresh();
  });
  $("less").onclick = () => { $("quantity").stepDown(); refresh(); };
  $("more").onclick = () => { $("quantity").stepUp(); refresh(); };

  function stopReading() {
    clearTimeout(timeout);
    worker?.terminate();
    worker = null;
  }
  function resetFile(message = "") {
    stopReading();
    clearSlicer();
    model = file = null;
    viewer?.dispose();
    viewer = null;
    $("file-status").textContent = message;
    $("file-status").hidden = !message;
    $("units").value = 1;
    refresh();
  }
  function display(data) {
    stopReading();
    if (data.error) return resetFile(data.error);
    $("file-status").hidden = true;
    $("filename").textContent = file.name;
    $("units-row").hidden = !/\.stl$/i.test(file.name);
    model = data;
    refresh();
    viewer = previewModel($("view"), data, colours[colour]);
  }
  async function load(fileToRead) {
    if (!fileToRead) return;
    manual = false;
    showQuote();
    resetFile();
    if (!/\.(stl|step|stp)$/i.test(fileToRead.name)) return resetFile("Please select an STL, STEP or STP file.");
    if (!fileToRead.size || fileToRead.size > 25e6) return resetFile("Choose a non-empty file up to 25 MB.");
    file = fileToRead;
    // Local file URLs cannot start a worker. Allow STL preview when opened from disk.
    if (location.protocol === "file:") {
      if (!/\.stl$/i.test(file.name)) return resetFile("STEP preview needs the hosted website. Use an STL or enter dimensions here.");
      try {
        const data = await file.arrayBuffer();
        if (file === fileToRead) display(analyse(parseSTL(data)));
      } catch (error) { if (file === fileToRead) resetFile(error.message); }
      return;
    }

    try {
      worker = new Worker("reader.js");
      worker.onmessage = event => display(event.data);
      worker.onerror = () => resetFile("Could not start the model reader. Reload the site or enter dimensions.");
      timeout = setTimeout(() => resetFile("Reading took too long. Try exporting a simplified model."), 45000);
      worker.postMessage(file);
      $("file-status").hidden = false;
      $("file-status").textContent = "Reading " + file.name + " on this device…";
      refresh();
    } catch { resetFile("Model reader unavailable. Enter dimensions to estimate instead."); }
  }
  document.querySelectorAll("[data-pick]").forEach(b => b.onclick = () => $("file").click());
  $("file").onchange = () => { load($("file").files[0]); $("file").value = ""; };
  document.querySelectorAll("[data-sample]").forEach(b => b.onclick = () => load(sampleGear()));
  $("save-gear").onclick = () => {
    const gear = sampleGear();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(gear);
    link.download = gear.name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  };
  $("remove").onclick = () => resetFile();
  $("switch-mode").onclick = () => {
    clearSlicer();
    manual = !manual;
    if (worker) resetFile();
    $("file-status").hidden = true;
    refresh();
    if (manual) dimFields[0].focus();
  };
  window.addEventListener("dragover", e => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    $("drop-hint").hidden = !!document.querySelector("dialog[open]");
  });
  window.addEventListener("dragleave", e => {
    if (!e.relatedTarget) $("drop-hint").hidden = true;
  });
  window.addEventListener("drop", e => {
    e.preventDefault();
    $("drop-hint").hidden = true;
    if (document.querySelector("dialog[open]")) return;
    if (e.dataTransfer.files.length !== 1) {
      manual = false;
      showQuote();
      resetFile("Please drop one part at a time.");
    } else load(e.dataTransfer.files[0]);
  });

  const form = $("request-form");
  let attachment, isProject, summary;
  function delivery() {
    attachment = isProject ? $("reference").files[0] : manual ? null : file;
    const large = attachment?.size > 10e6;
    $("sending-info").textContent = large
      ? "This file exceeds the 10 MB form limit. Your email app will open. Attach the file or add a share link before sending."
      : "FormSubmit will email your details" + (attachment ? " and " + attachment.name : "") + " to Curious Layer for review. No payment is taken.";
    $("send").textContent = large ? "Prepare email" : "Send request";
  }
  function review(project) {
    if (isProject !== project || form.hidden) {
      form.reset();
      // Only preselect known video codes. The visitor can change or clear this.
      const source = new URLSearchParams(location.search).get("from");
      if ([...form.elements.source.options].some(option => option.value === source)) {
        form.elements.source.value = source;
      }
    }
    isProject = project;
    $("project").querySelectorAll("input, select").forEach(field => field.disabled = !project);
    $("request-title").textContent = project ? "Discuss a project" : "Review your request";
    $("project").hidden = !project;
    $("recap").hidden = project;
    if (!project) {
      summary = [
        manual ? "Manual dimensions · no file attached" : file.name,
        size(measurements()) + (!manual && !$("units-row").hidden ? " (STL units: " + $("units").selectedOptions[0].text + ")" : ""),
        "FDM · " + material + " · " + colour + " · " + options().quantity + " pc",
        options().layer.toFixed(2) + " mm layers · " + options().infill + "% infill",
        (options().slicer ? "Customer slicer input" : "Geometry estimate") + " · " + $("hours").textContent,
        "Estimated total: " + range(current) + " · " + $("weight").textContent
      ].join("\n");
      $("recap").textContent = summary;
    }
    form.elements.notes.required = project;
    $("result").textContent = "";
    form.hidden = false;
    delivery();
    $("request").showModal();
  }
  $("reference").onchange = delivery;
  $("brief").onclick = () => review(true);
  $("special").onclick = () => {
    review(true);
    form.elements.service.value = "Custom 3D printing";
    form.elements.material.focus();
  };
  $("review").onclick = () => { if (current) review(false); };

  form.onsubmit = async event => {
    event.preventDefault();
    const values = new FormData(form);
    const subject = isProject ? values.get("service") : "FDM print request";
    const fields = [...values.entries()].filter(([key, value]) => key !== "service" && value)
      .map(([key, value]) => key + ": " + value);
    const details = [subject, isProject ? attachment?.name : summary, ...fields].filter(Boolean).join("\n");
    const mailto = "mailto:" + email + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(details);
    if (attachment?.size > 10e6) {
      location.href = mailto;
      $("result").textContent = "Send to " + email + " with your model or a link to it.";
      return;
    }
    if (attachment) values.set("attachment", attachment);
    values.set("service", subject);
    values.set("_subject", "Curious Layer — " + subject);
    values.set("_template", "table");
    values.set("_captcha", "false");
    if (!isProject) values.set("print-specification", summary);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    const dialog = $("request");
    const preventClose = e => e.preventDefault();
    dialog.addEventListener("cancel", preventClose);
    dialog.querySelectorAll("input, select, textarea, button").forEach(el => el.disabled = true);
    $("result").textContent = "Sending…";
    try {
      const response = await fetch("https://formsubmit.co/ajax/" + email, {
        method: "POST", headers: { Accept: "application/json" }, body: values, signal: controller.signal
      });
      const payload = await response.json();
      if (!response.ok || String(payload.success) !== "true") throw Error("Submission unconfirmed");
      form.reset();
      form.hidden = true;
      $("request-title").textContent = "Request submitted for review";
    } catch {
      const link = document.createElement("a");
      link.href = mailto;
      link.textContent = "Email Curious Layer";
      $("result").replaceChildren("We couldn’t confirm delivery. ", link, attachment ? " and attach your file manually." : " directly.");
    } finally {
      clearTimeout(timer);
      dialog.removeEventListener("cancel", preventClose);
      dialog.querySelectorAll("input, select, textarea, button").forEach(el => el.disabled = false);
      $("project").querySelectorAll("input, select").forEach(field => field.disabled = !isProject);
    }
  };
  refresh();
  route();
})();
