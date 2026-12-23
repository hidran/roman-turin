# Roman Turin in flight

An interactive 3D reconstruction of Julia Augusta Taurinorum, Roman Turin in the 1st century AD. Fly freely, glide like a bird, or follow a guided tour of 14 places. Texts in Italian, Spanish, English, French, German and Russian.

The model is original and generated in code from published archaeological data. Each place is marked as documented, partly known or conjecture; the sources are listed in the page under Controls.

**Live:** https://hidran.github.io/roman-turin/

## Credit

Inspired by Francesco Corni's drawing of Augusta Taurinorum: [Archivio Digitale Francesco Corni, record 21373](https://archivio.francescocorni.com/scheda/21373). The 3D model is a separate work and contains no part of the drawing.

You can [buy a print of the drawing](https://inkline-edizioni.com/prodotto/stampa-disegno-di-francesco-corni/?codice=A_Ur_PIE_Torino1&titolo=Augusta%20Taurinorum,%20Torino) through the Fondazione Francesco Corni website. I have a copy myself.

## Run it locally

There is no build step.

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000

## Update it

Browsers cache the scripts for a few minutes. When you change a file in `js/`, raise the `?v=` number on the script tags at the end of `index.html`, so visitors get the new version straight away.

## Files

| File | What it holds |
| --- | --- |
| `index.html` | page, styles, panels |
| `js/texts.js` | all texts in the six languages |
| `js/places.js` | tour stops and camera paths |
| `js/ui.js` | cards, tour, labels, map, touch controls |
| `js/textures.js` | procedural textures |
| `js/city.js` | walls, gates, houses, monuments |
| `js/nature.js` | terrain, rivers, fields, trees, Alps |
| `js/app.js` | rendering, sky, light, flight |

Three.js 0.159.0 loads from jsDelivr, with unpkg as a fallback.
