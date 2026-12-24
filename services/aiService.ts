import { GoogleGenAI, ThinkingLevel } from "@google/genai";

export interface GenerateSpriteEditParams {
  sourceImageBase64: string;
  prompt: string;
  useDepth: boolean;
  highThinking: boolean;
}

export async function generateSpriteEdit({
  sourceImageBase64,
  prompt,
  useDepth,
  highThinking
}: GenerateSpriteEditParams): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY || '';
  const ai = new GoogleGenAI({ apiKey });
  const imageParts = sourceImageBase64.split(',');
  const mimeType = imageParts[0].match(/:(.*?);/)?.[1] || 'image/png';
  const base64Data = imageParts[1];

  const systemInstruction = useDepth 
    ? "You are an expert sprite editor. The user is providing a composite image of game assets. Use depth-aware editing to maintain the exact pixel coordinates and spatial relationships. Modify the textures or contents based on the user's prompt while strictly preserving the shapes and layouts. ALWAYS generate the output with a solid pink background (RGB: 255, 0, 255)."
    : "You are an expert sprite editor. Modify the provided game assets based on the user's prompt. ALWAYS generate the output with a solid pink background (RGB: 255, 0, 255).";

  const config: {
    systemInstruction: string;
    thinkingConfig?: { thinkingLevel: ThinkingLevel };
  } = {
    systemInstruction,
    thinkingConfig: {
      thinkingLevel: highThinking ? ThinkingLevel.HIGH : ThinkingLevel.LOW
    }
  };

  const response = await ai.models.generateContent({
    model: 'gemini-3.1-flash-lite-image',
    contents: {
      parts: [
        { inlineData: { data: base64Data, mimeType } },
        { text: prompt }
      ]
    },
    config
  });

  let generatedImage = '';
  const candidates = response.candidates;
  if (candidates && candidates.length > 0 && candidates[0].content?.parts) {
    for (const part of candidates[0].content.parts) {
      if (part.inlineData) {
        generatedImage = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
        break;
      }
    }
  }

  return generatedImage;
}
