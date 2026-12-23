# Roman Turin in flight

An interactive 3D reconstruction of Julia Augusta Taurinorum, Roman Turin in the 1st century AD. Fly freely, glide like a bird, or follow a guided tour of 14 places. Texts in Italian, Spanish, English, French, German and Russian.

The model is original and generated in code from published archaeological data. Each place is marked as documented, partly known or conjecture; the sources are listed in the page under Controls.

**Live:** https://hidran.github.io/roman-turin/

## A day in Roman Turin

A second version, in `day/`, puts you on foot inside the same town for one day: a queue at the east gate at dawn, the main street, a speech in the forum, a tavern at noon, a comedy in the theatre, sunset from the wall and the street at night. The town is full of people who walk, work, trade and speak Latin, with subtitles in the six languages. You can walk freely, jump between the seven moments, or press "Walk me there" and be led through the whole day in about eight minutes.

**Live:** https://hidran.github.io/roman-turin/day/

The streets, walls, gates, forum, theatre and amphitheatre are where archaeologists place them. Houses, shops, faces, colours and spoken lines are imagined from what is known of other Roman towns. The voices are computer generated and follow the reconstructed classical pronunciation.

## Credit

Inspired by Francesco Corni's drawing of Augusta Taurinorum: [Archivio Digitale Francesco Corni, record 21373](https://archivio.francescocorni.com/scheda/21373). The 3D model is a separate work and contains no part of the drawing.

You can [buy a print of the drawing](https://inkline-edizioni.com/prodotto/stampa-disegno-di-francesco-corni/?codice=A_Ur_PIE_Torino1&titolo=Augusta%20Taurinorum,%20Torino) through the Fondazione Francesco Corni website. I have a copy myself.

### A day in Roman Turin: material used

- Bodies built from [MakeHuman](https://github.com/makehumancommunity/makehuman) base data (CC0), dressed and coloured for this project.
- Movements from [mocap.cs.cmu.edu](http://mocap.cs.cmu.edu/). The database was created with funding from NSF EIA-0196217.
- Voices made with [Kokoro](https://github.com/thewh1teagle/kokoro-onnx) (Apache 2.0). Music and all other sounds were synthesised for this project.
- Fonts: Forum and Alegreya Sans (SIL Open Font License, texts in `day/fonts/`).
- Animals, objects, textures and the town itself are generated in code.

## Run it locally

There is no build step.

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000

## Update it

Browsers cache the scripts for a few minutes. When you change a file in `js/`, raise the `?v=` number on the script tags at the end of `index.html`, so visitors get the new version straight away. The same goes for `day/index.html`; the number for its data and sound files is `V` at the top of `day/js/app.js`.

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

| `day/index.html` | the walk through one day: page, styles, menu |
| `day/js/texts.js` | its texts, spoken lines and translations |
| `day/js/app.js` | the visitor, the seven moments, who speaks when |
| `day/js/engine.js` | light, materials, film-like image |
| `day/js/people.js` | crowd, patrol, ox carts, animals |
| `day/js/city.js`, `props.js`, `textures.js`, `nature.js` | town, objects, surfaces, landscape |
| `day/js/sound.js`, `day/audio/` | sound engine and recordings |
| `day/data/` | bodies and movements |

Three.js 0.159.0 loads from jsDelivr, with unpkg as a fallback.
