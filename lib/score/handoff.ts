// sessionStorage key used to hand a generated MIDI file from /score-to-midi to the Fretboard's MIDI player.
export const PENDING_MIDI_KEY = "gr:pending-midi";

/** Reads and clears a pending MIDI hand-off. Returns a File for useMidiPlayer.loadFile, or null. */
export function takePendingMidi(): File | null {
  try {
    const raw = sessionStorage.getItem(PENDING_MIDI_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(PENDING_MIDI_KEY);
    const { name, b64 } = JSON.parse(raw) as { name: string; b64: string };
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return new File([bytes], `${name}.mid`, { type: "audio/midi" });
  } catch {
    return null;
  }
}
