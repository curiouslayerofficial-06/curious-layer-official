// Rates in INR per kg and densities in g/cm³ from the Curious Layer prototype.
// Keep printer compatibility separate from the materials we actually quote.
const materials = {
  PLA:   { density: 1.24, price: 1200, tag: "Everyday prototypes", use: "Crisp detail for display models and fit checks. Choose another material for hot environments." },
  PETG:  { density: 1.27, price: 1400, tag: "Functional parts", use: "Tough with a little give. A good choice for clips, brackets and everyday housings." },
  ABS:   { density: 1.04, price: 1500, tag: "Impact resistance", use: "For rigid enclosures and fixtures that need to take knocks or moderate heat." },
  TPU:   { density: 1.21, price: 2000, tag: "Flexible parts", use: "Bends and springs back. Useful for protective covers, feet and flexible grips." },
  ASA:   { density: 1.07, price: 2000, tag: "Outdoor use", use: "Weather and UV resistance for outdoor cases, signs and brackets." },
  PC:    { density: 1.20, price: 3500, tag: "Heat resistance", use: "For demanding, rigid prototypes exposed to higher temperatures. We check the grade for your use." },
  Nylon: { density: 1.15, price: 3500, tag: "Wear resistance", use: "Tough, wear-resistant material for gears and moving parts. Moisture can affect dimensions." }
};

const colours = { Orange: "#ff6518", Black: "#26292d", White: "#fafafa", Grey: "#969a9e", Blue: "#2760cc", Red: "#c9302c", Green: "#208662", Yellow: "#ffc329", Natural: "#e7d9bc" };
// Planning assumptions, in INR. Verify with sliced jobs before quoting customers.
// Setup covers job preparation. Per-part labour covers removal and inspection.
const rates = {
  setup: 150, buildLimit: 256,
  machinePerHour: 20, averageWatts: 120, kWh: 15,
  labourPerHour: 350, minutesPerPart: 3,
  reprintAllowance: 0.10, rangeAllowance: 0.20,
  // Effective printed cm³ per machine-hour at 0.20 mm, including travel.
  throughput: { PLA: 20, PETG: 16, ABS: 17, TPU: 9, ASA: 16, PC: 12, Nylon: 12 }
};

function boxMetrics(dims) {
  const [x, y, z] = dims;
  return { dims, volume: x*y*z, area: 2*(x*y + y*z + z*x) };
}

function estimate(model, { material, layer, infill, quantity, slicer = null }) {
  const mat = materials[material];
  if (!Object.hasOwn(materials, material) || !Array.isArray(model?.dims) || model.dims.length !== 3 ||
      !Number.isFinite(model.volume) || !Number.isFinite(model.area) || !Number.isFinite(infill) ||
      model.dims.some(n => !(n > 0 && n <= rates.buildLimit + 0.00001)) ||
      !(model.area > 0 && model.volume > 0) || !Number.isInteger(quantity) ||
      quantity < 1 || quantity > 100 || ![0.12, 0.2, 0.28].includes(layer) ||
      !(infill >= 10 && infill <= 100)) return null;

  // Approximate a 0.8 mm (two perimeter) skin, then fill only the remaining core.
  // Surface and volume are in mm² and mm³. This is a quote heuristic, not slicing.
  const shell = Math.min(model.volume, model.area * 0.8);
  const cm3 = (shell + (model.volume - shell) * infill / 100) / 1000;
  // Slicer readings always describe one part in the specified material.
  if (slicer && (![slicer.grams, slicer.minutes].every(v => Number.isFinite(v) && v > 0))) return null;
  const grams = (slicer ? slicer.grams : cm3 * mat.density) * quantity;
  const hours = quantity * (slicer ? slicer.minutes / 60 :
    Math.max(1 / 60, cm3 / rates.throughput[material] * (0.2 / layer)));
  const filament = grams * mat.price / 1000;
  const machine = hours * (rates.machinePerHour + rates.averageWatts * rates.kWh / 1000);
  const handling = quantity * rates.minutesPerPart / 60 * rates.labourPerHour;
  const processing = machine + handling + (filament + machine) * rates.reprintAllowance;
  const variable = filament + processing;
  if (!Number.isFinite(variable) || variable <= 0) return null;
  // The uncertainty band starts at the modelled cost instead of discounting it.
  const low = rates.setup + Math.ceil(variable);
  const high = rates.setup + Math.ceil(variable * (1 + rates.rangeAllowance));
  if (!Number.isSafeInteger(high)) return null;
  return { grams, hours, filament, processing, setup: rates.setup, low, high };
}
