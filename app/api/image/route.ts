import { usageTracker } from "../../../lib/usage";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { requireSession } from "../../../lib/auth/user";
import { checkRateLimit } from "../../../lib/auth/rate-limit";
import {
  IMAGE_MODEL_ID,
  MAX_IMAGE_PROMPT_LENGTH,
  describeModelError,
  readImagePrompt,
} from "../../../lib/images";
import { IMAGE_ASPECT_RATIO, IMAGE_STYLE_NAME } from "../../../lib/image-style";
import { generateStyledImage } from "../../../lib/generate-styled-image";
import { getUsdPlnRate } from "../../../lib/cost";

export async function POST(req: Request) {
  // Najpierw sesja — bez niej nie dotykamy OpenRouter (generowanie obrazu kosztuje).
  const denied = await requireSession();
  if (denied) return denied;
  const usage = usageTracker();
  const limited = await checkRateLimit("/api/image", IMAGE_MODEL_ID, usage);
  if (limited) return limited;

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return Response.json(
      { error: "Brak konfiguracji: uzupełnij OPENROUTER_API_KEY w pliku .env.local." },
      { status: 500 },
    );
  }

  const prompt = readImagePrompt(await req.json().catch(() => null));
  if (!prompt) {
    return Response.json(
      { error: `Opis obrazu jest wymagany i może mieć najwyżej ${MAX_IMAGE_PROMPT_LENGTH} znaków.` },
      { status: 400 },
    );
  }

  // Provider zwraca w response.modelId to, o co prosiliśmy — nie to, co odpowiedział serwer.
  // Dlatego podglądamy pole "model" w surowej odpowiedzi OpenRouter.
  let reportedModel: string | undefined;
  let reportedCost: number | undefined;
  const openrouter = createOpenRouter({
    apiKey,
    fetch: async (input, init) => {
      const response = await fetch(input, init);
      const body = await response.clone().json().catch(() => null);
      if (typeof body?.model === "string") reportedModel = body.model;
      if (typeof body?.usage?.cost === "number") reportedCost = body.usage.cost;
      return response;
    },
  });

  try {
    // Styl i format dokłada serwer — użytkownik podaje tylko temat.
    const { image, sdkModelId, tokens } = await generateStyledImage(usage.image(openrouter.imageModel(IMAGE_MODEL_ID)), prompt);
    return Response.json({
      url: `data:${image.mediaType};base64,${image.base64}`,
      mediaType: image.mediaType,
      modelId: reportedModel ?? sdkModelId,
      // Jawnie mówimy, skąd jest identyfikator — gdyby API nie zwróciło pola "model".
      modelIdSource: reportedModel ? "api" : "sdk",
      style: IMAGE_STYLE_NAME,
      aspectRatio: IMAGE_ASPECT_RATIO,
      cost: { costUsd: reportedCost ?? 0, tokens, usdPln: await getUsdPlnRate() },
    });
  } catch (error) {
    console.error("Błąd generowania obrazu:", error);
    return Response.json({ error: describeModelError(error, "image") }, { status: 502 });
  }
}
