# Curious Layer FDM website

This is a static website. Serve the whole directory over HTTP or HTTPS. Keep the same relative paths, including the files in assets/occt. No build or npm install is needed.

For a local preview with Python installed, run `python -m http.server 8048 --bind 127.0.0.1` in this folder and open [the homepage](http://127.0.0.1:8048/). The direct quote URL ends in `/#quote`. The old estimator page forwards to it. Opening index.html directly from disk limits preview to STL and manual dimensions.

## Before taking orders

- Confirm contact.email and social links in brand.config.js. Review material prices, densities, setup and processing in pricing.js. The seven materials with rates came from the prototype. Colours are requests subject to stock.
- Try a few of your own sliced parts. Compare the estimated grams with slicer usage and adjust the shell and processing assumptions to match your jobs. A 0.12 mm fine print, a 0.20 mm standard print and a 0.28 mm draft use the same geometry but different processing rates.
- The model stays on the customer’s device during preview. Only Send request submits contact details, options and any attachment to FormSubmit. Verify the inbox with a small non-confidential STL and STEP from the deployed domain, activate the form if prompted and check both attachments arrive. The local tests used an intercepted request. Confirm the provider and privacy terms are appropriate for your business before accepting customer CAD.
- [FormSubmit file uploads](https://formsubmit.co/documentation) have a 10 MB cap. From 10 to 25 MB the site offers a prepared email instead. Customers must add a link or attach the file in their mail app. There is no payment collection, order database or background file storage.
- Replace the relative Open Graph image URL in index.html with the absolute deployed image URL once the public domain is known. The homepage uses a simplified header mark. The original brand artwork remains in assets/brand.

## Estimation model

The upload, material selection, automatic checks and manual review flow take inspiration from [JLC3DP’s ordering guide](https://jlc3dp.com/help/article/how-to-place-a-3d-printing-order). Rates are Curious Layer’s. [JLC3DP’s pricing overview](https://jlc3dp.com/help/article/what%27s-the-price-of-your-3d-printing-parts) describes cost drivers.

- Upload one closed solid per request. The file limit is 25 MB, with up to 500,000 triangles and a 45-second processing timeout. The reader accepts binary and ASCII STL plus STEP/STP. Check the selected STL units. STEP is converted to millimetres.
- The reader checks paired edges and estimates enclosed volume and surface area from triangles. It checks the current orientation against a 256 mm cube. Rotating the viewer changes the view only. Manual estimates use a rectangular solid.
- Shell volume is approximated by surface area times 0.8 mm, capped at solid volume. Infill applies to the remaining volume. Multiply the resulting cm³ by density in g/cm³ and quantity to get total grams.
- Default hours use the material throughput in cm³/h at 0.20 mm, scaled by 0.20 / layer height with a minimum of one minute per part. The optional slicer inputs replace the time and mass of one part. Both are multiplied by quantity. Re-slice a real batch before quoting.
- The planning range starts at material + machine wear + electricity + handling + a reprint provision on filament and machine cost. The top end includes 20% additional variable cost. Both endpoints add ₹150 setup once. Rates are illustrative. Measure power, log time, weigh waste and tune the settings in pricing.js before using the estimates for paid work. CAD, complex cleanup and delivery need separate review.
- Keep the site on a host that permits commercial use before opening requests for paid work. GitHub Pages has [usage limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). A repository branch alone does not change the production host.

## Tutorials and attribution

Link to `index.html#learn` for the lessons, `index.html#gear` for the project or `about.html#collaborate` for partnerships. The 18-tooth practice STL is generated locally by the existing sampleGear() function. It is a teaching example, separate from the measured project in the video.

An optional `?from=connectors#design` or `?from=gear#quote` after index.html preselects a source in the review dialog. Only its predefined options are accepted. No analytics service or persistent storage is used. The visitor can change or clear the selection before sending.

## Maintenance

Run `node --test` with Node 20 or later to check the estimator. To test the browser, try the sample gear, compare materials, change units, and check a known solid such as a 10 mm cube (1 cm³). Confirm the request summary before sending.

The STEP reader uses the unmodified [occt-import-js 0.0.23](https://www.npmjs.com/package/occt-import-js/v/0.0.23) distribution based on Open CASCADE. Its [source and build instructions](https://github.com/kovacsv/occt-import-js) are available upstream. Both LGPL license files are included alongside the replaceable reader. DM Sans is bundled from @fontsource-variable/dm-sans 5.2.8 with its OFL license.

The bearing and filament illustrations are generated product visualisations. They illustrate the service and do not certify particular stock or print quality.
