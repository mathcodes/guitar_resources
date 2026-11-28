# Fretboard Scale Visualizer

A guitar, bass, and ukulele scale visualizer that runs entirely in the browser. It's a single static `index.html` with no build step and no dependencies to install.

**Live:** https://guitar-resources-rouge.vercel.app

## Features

- **Instruments and tunings:** 6-string guitar (Standard, Drop D/C, half and full step down, DADGAD, Open D/G/E/A/C), 7-string (B standard, Drop A), 4- and 5-string bass, and ukulele (re-entrant gCEA)
- **18 scales:** major, natural minor, the modes, major and minor pentatonic, blues and major blues, harmonic and melodic minor, Phrygian dominant, whole tone, both diminished scales, and chromatic
- **Correct note spelling:** each scale uses each letter once, so B♭ major reads B♭ C D E♭ F G A, not A# C D D# F G A. Auto spelling picks whichever of ♯ or ♭ has fewer accidentals; you can also force ♯ or ♭.
- **Labels:** show note names, scale degrees (1 ♭3 5…), intervals (R m3 P5…), or nothing
- **Diatonic chords:** triads or 7th chords on every degree of any 7-note scale, with Roman numerals (I ii iii IV V vi vii°, ♭III+maj7, viiø7…). Selecting a chord highlights its root and tones and fades the other scale tones.
- **CAGED:** shows all five shape positions as colored bands, or focuses on one shape. Works on standard-family tunings: standard, half/full step down, and 7-string standard.
- **Audio:** click any fret to hear it (a Web Audio plucked-string synth). The Play button plays the scale up and back down, or arpeggiates and strums the selected chord, at an adjustable BPM. Dots pulse as their notes sound.
- **Instrument sounds:** four synthesized voices, no samples needed:
  - *Guitar:* plucked-string model with a fractional delay line for exact pitch, pick-position filtering, and steel-string body resonance
  - *Ukulele:* softer nylon pluck, short sustain, and a higher body resonance
  - *Bass:* thumb-style pluck with long sustain and a rolled-off top end
  - *Piano:* additive partials with string inharmonicity, a two-stage decay, a slightly detuned string pair, and hammer thump

  The sound follows the tuning you pick (bass tunings use the Bass voice, ukulele uses Ukulele). Piano stays selected until you change it.
- **Effects:** Overdrive (drive, tone), Chorus (rate, depth, stereo), Delay (time, feedback) and Reverb (size, mix). They're chained in that order, switch on and off without clicks, and apply to everything you hear. Your settings are saved in the browser.
- **MIDI player:** upload a `.mid` file (or drop one on the card) and press Play. Each note is assigned a string and fret near the current hand position and lights up while it sounds: green when it's in the selected scale, pink when it's outside it. You can pick a track (drums are excluded), set speed from 0.5× to 1.5×, transpose ±12 semitones, and seek. Songs are shifted by octaves to fit the instrument, and the player suggests the song's key, which you can show with one click. A public-domain sample (Ode to Joy) is built in.
- **Export:** PNG, or a landscape letter-size PDF, both on a printer-friendly light background
- **Layout:** left-handed mode, 12–24 frets, and fret spacing that follows real fret geometry
- **Theme:** dark and light themes matching [App Hub](https://mathcodes.github.io/app-hub/)
- **Sharing:** every setting is saved in the URL hash, and the Share button copies the link

**Keyboard:** `Space` play/stop (plays the MIDI file when one is loaded) · `T` toggle theme · `Esc` clear chord

## Local preview

```bash
python3 -m http.server 3000   # or: npx serve .
```

## Deploy

Vercel serves `index.html` as a static file (see `vercel.json`), and a push to `main` redeploys it.
