import 'dotenv/config';
import express, { type RequestHandler } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { initializeApp as initializeAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_VIBES = new Set(['practical', 'funny', 'sentimental', 'techy']);

interface MatchmakeRequestBody {
  hobbies?: unknown;
  age?: unknown;
  budget?: unknown;
  vibe?: unknown;
  recipientName?: unknown;
  excludeTitles?: unknown;
  count?: unknown;
  stream?: unknown;
}

type GiftShape = 'box' | 'bottle' | 'soft' | 'awkward';
const ALLOWED_SHAPES = new Set<GiftShape>(['box', 'bottle', 'soft', 'awkward']);

interface GiftIdea {
  title: string;
  estimatedPriceEur: number;
  whyItFits: string;
  giftTagMessage: string;
  wrappingShape: GiftShape;
}

interface MatchmakeResponsePayload {
  conciergeGreeting: string;
  gifts: GiftIdea[];
}

function normalizeShape(shape: unknown, title: string): GiftShape {
  if (typeof shape === 'string') {
    const cleaned = shape.trim().toLowerCase() as GiftShape;
    if (ALLOWED_SHAPES.has(cleaned)) {
      return cleaned;
    }
  }
  const lower = title.toLowerCase();
  if (/(bottle|wine|gin|whisky|oil|flask|thermos|tumbler|vase|candle jar)/.test(lower)) {
    return 'bottle';
  }
  if (/(sweater|scarf|socks|beanie|tote|blanket|hoodie|t-shirt|shirt|plush|apron|towel|pillow)/.test(lower)) {
    return 'soft';
  }
  if (/(brush|plant|pan|kettle|mug|lamp|helmet|tripod|mat|basket)/.test(lower)) {
    return 'awkward';
  }
  return 'box';
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const message = err instanceof Error ? err.message : 'Unexpected server error.';
  if (message.includes('GEMINI_API_KEY')) {
    return {
      status: 500,
      message: 'Gemini API key is not configured. Please check Settings > Secrets.',
    };
  }
  if (message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Gemini API key was rejected. Please verify your key in Settings > Secrets.',
    };
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    return {
      status: 429,
      message: 'Rate limit reached with the Gemini API. Please wait a moment and try again.',
    };
  }
  return { status: 500, message };
}

// Only the project id is needed to verify Firebase ID tokens; no service account.
const firebaseConfig = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8')
) as { projectId: string };
const adminAuth = getAdminAuth(initializeAdminApp({ projectId: firebaseConfig.projectId }));

const SIGN_IN_REQUIRED = 'Please sign in with Google to use the gift concierge.';

// Paid APIs (Gemini, SerpApi) are only for signed-in users.
const requireAuth: RequestHandler = async (req, res, next) => {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ code: 'AUTH_REQUIRED', error: SIGN_IN_REQUIRED });
    return;
  }
  try {
    await adminAuth.verifyIdToken(token);
    next();
  } catch {
    res.status(401).json({ code: 'AUTH_REQUIRED', error: SIGN_IN_REQUIRED });
  }
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use(['/api/matchmake', '/api/drop-hint', '/api/gift-links'], requireAuth);

  app.post('/api/matchmake', async (req, res) => {
    const body = (req.body ?? {}) as MatchmakeRequestBody;
    const wantsStream = body.stream === true;

    try {
      const hobbies = typeof body.hobbies === 'string' ? body.hobbies.trim() : '';
      const age = typeof body.age === 'string'
        ? body.age.trim()
        : typeof body.age === 'number'
          ? String(body.age)
          : '';
      const budget = Number(body.budget);
      const vibe = typeof body.vibe === 'string' ? body.vibe.trim().toLowerCase() : '';
      const recipientName = typeof body.recipientName === 'string' ? body.recipientName.trim() : '';
      const requestedCount = Number(body.count) === 1 ? 1 : 3;
      const excludeTitles = Array.isArray(body.excludeTitles)
        ? body.excludeTitles.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 24)
        : [];

      if (!hobbies) {
        return res.status(400).json({ error: 'Please tell the concierge about their hobbies or interests.' });
      }
      if (!age) {
        return res.status(400).json({ error: 'Please share the recipient’s age (or rough age).' });
      }
      if (!Number.isFinite(budget) || budget < 3 || budget > 5000) {
        return res.status(400).json({ error: 'Please enter a valid euro (€) budget between €3 and €5,000.' });
      }
      if (!ALLOWED_VIBES.has(vibe)) {
        return res.status(400).json({ error: 'Please pick a vibe: practical, funny, sentimental, or techy.' });
      }

      const ai = getAiClient();

      const systemInstruction = [
        'You are Peppermint Espresso, a cheerful, slightly overcaffeinated Secret Santa holiday gift concierge.',
        'Your tone is warm, snappy, festive, and buzzing with joyful double-espresso energy — concise and genuinely helpful, never rambling.',
        'You suggest real, specific, thoughtful Secret Santa gifts that people can actually buy or put together.',
        'Strict rules:',
        `1. Suggest EXACTLY ${requestedCount} distinct gift idea${requestedCount === 1 ? '' : 's'} tailored to the recipient’s hobbies, age, and chosen vibe.`,
        '2. ALL prices MUST be in euros (€) and every single gift’s estimatedPriceEur MUST be strictly less than or equal to the user’s maximum budget in euros.',
        '3. Keep each explanation (whyItFits) crisp: 1 to 2 punchy sentences explaining why this gift hits the mark for their hobbies, age, and vibe.',
        '4. Write a personalized giftTagMessage for each gift that is ready to copy onto a Secret Santa paper tag (1 to 2 short sentences, matching the vibe and referencing their interest; if a recipient name is provided, address it naturally to them, and sign off playfully as Secret Santa).',
        '5. Keep conciergeGreeting to 1–2 short, energetic, festive sentences.',
        '6. For each gift, classify its physical wrappingShape as exactly one of: "box", "bottle", "soft", or "awkward".',
      ].join('\n');

      const excludeClause = excludeTitles.length > 0
        ? `\nDo NOT repeat or closely duplicate these previously suggested gifts: ${excludeTitles.join(', ')}.`
        : '';

      const prompt = [
        `Recipient details:`,
        recipientName ? `- Name: ${recipientName}` : `- Name: Not provided (address warmly without a specific name)`,
        `- Age: ${age}`,
        `- Hobbies & interests: ${hobbies}`,
        `- Maximum budget: €${budget.toFixed(0)} EUR (strict ceiling — every gift must cost €${budget.toFixed(0)} or less)`,
        `- Desired vibe: ${vibe}`,
        excludeClause,
        `\nReturn ${requestedCount} tailored gift idea${requestedCount === 1 ? '' : 's'} with realistic euro prices (<= ${budget}), short explanations, personalized gift-tag messages, and physical wrapping shapes.`,
      ].join('\n');

      const requestConfig = {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            conciergeGreeting: {
              type: Type.STRING,
              description: 'A cheerful, slightly overcaffeinated 1-2 sentence holiday concierge intro tailored to this brief.',
            },
            gifts: {
              type: Type.ARRAY,
              description: `Exactly ${requestedCount} tailored Secret Santa gift idea${requestedCount === 1 ? '' : 's'} within budget.`,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: {
                    type: Type.STRING,
                    description: 'Specific, concrete gift name.',
                  },
                  estimatedPriceEur: {
                    type: Type.NUMBER,
                    description: 'Realistic estimated retail price in euros (€), strictly <= budget.',
                  },
                  whyItFits: {
                    type: Type.STRING,
                    description: '1-2 punchy sentences explaining why this gift matches their hobbies, age, and vibe.',
                  },
                  giftTagMessage: {
                    type: Type.STRING,
                    description: 'Short personalized Secret Santa gift-tag message ready to write on a card.',
                  },
                  wrappingShape: {
                    type: Type.STRING,
                    description: 'Physical shape for gift wrapping: exactly one of "box", "bottle", "soft", or "awkward".',
                  },
                },
                required: ['title', 'estimatedPriceEur', 'whyItFits', 'giftTagMessage', 'wrappingShape'],
              },
            },
          },
          required: ['conciergeGreeting', 'gifts'],
        },
      };

      const normalizeResult = (rawText: string): MatchmakeResponsePayload => {
        if (!rawText) {
          throw new Error('The concierge got distracted by a gingerbread latte and returned an empty response. Please try again.');
        }
        const parsed = JSON.parse(rawText) as MatchmakeResponsePayload;
        if (!parsed || !Array.isArray(parsed.gifts) || parsed.gifts.length === 0) {
          throw new Error('Could not generate gift suggestions. Please try again.');
        }
        const gifts = parsed.gifts.slice(0, requestedCount).map((gift) => {
          const rawPrice = Number(gift.estimatedPriceEur);
          const safePrice = Number.isFinite(rawPrice) && rawPrice > 0
            ? Math.min(Math.round(rawPrice * 100) / 100, budget)
            : Math.max(1, Math.round(budget * 0.8));
          const cleanTitle = String(gift.title || '').trim();

          return {
            title: cleanTitle,
            estimatedPriceEur: safePrice,
            whyItFits: String(gift.whyItFits || '').trim(),
            giftTagMessage: String(gift.giftTagMessage || '').trim(),
            wrappingShape: normalizeShape(gift.wrappingShape, cleanTitle),
          };
        });
        return {
          conciergeGreeting: String(parsed.conciergeGreeting || '').trim(),
          gifts,
        };
      };

      if (!wantsStream) {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: requestConfig,
        });

        const rawText = (response.text ?? '').trim();
        if (!rawText) {
          return res.status(502).json({ error: 'The concierge got distracted by a gingerbread latte and returned an empty response. Please try again.' });
        }

        const payload = normalizeResult(rawText);
        return res.json(payload);
      }

      // SSE Streaming mode synchronized with real Gemini generation milestones
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      let closed = false;
      res.on('close', () => {
        if (!res.writableEnded) {
          closed = true;
        }
      });

      const sendEvent = (event: string, data: unknown) => {
        if (closed || res.writableEnded) return;
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      let highestStep = 0;
      const emitStep = (step: number) => {
        if (step > highestStep) {
          highestStep = step;
          sendEvent('step', { step });
        }
      };

      emitStep(1);
      const stream = await ai.models.generateContentStream({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: requestConfig,
      });

      emitStep(2);
      let accumulated = '';
      for await (const chunk of stream) {
        if (closed) break;
        const piece = chunk.text ?? '';
        if (!piece) continue;
        accumulated += piece;

        if (highestStep < 3) {
          emitStep(3);
        }
        if (highestStep < 4 && /"gifts"\s*:/.test(accumulated)) {
          emitStep(4);
        }

        const titleMatches = accumulated.match(/"title"\s*:/g);
        const countSeen = titleMatches ? titleMatches.length : 0;
        if (countSeen >= 1 && highestStep < 5) emitStep(5);
        if (countSeen >= 2 && highestStep < 6) emitStep(6);
        if (countSeen >= 3 && highestStep < 7) emitStep(7);
      }

      if (closed) {
        if (!res.writableEnded) res.end();
        return;
      }

      const payload = normalizeResult(accumulated.trim());
      emitStep(8);
      sendEvent('result', payload);
      return res.end();
    } catch (err: unknown) {
      console.error('Matchmake error:', err);
      const formatted = formatGeminiError(err);
      if (wantsStream && res.headersSent) {
        res.write(`event: error\ndata: ${JSON.stringify({ error: formatted.message })}\n\n`);
        return res.end();
      }
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/drop-hint', async (req, res) => {
    try {
      const body = (req.body ?? {}) as { gifts?: unknown; vibe?: unknown };
      const rawGifts = Array.isArray(body.gifts) ? body.gifts : [];
      const giftList = rawGifts
        .filter((g): g is { title: string; whyItFits?: string } =>
          Boolean(g && typeof g === 'object' && typeof (g as { title?: unknown }).title === 'string')
        )
        .slice(0, 3);

      if (giftList.length === 0) {
        return res.status(400).json({ error: 'Generate gift ideas first before dropping a hint.' });
      }

      const vibe = typeof body.vibe === 'string' ? body.vibe.trim().toLowerCase() : 'playful';
      const ai = getAiClient();

      const giftSummary = giftList
        .map((g, i) => `${i + 1}. ${g.title}${g.whyItFits ? ` (${g.whyItFits})` : ''}`)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          `Turn these gift ideas into a single subtle, playful, emoji-rich message I can paste into my family group chat to casually hint at what I'd love for the holidays—without asking directly or mentioning prices:`,
          giftSummary,
          `Desired tone: ${vibe} and warm.`,
        ].join('\n\n'),
        config: {
          systemInstruction: [
            'You write witty, casual, first-person ("I") messages for a family group chat.',
            'Rules:',
            '1. Subtle & indirect: NEVER say "buy me this", "for my gift I want", or list prices.',
            '2. Weave playful, natural clues referencing the themes/items in the list so family members catch the hint and laugh.',
            '3. Emoji-rich, warm, and natural — 2 to 3 short sentences max, ready to paste straight into WhatsApp or iMessage.',
            '4. Return JSON with a single field "hintMessage".',
          ].join('\n'),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              hintMessage: {
                type: Type.STRING,
                description: 'Playful, subtle, emoji-rich family group chat hint message.',
              },
            },
            required: ['hintMessage'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        return res.status(502).json({ error: 'Could not draft a hint right now. Please try again.' });
      }

      const parsed = JSON.parse(rawText) as { hintMessage?: string };
      const hintMessage = String(parsed.hintMessage || '').trim();
      if (!hintMessage) {
        return res.status(502).json({ error: 'Received an empty hint. Please try again.' });
      }

      return res.json({ hintMessage });
    } catch (err: unknown) {
      console.error('Drop hint error:', err);
      const message = err instanceof Error ? err.message : 'Unexpected server error.';
      return res.status(500).json({ error: message });
    }
  });

  interface CachedGiftLinksEntry {
    query: string;
    engine: 'google_shopping' | 'google';
    listings: Array<{
      title: string;
      source: string;
      url: string;
      priceText: string | null;
      extractedPrice: number | null;
      thumbnail: string | null;
      rating: number | null;
      reviews: number | null;
      delivery: string | null;
    }>;
    cachedAt: number;
  }

  const giftLinksCache = new Map<string, CachedGiftLinksEntry>();
  const inFlightGiftLinks = new Map<string, Promise<CachedGiftLinksEntry>>();
  const GIFT_LINKS_TTL_MS = 12 * 60 * 60 * 1000;
  const GIFT_LINKS_EMPTY_TTL_MS = 10 * 60 * 1000;

  function sortListingsByBudget(
    listings: CachedGiftLinksEntry['listings'],
    maxPriceEur: number | null
  ) {
    const sorted =
      maxPriceEur !== null
        ? [...listings].sort((a, b) => {
            const aUnder = a.extractedPrice !== null && a.extractedPrice <= maxPriceEur ? 0 : 1;
            const bUnder = b.extractedPrice !== null && b.extractedPrice <= maxPriceEur ? 0 : 1;
            return aUnder - bUnder;
          })
        : listings;
    return sorted.slice(0, 5);
  }

  app.post('/api/gift-links', async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        query?: unknown;
        maxPriceEur?: unknown;
        forceRefresh?: unknown;
      };
      const rawQuery = typeof body.query === 'string' ? body.query.trim() : '';
      const query = rawQuery.replace(/\s+/g, ' ').slice(0, 140);
      if (!query) {
        return res.status(400).json({ error: 'Gift title is required to search marketplaces.' });
      }

      const maxPriceEur =
        body.maxPriceEur !== undefined && Number.isFinite(Number(body.maxPriceEur))
          ? Number(body.maxPriceEur)
          : null;
      const forceRefresh = body.forceRefresh === true;
      const cacheKey = query.toLowerCase();

      if (!forceRefresh) {
        const cached = giftLinksCache.get(cacheKey);
        if (cached) {
          const ttl =
            cached.listings.length > 0 ? GIFT_LINKS_TTL_MS : GIFT_LINKS_EMPTY_TTL_MS;
          if (Date.now() - cached.cachedAt < ttl) {
            return res.json({
              query: cached.query,
              engine: cached.engine,
              listings: sortListingsByBudget(cached.listings, maxPriceEur),
              cached: true,
            });
          }
          giftLinksCache.delete(cacheKey);
        }

        const existingInFlight = inFlightGiftLinks.get(cacheKey);
        if (existingInFlight) {
          const sharedEntry = await existingInFlight;
          return res.json({
            query: sharedEntry.query,
            engine: sharedEntry.engine,
            listings: sortListingsByBudget(sharedEntry.listings, maxPriceEur),
            cached: true,
          });
        }
      }

      const apiKey = (process.env.SERPAPI_API_KEY || '').trim();
      if (!apiKey) {
        return res.status(503).json({
          code: 'SERPAPI_NOT_CONFIGURED',
          error:
            'SerpApi is not configured yet. Add SERPAPI_API_KEY in Settings > Secrets to search live marketplace URLs.',
        });
      }

      function isGoogleSearchOrConsentHost(hostname: string, pathname: string): boolean {
        const host = hostname.toLowerCase();
        if (host.startsWith('consent.google.')) return true;
        if (host.startsWith('shopping.google.')) return true;
        if (/(^|\.)google\.[a-z.]+$/i.test(host)) {
          if (
            pathname.startsWith('/search') ||
            pathname.startsWith('/shopping') ||
            pathname.startsWith('/url') ||
            pathname === '/'
          ) {
            return true;
          }
        }
        return false;
      }

      function sanitizeHttpUrl(candidate: unknown): string | null {
        if (typeof candidate !== 'string' || !candidate.trim()) return null;
        try {
          const parsed = new URL(candidate.trim());
          if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
            return parsed.toString();
          }
          return null;
        } catch {
          return null;
        }
      }

      function sanitizeMerchantUrl(candidate: unknown): string | null {
        const raw = sanitizeHttpUrl(candidate);
        if (!raw) return null;
        try {
          let parsed = new URL(raw);

          // Unwrap https://www.google.*/url?q=... or https://consent.google.*/m?continue=...
          for (let depth = 0; depth < 2; depth += 1) {
            const host = parsed.hostname.toLowerCase();
            if (host.startsWith('consent.google.')) {
              const cont = parsed.searchParams.get('continue');
              if (cont) {
                const unwrapped = sanitizeHttpUrl(cont);
                if (!unwrapped) return null;
                parsed = new URL(unwrapped);
                continue;
              }
            }
            if (/(^|\.)google\.[a-z.]+$/i.test(host) && parsed.pathname.startsWith('/url')) {
              const target =
                parsed.searchParams.get('q') || parsed.searchParams.get('url');
              if (target) {
                const unwrapped = sanitizeHttpUrl(target);
                if (!unwrapped) return null;
                parsed = new URL(unwrapped);
                continue;
              }
            }
            break;
          }

          if (isGoogleSearchOrConsentHost(parsed.hostname, parsed.pathname)) {
            return null;
          }
          return parsed.toString();
        } catch {
          return null;
        }
      }

      function hostLabel(urlStr: string): string {
        try {
          return new URL(urlStr).hostname.replace(/^www\./i, '');
        } catch {
          return 'Online store';
        }
      }

      interface SerpShoppingItem {
        title?: unknown;
        link?: unknown;
        product_link?: unknown;
        source?: unknown;
        price?: unknown;
        extracted_price?: unknown;
        thumbnail?: unknown;
        rating?: unknown;
        reviews?: unknown;
        delivery?: unknown;
        immersive_product_page_token?: unknown;
      }

      interface SerpImmersiveStore {
        name?: unknown;
        link?: unknown;
        price?: unknown;
        extracted_price?: unknown;
        shipping?: unknown;
        rating?: unknown;
        reviews?: unknown;
      }

      interface SerpOrganicItem {
        title?: unknown;
        link?: unknown;
        source?: unknown;
        thumbnail?: unknown;
        displayed_link?: unknown;
        rich_snippet?: {
          top?: {
            detected_extensions?: {
              price?: unknown;
              rating?: unknown;
              reviews?: unknown;
            };
          };
        };
      }

      interface SerpApiPayload {
        error?: unknown;
        shopping_results?: SerpShoppingItem[];
        inline_shopping_results?: SerpShoppingItem[];
        organic_results?: SerpOrganicItem[];
        product_results?: {
          title?: unknown;
          thumbnails?: unknown[];
          stores?: SerpImmersiveStore[];
        };
      }

      async function querySerpApi(params: Record<string, string>): Promise<SerpApiPayload> {
        const searchParams = new URLSearchParams({
          ...params,
          api_key: apiKey,
        });
        const response = await fetch(`https://serpapi.com/search.json?${searchParams.toString()}`, {
          method: 'GET',
          signal: AbortSignal.timeout(12000),
        });

        const data = (await response.json()) as SerpApiPayload;
        if (!response.ok || typeof data.error === 'string') {
          const rawErr =
            typeof data.error === 'string'
              ? data.error
              : `SerpApi request failed with status ${response.status}`;
          throw new Error(rawErr);
        }
        return data;
      }

      function extractShoppingMeta(payload: SerpApiPayload) {
        const rawShopping = [
          ...(Array.isArray(payload.shopping_results) ? payload.shopping_results : []),
          ...(Array.isArray(payload.inline_shopping_results)
            ? payload.inline_shopping_results
            : []),
        ];

        let firstThumb: string | null = null;
        let firstTitle: string | null = null;
        let firstImmersiveToken: string | null = null;

        for (const item of rawShopping) {
          if (!firstThumb) firstThumb = sanitizeHttpUrl(item.thumbnail);
          if (!firstTitle && typeof item.title === 'string' && item.title.trim()) {
            firstTitle = item.title.trim();
          }
          if (
            !firstImmersiveToken &&
            typeof item.immersive_product_page_token === 'string' &&
            item.immersive_product_page_token.trim()
          ) {
            firstImmersiveToken = item.immersive_product_page_token.trim();
          }
        }

        const seenUrls = new Set<string>();
        const seenStoreItems = new Set<string>();

        const directListings = rawShopping
          .map((item) => {
            const url = sanitizeMerchantUrl(item.link) || sanitizeMerchantUrl(item.product_link);
            const title = typeof item.title === 'string' ? item.title.trim() : '';
            if (!url || !title || seenUrls.has(url)) return null;

            const extractedPrice =
              typeof item.extracted_price === 'number' && Number.isFinite(item.extracted_price)
                ? item.extracted_price
                : null;
            const priceText =
              typeof item.price === 'string' && item.price.trim() ? item.price.trim() : null;
            const source =
              typeof item.source === 'string' && item.source.trim()
                ? item.source.trim()
                : hostLabel(url);

            const storeItemKey = `${source.toLowerCase()}::${title.toLowerCase()}`;
            if (seenStoreItems.has(storeItemKey)) return null;

            seenUrls.add(url);
            seenStoreItems.add(storeItemKey);

            return {
              title,
              source,
              url,
              priceText,
              extractedPrice,
              thumbnail: sanitizeHttpUrl(item.thumbnail),
              rating:
                typeof item.rating === 'number' && Number.isFinite(item.rating)
                  ? item.rating
                  : null,
              reviews:
                typeof item.reviews === 'number' && Number.isFinite(item.reviews)
                  ? item.reviews
                  : null,
              delivery:
                typeof item.delivery === 'string' && item.delivery.trim()
                  ? item.delivery.trim()
                  : null,
            };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null);

        return { directListings, firstThumb, firstTitle, firstImmersiveToken };
      }

      const fetchAndCache = async (): Promise<CachedGiftLinksEntry> => {
        const cleanQuery = query.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
        const shoppingPayload = await querySerpApi({
          engine: 'google_shopping',
          q: query,
          google_domain: 'google.ie',
          gl: 'ie',
          hl: 'en',
          direct_link: 'true',
          num: '10',
        });

        let meta = extractShoppingMeta(shoppingPayload);

        if (
          meta.directListings.length === 0 &&
          !meta.firstImmersiveToken &&
          cleanQuery &&
          cleanQuery !== query
        ) {
          const simplifiedShopping = await querySerpApi({
            engine: 'google_shopping',
            q: cleanQuery,
            google_domain: 'google.ie',
            gl: 'ie',
            hl: 'en',
            direct_link: 'true',
            num: '10',
          });
          meta = extractShoppingMeta(simplifiedShopping);
        }

        if (meta.directListings.length > 0) {
          const entry: CachedGiftLinksEntry = {
            query,
            engine: 'google_shopping',
            listings: meta.directListings.slice(0, 10),
            cachedAt: Date.now(),
          };
          if (giftLinksCache.size >= 250) {
            const oldestKey = giftLinksCache.keys().next().value;
            if (oldestKey) giftLinksCache.delete(oldestKey);
          }
          giftLinksCache.set(cacheKey, entry);
          return entry;
        }

        // Resolve direct merchant store links via Google Immersive Product when Shopping only returned catalog URLs
        if (meta.firstImmersiveToken) {
          try {
            const immersivePayload = await querySerpApi({
              engine: 'google_immersive_product',
              page_token: meta.firstImmersiveToken,
              more_stores: 'true',
            });
            const productTitle =
              typeof immersivePayload.product_results?.title === 'string' &&
              immersivePayload.product_results.title.trim()
                ? immersivePayload.product_results.title.trim()
                : meta.firstTitle || query;
            const productThumb =
              (Array.isArray(immersivePayload.product_results?.thumbnails)
                ? sanitizeHttpUrl(immersivePayload.product_results.thumbnails[0])
                : null) || meta.firstThumb;
            const rawStores = Array.isArray(immersivePayload.product_results?.stores)
              ? immersivePayload.product_results.stores
              : [];

            const seenStoreUrls = new Set<string>();
            const seenStoreNames = new Set<string>();
            const storeListings = rawStores
              .map((store) => {
                const url = sanitizeMerchantUrl(store.link);
                if (!url || seenStoreUrls.has(url)) return null;
                const source =
                  typeof store.name === 'string' && store.name.trim()
                    ? store.name.trim()
                    : hostLabel(url);
                const sourceKey = source.toLowerCase();
                if (seenStoreNames.has(sourceKey)) return null;

                seenStoreUrls.add(url);
                seenStoreNames.add(sourceKey);

                return {
                  title: productTitle,
                  source,
                  url,
                  priceText:
                    typeof store.price === 'string' && store.price.trim()
                      ? store.price.trim()
                      : null,
                  extractedPrice:
                    typeof store.extracted_price === 'number' &&
                    Number.isFinite(store.extracted_price)
                      ? store.extracted_price
                      : null,
                  thumbnail: productThumb,
                  rating:
                    typeof store.rating === 'number' && Number.isFinite(store.rating)
                      ? store.rating
                      : null,
                  reviews:
                    typeof store.reviews === 'number' && Number.isFinite(store.reviews)
                      ? store.reviews
                      : null,
                  delivery:
                    typeof store.shipping === 'string' && store.shipping.trim()
                      ? store.shipping.trim()
                      : null,
                };
              })
              .filter((item): item is NonNullable<typeof item> => item !== null);

            if (storeListings.length > 0) {
              const entry: CachedGiftLinksEntry = {
                query,
                engine: 'google_shopping',
                listings: storeListings.slice(0, 10),
                cachedAt: Date.now(),
              };
              if (giftLinksCache.size >= 250) {
                const oldestKey = giftLinksCache.keys().next().value;
                if (oldestKey) giftLinksCache.delete(oldestKey);
              }
              giftLinksCache.set(cacheKey, entry);
              return entry;
            }
          } catch (immersiveErr) {
            console.warn('Immersive product lookup fell back to organic search:', immersiveErr);
          }
        }

        // Fallback to standard Google Search for direct marketplace URLs
        const organicQuery = cleanQuery || query;
        const organicPayload = await querySerpApi({
          engine: 'google',
          q: `${organicQuery} buy online`,
          google_domain: 'google.ie',
          gl: 'ie',
          hl: 'en',
          num: '8',
        });

        const rawOrganic = Array.isArray(organicPayload.organic_results)
          ? organicPayload.organic_results
          : [];
        const seenUrls = new Set<string>();

        const organicListings = rawOrganic
          .map((item) => {
            const url = sanitizeMerchantUrl(item.link);
            const title = typeof item.title === 'string' ? item.title.trim() : '';
            if (!url || !title || seenUrls.has(url)) return null;
            seenUrls.add(url);

            const detected = item.rich_snippet?.top?.detected_extensions;
            const detectedPrice =
              typeof detected?.price === 'number' && Number.isFinite(detected.price)
                ? detected.price
                : null;

            const source =
              typeof item.source === 'string' && item.source.trim()
                ? item.source.trim()
                : hostLabel(url);

            return {
              title,
              source,
              url,
              priceText: detectedPrice !== null ? `€${detectedPrice}` : null,
              extractedPrice: detectedPrice,
              thumbnail: sanitizeHttpUrl(item.thumbnail) || meta.firstThumb,
              rating:
                typeof detected?.rating === 'number' && Number.isFinite(detected.rating)
                  ? detected.rating
                  : null,
              reviews:
                typeof detected?.reviews === 'number' && Number.isFinite(detected.reviews)
                  ? detected.reviews
                  : null,
              delivery: null,
            };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null)
          .slice(0, 5);

        const entry: CachedGiftLinksEntry = {
          query,
          engine: 'google',
          listings: organicListings,
          cachedAt: Date.now(),
        };
        if (giftLinksCache.size >= 250) {
          const oldestKey = giftLinksCache.keys().next().value;
          if (oldestKey) giftLinksCache.delete(oldestKey);
        }
        giftLinksCache.set(cacheKey, entry);
        return entry;
      };

      const pendingPromise = fetchAndCache();
      inFlightGiftLinks.set(cacheKey, pendingPromise);

      let entry: CachedGiftLinksEntry;
      try {
        entry = await pendingPromise;
      } finally {
        if (inFlightGiftLinks.get(cacheKey) === pendingPromise) {
          inFlightGiftLinks.delete(cacheKey);
        }
      }

      return res.json({
        query: entry.query,
        engine: entry.engine,
        listings: sortListingsByBudget(entry.listings, maxPriceEur),
        cached: false,
      });
    } catch (err: unknown) {
      console.error('SerpApi gift-links error:', err);
      const rawMsg = err instanceof Error ? err.message : 'Unexpected server error.';
      if (/invalid api key|unauthorized|401/i.test(rawMsg)) {
        return res.status(403).json({
          error: 'SerpApi API key was rejected. Please verify SERPAPI_API_KEY in Settings > Secrets.',
        });
      }
      if (/run out of searches|429|rate limit/i.test(rawMsg)) {
        return res.status(429).json({
          error: 'SerpApi search quota or rate limit reached. Please try again later.',
        });
      }
      return res.status(502).json({
        error: 'Could not fetch marketplace links right now. Please try again in a moment.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Secret Santa Concierge running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
