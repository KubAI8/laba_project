import { generateImage, type ImageModel } from "ai";
import { IMAGE_ASPECT_RATIO, buildStyledPrompt } from "./image-style.ts";

// Jedno miejsce, które nakłada styl i format — endpoint i testy wołają tę samą funkcję.
export async function generateStyledImage(model: ImageModel, subject: string) {
  const { image, calls, warnings, usage } = await generateImage({
    model,
    prompt: buildStyledPrompt(subject),
    aspectRatio: IMAGE_ASPECT_RATIO,
    maxRetries: 1,
  });
  // Np. „aspectRatio nieobsługiwane” — wtedy zostaje reguła 1:1 w samym prompcie.
  if (warnings.length > 0) console.warn("Ostrzeżenia generowania obrazu:", warnings);
  return { image, sdkModelId: calls[0]?.response.modelId, tokens: usage.totalTokens ?? 0 };
}
