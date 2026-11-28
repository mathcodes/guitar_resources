// POST /api/omr — sheet music (PDF or image) → structured Score JSON via a vision model on AI Gateway.
// MusicXML and MIDI are generated from the Score on the client (lib/score/*).
//
// Auth: on Vercel, AI Gateway uses the project's OIDC token automatically.
// Locally, set AI_GATEWAY_API_KEY in .env.local (or run `vercel env pull`).
// Override the model with OMR_MODEL (any AI Gateway vision model with structured output).
import { Output, generateText } from "ai";
import { ScoreSchema } from "@/lib/score/schema";

export const maxDuration = 300;

const MODEL = process.env.OMR_MODEL || "anthropic/claude-sonnet-5.5";
const MAX_BYTES = 4 * 1024 * 1024; // Vercel's request body limit is 4.5 MB
const TYPES = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp"]);

const SYSTEM = `You are an expert music engraver doing optical music recognition.
Transcribe the sheet music you are given into the requested JSON exactly as notated.

Rules:
- One part per staff. A piano grand staff becomes two parts: "Piano RH" (treble) and "Piano LH" (bass).
- Guitar parts (treble clef with a small 8 below, or labelled guitar): clef "treble8".
- If a staff has tablature only, read the tab and give the pitches as they would be written in guitar notation (treble8), assuming standard tuning unless a tuning is printed.
- Skip a TAB staff that duplicates a notation staff above it.
- Give pitches as WRITTEN on the staff, including the key signature and any accidentals (an accidental lasts until the barline).
- Where a staff has several voices, transcribe the top voice; fold simultaneous notes with the same rhythm into one chord.
- Every measure, in order. Repeats and D.C./D.S. are not expanded.
- Ignore lyrics, dynamics, articulations, fingerings and chord symbols.
- Each measure's durations should add up to the time signature (except a pickup or final measure). Check this before answering.
- If something is unreadable, make your best guess and list it in "uncertain".`;

export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: "Expected a multipart form upload" }, { status: 400 });
  }

  const file = form.get("file");
  const hint = String(form.get("hint") ?? "").slice(0, 500);
  if (!(file instanceof File)) return Response.json({ error: "No file uploaded" }, { status: 400 });
  if (!TYPES.has(file.type)) return Response.json({ error: "Upload a PDF, PNG, JPG or WebP" }, { status: 415 });
  if (file.size > MAX_BYTES) return Response.json({ error: "File is too large (max 4 MB). Try fewer pages." }, { status: 413 });

  const data = new Uint8Array(await file.arrayBuffer());

  try {
    const { output } = await generateText({
      model: MODEL,
      system: SYSTEM,
      output: Output.object({ schema: ScoreSchema }),
      messages: [
        {
          role: "user",
          content: [
            { type: "file", mediaType: file.type, data, filename: file.name },
            { type: "text", text: `Transcribe this score.${hint ? `\nNotes from the user: ${hint}` : ""}` },
          ],
        },
      ],
    });
    return Response.json({ score: output, model: MODEL });
  } catch (err) {
    console.error("[omr]", err);
    const msg = err instanceof Error ? err.message : String(err);
    const auth = /api[ _]key|unauthori[sz]ed|unauthenticated|oidc|authentication/i.test(msg);
    return Response.json(
      {
        error: auth
          ? "The AI Gateway isn't configured. Set AI_GATEWAY_API_KEY (locally) or enable AI Gateway on the Vercel project."
          : "The model couldn't transcribe this score. Try a clearer scan, fewer pages, or add a hint.",
      },
      { status: auth ? 500 : 502 },
    );
  }
}
