# Guitar Resources

Interactive guitar and music theory tools, built with Next.js and Motion. A **Tools** dropdown in the header links to every tool, and the list is meant to grow.

**Live:** https://guitar-resources-rouge.vercel.app

| Tool | Route | What it does |
| --- | --- | --- |
| Fretboard Scale Visualizer | `/fretboard` | Scales, modes, CAGED shapes, chord voicings and a tuner on piano, guitar, bass and ukulele |
| Circle of Fifths | `/circle-of-fifths` | A rotating key wheel with a sliding window, plus each key's chords, signature, scales and playable progressions |
| Score to MIDI | `/score-to-midi` | Upload a PDF or photo of sheet music and get MIDI, MusicXML, a notation preview and playback on the fretboard |
| Synth | `/synth` | A 16-voice subtractive synth (ADSR, resonant low-pass, delay, reverb) played from the computer keyboard, mouse/touch or a MIDI controller |

## Run locally

```bash
npm install
npm run dev     # http://localhost:3000
npm run build   # production build; every page except /api/omr is statically prerendered
```

## Fretboard Scale Visualizer

- **Instruments and tunings:** piano (a C3–C6 keyboard, first in the list), 6-string guitar (Standard, Drop D/C, half and full step down, DADGAD, Open D/G/E/A/C), 4- and 5-string bass, and ukulele (re-entrant gCEA)
- **Piano view:** picking Piano swaps the neck for a three-octave keyboard with the same colours, labels, chord highlighting, MIDI playback and PNG/PDF export. Click a key to hear it. Keys light up while they sound (clicks, scale and chord playback, voicing cards) and stay pressed while a MIDI file plays.
- **Voice and view stay in sync:** choosing the Piano, Ukulele, Bass or Guitar voice in Sound switches the view to that instrument (keyboard, uke neck, 4-string bass, standard guitar), and choosing an instrument in Instrument · tuning switches the voice. Notes pulse on the neck as they play.
- **Chords in this scale:** a card for each diatonic chord (triads or 7ths, following the Triads/7ths switch), each with a chord diagram coloured by chord tone. Click a card to select that chord and hear it, then click again to step through its voicings.
  - Guitar, bass and ukulele voicings are worked out for the current tuning (`lib/fretboard/voicings.ts`). Each voicing has the root in the bass and only chord tones, with every tone present (a 7th chord may drop its 5th). It fits a 4-fret span with at most 4 fingers, counting a barre as one, and mutes only on the bass side plus at most one inside the grip. The cards show one voicing per neck position, from low to high, up to 8.
  - On piano, the voicings are the root position, each inversion, and a spread voicing.
- **Tuner:** a chromatic tuner that uses the microphone and follows the selected tuning. It picks the nearest string automatically, or you can lock it to one string. While the tuner is off, clicking a string plays its reference pitch. Pitch detection uses YIN (`lib/fretboard/pitch.ts`) and goes down to about 27 Hz, so a 5-string bass's low B works. A note within ±5 cents counts as in tune.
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

## Score to MIDI

- **Input:** a PDF or a PNG/JPG/WebP photo of printed sheet music, up to 4 MB. An optional hint box passes notes to the model, for example "only the guitar part" or "Drop D tuning".
- **How it works:** `POST /api/omr` sends the file to a vision model on Vercel AI Gateway (default `anthropic/claude-sonnet-5.5`). The model returns structured JSON (parts, measures, notes with pitch and duration), validated with zod (`lib/score/schema.ts`). The browser then builds the MusicXML (`lib/score/musicxml.ts`) and the MIDI file (`lib/score/midi-writer.ts`) from that JSON in code, so the model never has to write MusicXML by hand.
- **Output:** a notation preview drawn with OpenSheetMusicDisplay, MIDI and MusicXML downloads, and **Play on fretboard**, which opens the result in the Fretboard Visualizer's MIDI player.
- **Checks:** measures whose beats don't add up to the time signature are listed, along with anything the model said it couldn't read.
- **Guitar notation:** guitar parts use the treble clef with an 8 below and sound an octave lower than written. Tab-only staves are read and converted to notes, assuming standard tuning unless the score says otherwise.
- **Limits:** clean, printed single-line parts work best. Dense piano scores, several voices on one staff, and handwriting will need fixing, so open the MusicXML in MuseScore. Only the top voice of each staff is kept, and repeats aren't expanded.

**Setup:** on Vercel, AI Gateway authenticates with the project's OIDC token, so nothing extra is needed once AI Gateway is enabled for the team. Locally, put `AI_GATEWAY_API_KEY=...` in `.env.local` (or run `vercel env pull`). To use a different model, set `OMR_MODEL` to any AI Gateway vision model that supports structured output.

## Synth

- **Sound:** sine, triangle, square or sawtooth oscillator into an ADSR amp envelope, a resonant low-pass filter, delay, reverb and a limiter that stops 16 voices from clipping (Tone.js, loaded only on this page)
- **Playing:** computer keys `A`–`;` (W E T Y U O P are sharps) with `Z`/`X` for octave, the on-screen keys (drag for a glissando, multi-touch for chords) or any Web MIDI controller with velocity
- **Note handling:** each source (keys, pointer, MIDI) holds notes separately, so releasing one doesn't cut off another; held notes survive octave changes and are released when the window loses focus
- **Controls:** log-scaled cutoff and envelope times, and the patch is saved in the browser
- On this page `T` plays F♯, so the theme only changes from the header button

## Project layout

```
app/                       routes (/, /fretboard, /circle-of-fifths, /score-to-midi), global styles
app/api/omr/route.ts       sheet music → Score JSON via AI Gateway
components/SiteHeader.tsx  header with the Tools dropdown and theme toggle
components/fretboard/      FretboardApp (state, playback, export UI), Neck and Keyboard (SVG), ChordVoicings, TunerCard + useTuner, SoundCard, MidiCard, useMidiPlayer
components/circle-of-fifths/
lib/tools.ts               tool registry
lib/theme.ts               dark/light theme hook; the localStorage key is the same as on the old site
lib/fretboard/             theory model, audio engine (voices + effects), MIDI parse/map/key detection, chord voicings, pitch detection, PNG/PDF export
lib/circle-of-fifths/      key data and chord synth
lib/score/                 Score schema, MusicXML and MIDI writers, hand-off to the fretboard
components/score-to-midi/  upload UI and the OSMD notation preview
components/synth/          SynthApp, on-screen PianoKeys, computer-keyboard and MIDI input hooks
lib/synth/                 Tone.js engine (voices + FX chain) and parameter definitions
styles/                    per-tool CSS, scoped under each tool's root class
```

## Deploy

Vercel builds this as a Next.js app. The old `vercel.json`, which served a static file, has been removed. If the Vercel project's **Framework Preset** was set to *Other* for the static site, change it to **Next.js** in Project Settings → Build & Deployment.
