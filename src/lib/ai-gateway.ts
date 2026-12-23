import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

export const createLovableAiGatewayProvider = (lovableApiKey: string) => {
  if (typeof window !== "undefined") {
    throw new Error("createLovableAiGatewayProvider is server-only and cannot run in the browser.");
  }
  const key = lovableApiKey.trim();
  if (!key) {
    throw new Error("LOVABLE_API_KEY is required on the server.");
  }
  return createOpenAICompatible({
    name: "lovable",
    baseURL: "https://ai.gateway.lovable.dev/v1",
    headers: {
      "Lovable-API-Key": key,
      "X-Lovable-AIG-SDK": "vercel-ai-sdk",
    },
  });
};
