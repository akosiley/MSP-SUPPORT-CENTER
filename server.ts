import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const MAX_NOTES_LENGTH = 20000;

const NOTE_SYSTEM_INSTRUCTION = `You are a senior IT helpdesk documentation specialist for a Managed Service Provider (MSP) using HaloPSA.

Your job is to transform rough, shorthand call or troubleshooting notes into a clean, professional, accurate, well-structured HaloPSA Internal Note.

Strict formatting rules:
- Use plain text with clear section headings (no markdown code fences, no unnecessary filler or greetings, no emojis).
- Output these exact four sections in this exact order:

Caller/Source:
- [Who called/submitted, company/site, contact method, callback number/email, or "Not specified" if absent from the notes]

Issue Summary:
- [Concise, clear statement of the reported issue, affected system/user, and business impact]

Troubleshooting Done:
- [Chronological bullet points of checks performed, findings, changes applied, and error messages mentioned]

Next Steps / Escalation:
- [Actionable follow-up items, owner, callback/monitoring expectations, or escalation tier/team if unresolved]

Accuracy rules:
- Preserve all exact timestamps, ticket IDs, hostnames, IP addresses, usernames, extensions, and error codes from the input notes.
- Do NOT invent troubleshooting steps, facts, or details that were not mentioned in the input notes.
- If a section lacks information from the shorthand notes, state clearly what is missing (e.g., "Not recorded — confirm with caller." or "Pending further investigation.").
- Keep the tone objective, concise, and ready to paste directly into a HaloPSA internal note.`;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getHttpStatus(err: unknown): number | undefined {
  if (typeof err !== 'object' || err === null) return undefined;
  const record = err as Record<string, unknown>;
  if (typeof record.status === 'number') return record.status;
  if (typeof record.code === 'number') return record.code;
  return undefined;
}

async function createDraftWithRetry(
  ai: GoogleGenAI,
  prompt: string,
): Promise<string> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction: NOTE_SYSTEM_INSTRUCTION,
        generation_config: { thinking_level: 'low' },
        store: false,
      });
      const text = interaction.output_text?.trim();
      if (!text) {
        throw new Error('The AI service returned an empty note.');
      }
      return text;
    } catch (err) {
      lastError = err;
      const status = getHttpStatus(err);
      const isRetryable = status === 429 || (status !== undefined && status >= 500 && status < 600);
      if (!isRetryable || attempt === 2) {
        break;
      }
      const delayMs = 400 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/draft-note', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const rawNotes = typeof body?.notes === 'string' ? body.notes.trim() : '';
    const callStart = typeof body?.callStart === 'string' ? body.callStart.trim().slice(0, 64) : '';
    const callDuration = typeof body?.callDuration === 'string' ? body.callDuration.trim().slice(0, 32) : '';

    if (!rawNotes) {
      res.status(400).json({ error: 'Please enter shorthand call notes before drafting.' });
      return;
    }

    if (rawNotes.length > MAX_NOTES_LENGTH) {
      res.status(400).json({ error: 'Notes are too long. Please shorten them to under 20,000 characters.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Please check Settings > Secrets.',
      });
      return;
    }

    const contextLines: string[] = [];
    if (callStart) contextLines.push(`Call/Entry Started: ${callStart}`);
    if (callDuration) contextLines.push(`Recorded Duration: ${callDuration}`);
    const prompt = [
      contextLines.length > 0 ? contextLines.join('\n') : '',
      'Rough Shorthand Notes:',
      rawNotes,
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const draftedNote = await createDraftWithRetry(ai, prompt);
      res.json({ note: draftedNote });
    } catch (err) {
      const status = getHttpStatus(err);
      const message = err instanceof Error ? err.message : 'Failed to generate note.';
      console.error('Gemini draft-note error:', status ?? 'unknown', message);

      if (status === 400 || status === 403 || message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
        res.status(502).json({
          error: 'Unable to authenticate with Gemini API. Please verify your API key in Settings > Secrets.',
        });
        return;
      }
      if (status === 429 || message.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error: 'AI drafting quota reached. Please wait a moment and try again.',
        });
        return;
      }
      res.status(502).json({
        error: 'Could not draft the internal note right now. Please try again.',
      });
    }
  });

  // Unknown API routes return clean JSON 404
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Endpoint not found.' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    resErrorFallback(app);
  }

  app.listen(PORT, HOST, () => {
    console.log(`MSP Support Command Center running on http://${HOST}:${PORT}`);
  });
}

function resErrorFallback(app: express.Express) {
  app.get('*', (_req: Request, res: Response) => {
    res.status(503).send('Application build not found. Run npm run build first.');
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
