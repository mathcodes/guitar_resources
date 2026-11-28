# Guitar Resources

Interactive guitar and music theory tools, built with Next.js and Motion. A **Tools** dropdown in the header links to every tool, and the list is meant to grow.

**Live:** https://guitar-resources-rouge.vercel.app

| Tool | Route | What it does |
| --- | --- | --- |
| Fretboard Scale Visualizer | `/fretboard` | Scales, modes, CAGED shapes and diatonic chords on guitar, 7-string, bass and ukulele |
| Circle of Fifths | `/circle-of-fifths` | A rotating key wheel with a sliding window, plus each key's chords, signature, scales and playable progressions |

## Run locally

```bash
npm install
npm run dev     # http://localhost:3000
npm run build   # production build; every page is statically prerendered
```

## Adding a tool

1. Create `app/<slug>/page.tsx`, and put the tool's components in `components/<slug>/`.
2. Add an entry to `lib/tools.ts`. The Tools dropdown and the landing page both read from that file.
3. If the tool needs its own icon, add one to `components/ToolIcon.tsx`.

## Fretboard Scale Visualizer

- **Instruments and tunings:** 6-string guitar (Standard, Drop D/C, half and full step down, DADGAD, Open D/G/E/A/C), 7-string (B standard, Drop A), 4- and 5-string bass, and ukulele (re-entrant gCEA)
- **18 scales:** major, natural minor, the modes, major and minor pentatonic, blues and major blues, harmonic and melodic minor, Phrygian dominant, whole tone, both diminished scales, and chromatic
- **Correct note spelling:** each scale uses each letter once. Auto spelling picks whichever of ♯ or ♭ has fewer accidentals, or you can force ♯ or ♭.
- **Labels:** note names, scale degrees, intervals, or nothing
- **Diatonic chords:** triads or 7th chords on every degree of any 7-note scale, with Roman numerals
- **CAGED:** all five shape positions, or one shape at a time, on standard-family tunings
- **Audio:** click any fret to hear it. Play runs the scale up and back down, or arpeggiates and strums the selected chord, at an adjustable BPM. Dots pulse as their notes sound.
- **Instrument sounds:** four synthesized voices, no samples needed:
  - *Guitar:* a plucked-string model with a fractional delay line for exact pitch, pick-position filtering and steel-string body resonance
  - *Ukulele:* a softer nylon pluck with short sustain and a higher body resonance
  - *Bass:* a thumb-style pluck with long sustain and a rolled-off top end
  - *Piano:* additive partials with string inharmonicity, a two-stage decay, a slightly detuned string pair and hammer thump

  The voice follows the tuning family you pick (bass tunings use Bass, ukulele uses Ukulele). Piano stays selected until you change it.
- **Effects:** Overdrive (drive, tone), Chorus (rate, depth, stereo), Delay (time, feedback) and Reverb (size, mix). They're chained in that order, switch on and off without clicks, and apply to everything you hear. Your settings are saved in the browser.
- **MIDI player:** upload a `.mid` file, or drop one on the card, and press Play. Each note is placed on a string and fret near the current hand position and lights up while it sounds: green when it's in the selected scale, pink when it's outside it.
  - You can pick a track (drums are excluded), set the speed from 0.5× to 1.5×, transpose by up to ±12 semitones, and seek.
  - Songs are shifted by octaves to fit the instrument.
  - The player guesses the song's key, and one click shows that scale on the neck.
  - A public-domain sample (Ode to Joy) is built in.
- **Export:** PNG, or a landscape letter-size PDF (jsPDF is loaded only when you export)
- **Other:** left-handed mode, 12–24 frets, real fret spacing, dark and light themes
- **Sharing:** every setting is kept in the URL hash. Old links such as `/#k=7&s=minor` are forwarded to `/fretboard#k=7&s=minor` automatically.

**Keyboard:** `Space` play/stop (plays the MIDI file when one is loaded) · `Esc` clear chord · `T` toggle theme (works on every page)

## Circle of Fifths

- **Moving it:** drag the wooden window, or drag the disc itself. Both snap to each key with a spring. Tap a segment to jump straight to it.
- **What the window shows:** the key's I–IV–V, ii–iii–vi and vii° chords
- **Key details:** the key signature, the major scale and its relative natural minor, and the 7 chords colour-coded by function. Tap any chord to hear it.
- **Progressions:** six common ones, played with the current chord highlighted
- **Related keys:** buttons to jump to closely related keys, and a G♭/F♯ spelling switch
- **Keyboard:** `←/→` move the window, `Shift+←/→` turn the wheel, `Home` resets

## Project layout

```
app/                       routes (/, /fretboard, /circle-of-fifths), global styles
components/SiteHeader.tsx  header with the Tools dropdown and theme toggle
components/fretboard/      FretboardApp (state, playback, export UI), Neck (SVG), SoundCard, MidiCard, useMidiPlayer
components/circle-of-fifths/
lib/tools.ts               tool registry
lib/theme.ts               dark/light theme hook; the localStorage key is the same as on the old site
lib/fretboard/             theory model, audio engine (voices + effects), MIDI parse/map/key detection, PNG/PDF export
lib/circle-of-fifths/      key data and chord synth
styles/                    per-tool CSS, scoped under each tool's root class
```

## Deploy

Vercel builds this as a Next.js app. The old `vercel.json`, which served a static file, has been removed. If the Vercel project's **Framework Preset** was set to *Other* for the static site, change it to **Next.js** in Project Settings → Build & Deployment.
