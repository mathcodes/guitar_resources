# Fretboard Scale Visualizer

A fully client-side guitar scale visualizer. No build step, no dependencies to install — just static HTML.

## Features

- 9 tunings: Standard, Drop D, Open D/G/E/A, DADGAD, Eb, Full Step Down
- 15 scales: Major, Minor, 5 Modes, Pentatonics, Blues, Harmonic/Melodic Minor, Whole Tone, Diminished, Chromatic
- Equal-temperament fret taper (accurate neck geometry)
- Root notes highlighted in red, scale tones in blue
- 12–22 fret range selector
- PDF export (landscape letter, via jsPDF CDN)

## Deploy to Vercel

### Option 1 — Vercel CLI (fastest)
```bash
npm i -g vercel
cd guitar-scale-viz
vercel
```
Follow the prompts. Your app will be live at a `.vercel.app` URL within ~10 seconds.

### Option 2 — Vercel Dashboard (drag & drop)
1. Go to [vercel.com/new](https://vercel.com/new)
2. Drag the `guitar-scale-viz` folder into the upload area
3. Click **Deploy**

### Option 3 — GitHub + Vercel (auto-deploy on push)
1. Push this folder to a GitHub repo
2. Import the repo at [vercel.com/new](https://vercel.com/new)
3. Vercel auto-detects static HTML — click **Deploy**
4. Every `git push` redeploys automatically

## Local Preview
```bash
# Any static server works:
npx serve .
# or
python3 -m http.server 3000
```

## Project Structure
```
guitar-scale-viz/
├── index.html     # Entire app (self-contained)
├── vercel.json    # Vercel routing config
└── README.md
```

No framework, no bundler, no node_modules. Ships as a single HTML file.
