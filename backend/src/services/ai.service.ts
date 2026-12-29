import { GoogleGenAI } from '@google/genai';
import OpenAI from 'openai';
import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler';

export type AiProvider = 'gemini' | 'openai' | 'auto';

const geminiClient = env.geminiApiKey
  ? new GoogleGenAI({ apiKey: env.geminiApiKey })
  : null;

const openaiClient = env.openaiApiKey
  ? new OpenAI({ apiKey: env.openaiApiKey })
  : null;

export function getAvailableAiProviders() {
  return {
    gemini: Boolean(geminiClient),
    openai: Boolean(openaiClient),
  };
}

function resolveProvider(preferred: AiProvider): 'gemini' | 'openai' {
  if (preferred === 'gemini') {
    if (!geminiClient) throw new AppError('GEMINI_API_KEY is not configured', 503);
    return 'gemini';
  }
  if (preferred === 'openai') {
    if (!openaiClient) throw new AppError('OPENAI_API_KEY is not configured', 503);
    return 'openai';
  }
  if (geminiClient) return 'gemini';
  if (openaiClient) return 'openai';
  throw new AppError('No AI provider configured (set GEMINI_API_KEY or OPENAI_API_KEY)', 503);
}

export async function generateAiText(params: {
  prompt: string;
  systemPrompt?: string;
  provider?: AiProvider;
}): Promise<{ provider: 'gemini' | 'openai'; text: string }> {
  const chosen = resolveProvider(params.provider || 'auto');

  if (chosen === 'gemini' && geminiClient) {
    const response = await geminiClient.models.generateContent({
      model: env.geminiModel,
      contents: params.prompt,
      ...(params.systemPrompt
        ? { config: { systemInstruction: params.systemPrompt } }
        : {}),
    });
    return { provider: 'gemini', text: response.text || '' };
  }

  if (chosen === 'openai' && openaiClient) {
    const completion = await openaiClient.chat.completions.create({
      model: env.openaiModel,
      messages: [
        ...(params.systemPrompt
          ? [{ role: 'system' as const, content: params.systemPrompt }]
          : []),
        { role: 'user' as const, content: params.prompt },
      ],
    });
    return {
      provider: 'openai',
      text: completion.choices[0]?.message?.content || '',
    };
  }

  throw new AppError('AI generation failed', 500);
}
