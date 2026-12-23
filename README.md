# Roman Turin in flight

An interactive 3D reconstruction of Julia Augusta Taurinorum, Roman Turin in the 1st century AD. Fly freely, glide like a bird, or follow a guided tour of 14 places. Texts in Italian, Spanish, English, French, German and Russian.

The model is original and generated in code from published archaeological data. Each place is marked as documented, partly known or conjecture; the sources are listed in the page under Controls.

**Live:** https://hidran.github.io/roman-turin/

## Credit

Inspired by Francesco Corni's drawing of Augusta Taurinorum: [Archivio Digitale Francesco Corni, record 21373](https://archivio.francescocorni.com/scheda/21373). The 3D model is a separate work and contains no part of the drawing.

## Run it locally

There is no build step.

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000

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
