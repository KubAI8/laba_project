import { tool, type ImageModel } from "ai";
import { z } from "zod";
import { MAX_IMAGE_PROMPT_LENGTH } from "./images.ts";
import { IMAGE_ASPECT_RATIO, IMAGE_STYLE_NAME } from "./image-style.ts";
import { generateStyledImage } from "./generate-styled-image.ts";
import type { Quota } from "./rate-limit.ts";

// Narzędzie czatu do generowania obrazu. Pełny obraz (base64) idzie do przeglądarki,
// ale model dostaje z powrotem tylko krótki tekst — patrz toModelOutput.
export function createImageTool(
  model: ImageModel,
  reportedModelId: () => string | undefined = () => undefined,
  reportedCostUsd: () => number | undefined = () => undefined,
  takeQuota: () => Promise<Quota> = async () => ({ ok: true }),
) {
  return tool({
    description:
      "Generuje obraz na podstawie tematu i pokazuje go użytkownikowi w czacie. " +
      "Użyj, gdy użytkownik prosi o obraz, grafikę, ilustrację, logo lub baner. " +
      "Podaj sam temat — styl i format ustawia system.",
    inputSchema: z.object({
      temat: z.string().min(1).max(MAX_IMAGE_PROMPT_LENGTH).describe("Co ma przedstawiać obraz, po polsku."),
    }),
    execute: async ({ temat }) => {
      const quota = await takeQuota();
      if (quota.ok === false) return { blad: quota.message };
      const { image, sdkModelId, tokens } = await generateStyledImage(model, temat);
      return {
        url: `data:${image.mediaType};base64,${image.base64}`,
        mediaType: image.mediaType,
        modelId: reportedModelId() ?? sdkModelId,
        style: `${IMAGE_STYLE_NAME} · ${IMAGE_ASPECT_RATIO}`,
        costUsd: reportedCostUsd() ?? 0,
        tokens,
      };
    },
    // Model nie potrzebuje pikseli — wystarczy mu informacja, że się udało. Oszczędza tokeny i koszty.
    toModelOutput: ({ output }) => ({ type: "text", value: (output as { blad?: string }).blad ?? "obraz wygenerowany" }),
  });
}
