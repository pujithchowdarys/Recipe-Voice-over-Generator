import { GoogleGenAI, Type, Modality } from "@google/genai";
import { RecipeData } from '../types';

// Utility to encode Uint8Array to base64 string
function encode(bytes: Uint8Array) {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// Utility to decode base64 string to Uint8Array
function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

// Utility to decode raw PCM audio data into an AudioBuffer
async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}


// Global API Key Check Function
async function ensureApiKeySelected(): Promise<void> {
  let hasKey = await window.aistudio.hasSelectedApiKey();
  if (!hasKey) {
    console.log('No API key selected, opening dialog...');
    await window.aistudio.openSelectKey();
    console.log('API key selection dialog opened.');
  }
}

// Helper for API error processing
async function processApiError(error: any): Promise<string> {
  let errorMessage = error.message || "An unknown error occurred.";
  let parsedError: any = null;

  try {
    parsedError = JSON.parse(error.message);
  } catch (e) {
    // Not a JSON string, keep original message
  }

  if (parsedError && parsedError.error?.message.includes("Imagen API is only accessible to billed users")) {
    errorMessage = "Imagen API is currently only available to billed users. Please enable billing for your Google Cloud project associated with your API key. More info: https://ai.google.dev/gemini-api/docs/billing";
  } else if (parsedError && parsedError.error?.message.includes("You exceeded your current quota")) {
    errorMessage = "You have exceeded your API quota. Please check your usage and billing details. For more information on this error, head to: https://ai.google.dev/gemini-api/docs/rate-limits. To monitor your current usage, head to: https://ai.dev/usage?tab=rate-limit.";
  } else if (error.message.includes("Requested entity was not found.")) {
    await window.aistudio.openSelectKey(); // Prompt for re-selection
    errorMessage = "API key issue: Requested entity was not found. Please re-select your API key.";
  }
  return errorMessage;
}

// Map for languages to specific voices and model language codes
export const LANGUAGE_VOICE_MAP: Record<string, { voiceName: string; modelLanguage: string }> = {
  'English': { voiceName: 'Zephyr', modelLanguage: 'en' },
  'Hindi': { voiceName: 'Puck', modelLanguage: 'hi' },
  'Telugu': { voiceName: 'Kore', modelLanguage: 'te' },
  'Tamil': { voiceName: 'Fenrir', modelLanguage: 'ta' }
};


export async function generateRecipeText(dishName: string): Promise<RecipeData> {
  await ensureApiKeySelected();
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const model = "gemini-2.5-flash"; // Suitable for text tasks

  const prompt = `Generate a detailed recipe for "${dishName}" in English. Provide:
  1. A list of ingredients with quantities.
  2. Step-by-step cooking procedure, explaining each step clearly and slowly.
  3. A short explanation about whether the dish is generally considered healthy or junk food, and why.
  Output the response strictly in JSON format.`;

  try {
    const response = await ai.models.generateContent({
      model: model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            dishName: {
              type: Type.STRING,
              description: 'The name of the dish.'
            },
            ingredients: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'A list of ingredients with quantities.'
            },
            procedure: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Step-by-step cooking instructions.'
            },
            healthInfo: {
              type: Type.STRING,
              description: 'An explanation about the dish\'s health aspects (healthy or junk).'
            }
          },
          required: ['dishName', 'ingredients', 'procedure', 'healthInfo'],
          propertyOrdering: ['dishName', 'ingredients', 'procedure', 'healthInfo']
        }
      }
    });

    const jsonStr = response.text.trim();
    // Safely parse JSON, handling potential markdown code blocks
    let parsedData: RecipeData;
    if (jsonStr.startsWith('```json')) {
      parsedData = JSON.parse(jsonStr.substring(7, jsonStr.lastIndexOf('```')));
    } else {
      parsedData = JSON.parse(jsonStr);
    }
    return parsedData;

  } catch (error: any) {
    console.error("Error generating recipe text:", error);
    throw new Error(`Failed to generate recipe text: ${await processApiError(error)}`);
  }
}

export async function translateRecipeText(recipeData: RecipeData, targetLanguage: string): Promise<RecipeData> {
  await ensureApiKeySelected();
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const model = "gemini-2.5-flash"; // Suitable for text tasks

  const prompt = `Translate the following recipe to ${targetLanguage} and return it in the exact same JSON format. Only provide the JSON output:
  ${JSON.stringify(recipeData, null, 2)}`;

  try {
    const response = await ai.models.generateContent({
      model: model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            dishName: {
              type: Type.STRING,
              description: `The name of the dish in ${targetLanguage}.`
            },
            ingredients: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: `A list of ingredients with quantities in ${targetLanguage}.`
            },
            procedure: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: `Step-by-step cooking instructions in ${targetLanguage}.`
            },
            healthInfo: {
              type: Type.STRING,
              description: `An explanation about the dish\'s health aspects in ${targetLanguage}.`
            }
          },
          required: ['dishName', 'ingredients', 'procedure', 'healthInfo'],
          propertyOrdering: ['dishName', 'ingredients', 'procedure', 'healthInfo']
        }
      }
    });

    const jsonStr = response.text.trim();
    let parsedData: RecipeData;
    if (jsonStr.startsWith('```json')) {
      parsedData = JSON.parse(jsonStr.substring(7, jsonStr.lastIndexOf('```')));
    } else {
      parsedData = JSON.parse(jsonStr);
    }
    return parsedData;

  } catch (error: any) {
    console.error(`Error translating recipe to ${targetLanguage}:`, error);
    throw new Error(`Failed to translate recipe to ${targetLanguage}: ${await processApiError(error)}`);
  }
}


export async function generateAudioForText(text: string, language: string): Promise<string> {
  await ensureApiKeySelected();
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const model = "gemini-2.5-flash-preview-tts"; // Text-to-speech model

  const voiceConfig = LANGUAGE_VOICE_MAP[language];
  if (!voiceConfig) {
    throw new Error(`Unsupported language for audio generation: ${language}`);
  }

  try {
    const response = await ai.models.generateContent({
      model: model,
      contents: [{ parts: [{ text: text }] }],
      config: {
        responseModalities: [Modality.AUDIO], // Must be an array with a single `Modality.AUDIO` element.
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voiceConfig.voiceName }
          }
        }
      }
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      throw new Error("No audio data received from the model.");
    }

    // Return as a data URL
    // The Gemini TTS API returns raw PCM data, 24000Hz, 1 channel, signed 16-bit little-endian
    // A simple way to play this in browser is to decode it with AudioContext, but for an actual file
    // that can be downloaded, it's often preferred to wrap it in a WAV header.
    // For simplicity of direct playback/download, we'll provide the raw base64 PCM data.
    // Browsers might not directly play raw PCM data URLs as is.
    // The AudioPlayer component uses the raw data URL; if download is expected,
    // further client-side encoding (e.g., to WAV) might be needed for broader compatibility.
    return `data:audio/pcm;rate=24000;base64,${base64Audio}`;

  } catch (error: any) {
    console.error(`Error generating audio for ${language}:`, error);
    throw new Error(`Failed to generate audio for ${language}: ${await processApiError(error)}`);
  }
}