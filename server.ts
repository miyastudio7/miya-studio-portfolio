import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';

type SceneMode = 'custom' | 'fox';
type ReferenceMode = 'preset_likeness' | 'custom_upload';

interface StudioConfig {
  activeMode: SceneMode;
  hasCustomVideo: boolean;
  customVideoUrl: string | null;
  heroStillUrl: string | null;
  storyStillUrl: string | null;
  lastPrompt: string;
  updatedAt: string | null;
}

interface PresetRef {
  id: string;
  label: string;
  publicUrl: string;
  diskPath: string;
  mimeType: string;
}

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = process.cwd();
const STUDIO_MEDIA_DIR = path.resolve(ROOT_DIR, 'public', 'studio-media');
const CUSTOM_VIDEO_PATH = path.join(STUDIO_MEDIA_DIR, 'custom-walk.mp4');
const HERO_STILL_PATH = path.join(STUDIO_MEDIA_DIR, 'hero-still.jpg');
const STORY_STILL_PATH = path.join(STUDIO_MEDIA_DIR, 'story-still.jpg');
const CONFIG_PATH = path.join(STUDIO_MEDIA_DIR, 'config.json');

const BUILT_IN_VIDEO_URL = '/assets/aistudio/gemini_generated_video_6beddf63_d8a1965f.mp4';
const BUILT_IN_VIDEO_PATH = path.resolve(ROOT_DIR, 'public', 'assets', 'aistudio', 'gemini_generated_video_6beddf63_d8a1965f.mp4');
const BUILT_IN_HERO_STILL_URL = '/assets/avatar_hero_still.jpg';
const BUILT_IN_HERO_STILL_PATH = path.resolve(ROOT_DIR, 'public', 'assets', 'avatar_hero_still.jpg');
const BUILT_IN_STORY_STILL_URL = '/assets/avatar_story_still.jpg';
const BUILT_IN_STORY_STILL_PATH = path.resolve(ROOT_DIR, 'public', 'assets', 'avatar_story_still.jpg');

const DEFAULT_WALK_PROMPT =
  'Full-body photorealistic studio character walking forward smoothly in a continuous loop on an infinite seamless warm light-grey stone backdrop (#e9e6e1) with a soft contact shadow beneath the shoes. The person matches the exact facial structure, hairstyle, skin tone, light moustache, and proportions of the reference portrait, wearing translucent burnt-orange round sunglasses, a thick silver Cuban link chain, an oversized cream-white and light-grey varsity jacket with a bold dark number 26 patch on the back, relaxed white cargo trousers, and chunky off-white sneakers. Smooth steady 360-degree camera orbit starting dead-center front-facing, circling gracefully around the side and back showing the 26 varsity patch, and returning seamlessly to the front while the person walks confidently forward in place. Crisp studio lighting, minimal editorial finish, no text overlays, no watermarks.';

const PRESET_REFS: PresetRef[] = [
  {
    id: 'user_selfie',
    label: 'Your Reference Photo',
    publicUrl: '/assets/aistudio/IMG_20260215_135602_fdb79d1b.jpg',
    diskPath: path.resolve(ROOT_DIR, 'public', 'assets', 'aistudio', 'IMG_20260215_135602_fdb79d1b.jpg'),
    mimeType: 'image/jpeg',
  },
  {
    id: 'hero_outfit',
    label: 'Front Studio Outfit',
    publicUrl: '/src/assets/images/avatar_v2_01_hero_1797410814968.jpg',
    diskPath: path.resolve(ROOT_DIR, 'src', 'assets', 'images', 'avatar_v2_01_hero_1797410814968.jpg'),
    mimeType: 'image/jpeg',
  },
  {
    id: 'back_patch',
    label: 'Back "26" Jacket Ref',
    publicUrl: '/src/assets/images/avatar_v2_03_back_1797410815322.jpg',
    diskPath: path.resolve(ROOT_DIR, 'src', 'assets', 'images', 'avatar_v2_03_back_1797410815322.jpg'),
    mimeType: 'image/jpeg',
  },
];

fs.mkdirSync(STUDIO_MEDIA_DIR, { recursive: true });

function writeAtomic(targetPath: string, content: Buffer | string): void {
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, content);
  fs.renameSync(tmpPath, targetPath);
}

function readConfig(): StudioConfig {
  const hasUploadedVideo = fs.existsSync(CUSTOM_VIDEO_PATH) && fs.statSync(CUSTOM_VIDEO_PATH).size > 1024;
  const hasBuiltInVideo = fs.existsSync(BUILT_IN_VIDEO_PATH) && fs.statSync(BUILT_IN_VIDEO_PATH).size > 1024;
  const hasVideo = hasUploadedVideo || hasBuiltInVideo;

  const hasUploadedHeroStill = fs.existsSync(HERO_STILL_PATH) && fs.statSync(HERO_STILL_PATH).size > 256;
  const hasUploadedStoryStill = fs.existsSync(STORY_STILL_PATH) && fs.statSync(STORY_STILL_PATH).size > 256;
  const hasBuiltInHeroStill = fs.existsSync(BUILT_IN_HERO_STILL_PATH) && fs.statSync(BUILT_IN_HERO_STILL_PATH).size > 256;
  const hasBuiltInStoryStill = fs.existsSync(BUILT_IN_STORY_STILL_PATH) && fs.statSync(BUILT_IN_STORY_STILL_PATH).size > 256;

  let stored: Partial<StudioConfig> = {};
  if (fs.existsSync(CONFIG_PATH)) {
    try {
      stored = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8')) as Partial<StudioConfig>;
    } catch {
      stored = {};
    }
  }

  const versionTag = stored.updatedAt ? encodeURIComponent(stored.updatedAt) : String(Date.now());
  const activeMode: SceneMode =
    stored.activeMode === 'fox' ? 'fox' : hasVideo ? 'custom' : 'fox';

  const customVideoUrl = hasUploadedVideo
    ? `/studio-media/custom-walk.mp4?v=${versionTag}`
    : hasBuiltInVideo
      ? BUILT_IN_VIDEO_URL
      : null;

  const heroStillUrl = hasUploadedHeroStill
    ? `/studio-media/hero-still.jpg?v=${versionTag}`
    : !hasUploadedVideo && hasBuiltInHeroStill
      ? BUILT_IN_HERO_STILL_URL
      : null;

  const storyStillUrl = hasUploadedStoryStill
    ? `/studio-media/story-still.jpg?v=${versionTag}`
    : !hasUploadedVideo && hasBuiltInStoryStill
      ? BUILT_IN_STORY_STILL_URL
      : null;

  return {
    activeMode,
    hasCustomVideo: hasVideo,
    customVideoUrl,
    heroStillUrl,
    storyStillUrl,
    lastPrompt:
      typeof stored.lastPrompt === 'string' && stored.lastPrompt.trim().length > 0
        ? stored.lastPrompt
        : DEFAULT_WALK_PROMPT,
    updatedAt: typeof stored.updatedAt === 'string' ? stored.updatedAt : null,
  };
}

function saveConfig(next: Partial<StudioConfig>): StudioConfig {
  const current = readConfig();
  const merged: StudioConfig = {
    activeMode: next.activeMode ?? current.activeMode,
    hasCustomVideo: next.hasCustomVideo ?? current.hasCustomVideo,
    customVideoUrl: next.customVideoUrl ?? current.customVideoUrl,
    heroStillUrl: next.heroStillUrl ?? current.heroStillUrl,
    storyStillUrl: next.storyStillUrl ?? current.storyStillUrl,
    lastPrompt: next.lastPrompt ?? current.lastPrompt,
    updatedAt: next.updatedAt ?? new Date().toISOString(),
  };
  writeAtomic(CONFIG_PATH, JSON.stringify(merged, null, 2));
  return readConfig();
}

function getAvailablePresets(): Array<{ id: string; label: string; publicUrl: string }> {
  return PRESET_REFS.filter((ref) => fs.existsSync(ref.diskPath)).map((ref) => ({
    id: ref.id,
    label: ref.label,
    publicUrl: ref.publicUrl,
  }));
}

function loadDiskImageBlock(ref: PresetRef): { type: 'image'; mime_type: string; data: string } | null {
  if (!ref.diskPath.startsWith(ROOT_DIR + path.sep)) return null;
  if (!fs.existsSync(ref.diskPath)) return null;
  const bytes = fs.readFileSync(ref.diskPath);
  return {
    type: 'image',
    mime_type: ref.mimeType,
    data: bytes.toString('base64'),
  };
}

function parseImageDataUrl(dataUrl: string): Buffer | null {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length < 128 || buf.length > 5 * 1024 * 1024) return null;
  return buf;
}

function isLikelyMp4(buf: Buffer): boolean {
  if (buf.length < 16) return false;
  // Standard ISO BMFF MP4 has 'ftyp' box marker at offset 4..8
  const marker = buf.subarray(4, 8).toString('ascii');
  if (marker === 'ftyp') return true;
  // Also allow moov-first / wide atoms if valid ISO box sizes
  return marker === 'moov' || marker === 'mdat' || marker === 'wide' || marker === 'free';
}

function extractGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err || 'Video generation failed.');
  let status = 500;
  if (/\b403\b|PERMISSION_DENIED|API_KEY_INVALID|400\b/i.test(rawMessage)) status = 403;
  else if (/\b429\b|RESOURCE_EXHAUSTED|quota/i.test(rawMessage)) status = 429;
  else if (/\b404\b|NOT_FOUND/i.test(rawMessage)) status = 404;

  let friendly = rawMessage;
  if (status === 429) {
    friendly = 'Quota or paid-tier limit reached for Gemini Omni Flash. Ensure a billing-enabled Gemini API key is selected in AI Studio Settings > Secrets.';
  } else if (status === 403) {
    friendly = 'Gemini API key permission error. Gemini Omni Flash requires a valid, billing-enabled Gemini API key.';
  }
  return { status, message: friendly };
}

async function startServer(): Promise<void> {
  const app = express();
  if (process.env.NODE_ENV === 'production' || process.env.TRUST_PROXY === '1') {
    app.set('trust proxy', 1);
  }
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    next();
  });

  // Serve generated studio media and existing local src/assets cleanly in both dev & prod
  app.use('/studio-media', express.static(STUDIO_MEDIA_DIR, { maxAge: 0, dotfiles: 'ignore' }));
  app.use('/src/assets', express.static(path.resolve(ROOT_DIR, 'src', 'assets'), { dotfiles: 'ignore' }));
  app.use('/assets', express.static(path.resolve(ROOT_DIR, 'public', 'assets'), { dotfiles: 'ignore' }));

  const PRIVATE_DATA_DIR = path.resolve(ROOT_DIR, 'data');
  fs.mkdirSync(PRIVATE_DATA_DIR, { recursive: true });
  const CONTACT_INQUIRIES_PATH = path.join(PRIVATE_DATA_DIR, 'contact-inquiries.json');
  const legacyInquiriesPath = path.join(STUDIO_MEDIA_DIR, 'contact-inquiries.json');
  if (fs.existsSync(legacyInquiriesPath) && !fs.existsSync(CONTACT_INQUIRIES_PATH)) {
    fs.renameSync(legacyInquiriesPath, CONTACT_INQUIRIES_PATH);
  } else if (fs.existsSync(legacyInquiriesPath)) {
    fs.unlinkSync(legacyInquiriesPath);
  }

  const OWNER_EMAIL = (process.env.CONTACT_TO_EMAIL || 'ambhai78600@gmail.com').toLowerCase();
  const contactHits = new Map<string, number[]>();
  const emailHits = new Map<string, number[]>();
  const RATE_WINDOW_MS = 10 * 60 * 1000;
  const RATE_MAX_REQ = 5;
  const EMAIL_MAX_REQ = 2;

  app.post('/api/contact', express.json({ limit: '64kb' }), async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const honeypot = typeof body.website === 'string' ? body.website.trim() : '';
    if (honeypot) {
      res.status(200).json({ ok: true, id: 'inq_ok', submittedAt: new Date().toISOString(), emailForwarded: false });
      return;
    }

    const clientIp = req.ip || 'unknown';
    const now = Date.now();
    if (contactHits.size > 2000) {
      for (const [ip, times] of contactHits.entries()) {
        const fresh = times.filter((ts) => now - ts < RATE_WINDOW_MS);
        if (fresh.length === 0) contactHits.delete(ip);
        else contactHits.set(ip, fresh);
      }
    }
    const recent = (contactHits.get(clientIp) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
    if (recent.length >= RATE_MAX_REQ) {
      res.status(429).json({ error: 'Too many inquiries sent. Please wait a few minutes or email ambhai78600@gmail.com directly.' });
      return;
    }
    recent.push(now);
    contactHits.set(clientIp, recent);

    const stripNewlines = (s: string) => s.replace(/[\r\n]+/g, ' ').trim();
    const name = typeof body.name === 'string' ? stripNewlines(body.name) : '';
    const email = typeof body.email === 'string' ? stripNewlines(body.email) : '';
    const brief = typeof body.brief === 'string' ? body.brief.trim() : '';
    const budget = typeof body.budget === 'string' ? stripNewlines(body.budget).slice(0, 60) : '';

    const emailKey = email.toLowerCase();
    if (emailKey) {
      if (emailHits.size > 2000) emailHits.clear();
      const recentEmail = (emailHits.get(emailKey) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
      if (recentEmail.length >= EMAIL_MAX_REQ) {
        res.status(429).json({ error: 'An inquiry from this email was just received. Please wait a few minutes.' });
        return;
      }
      recentEmail.push(now);
      emailHits.set(emailKey, recentEmail);
    }

    const fieldErrors: { name?: string; email?: string; brief?: string } = {};

    if (!name) {
      fieldErrors.name = 'Please enter your name.';
    } else if (name.length < 2) {
      fieldErrors.name = 'Name must be at least 2 characters.';
    } else if (name.length > 80) {
      fieldErrors.name = 'Name must be 80 characters or fewer.';
    }

    if (!email) {
      fieldErrors.email = 'Please enter your email address.';
    } else if (email.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      fieldErrors.email = 'Please enter a valid email address.';
    }

    if (!brief) {
      fieldErrors.brief = 'Please share a brief overview of your project.';
    } else if (brief.length < 20) {
      fieldErrors.brief = 'Project brief must be at least 20 characters.';
    } else if (brief.length > 2000) {
      fieldErrors.brief = 'Project brief must be 2000 characters or fewer.';
    } else if (/(?:javascript:|data:|vbscript:|file:|https?:\/\/\d{1,3}(?:\.\d{1,3}){3}|\b(?:bit\.ly|tinyurl\.com|rb\.gy|is\.gd|cutt\.ly|shorturl\.at|t\.co|goo\.gl)\/\S+|\.(?:exe|msi|bat|cmd|ps1|vbs|scr|apk|dmg|iso|jar|sh)(?:\b|[?#]))/i.test(brief + ' ' + name)) {
      fieldErrors.brief = 'Suspicious links, shortened URLs, or executable file references are not allowed.';
    }

    if (Object.keys(fieldErrors).length > 0) {
      res.status(400).json({
        error: 'Please fix the highlighted fields before sending.',
        fieldErrors,
      });
      return;
    }

    const inquiry = {
      id: `inq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      name,
      email,
      ...(budget ? { budget } : {}),
      brief,
      submittedAt: new Date().toISOString(),
    };

    try {
      let existing: unknown[] = [];
      if (fs.existsSync(CONTACT_INQUIRIES_PATH)) {
        const raw = fs.readFileSync(CONTACT_INQUIRIES_PATH, 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          existing = parsed;
        }
      }
      existing.push(inquiry);
      if (existing.length > 500) {
        existing = existing.slice(-500);
      }
      writeAtomic(CONTACT_INQUIRIES_PATH, JSON.stringify(existing, null, 2));

      let emailForwarded = false;
      try {
        const resendKey = process.env.RESEND_API_KEY;
        if (resendKey) {
          const r = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            signal: AbortSignal.timeout(8000),
            headers: {
              Authorization: `Bearer ${resendKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: process.env.RESEND_FROM || 'Miya Studio <onboarding@resend.dev>',
              to: [OWNER_EMAIL.toLowerCase()],
              reply_to: email,
              subject: `New Project Inquiry from ${name}${budget ? ` (${budget})` : ''}`,
              text: `Name: ${name}\nEmail: ${email}\n${budget ? `Scope/Budget: ${budget}\n` : ''}\nProject Brief:\n${brief}\n\nInquiry ID: ${inquiry.id}`,
            }),
          });
          emailForwarded = r.ok;
        } else {
          const r = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(OWNER_EMAIL)}`, {
            method: 'POST',
            signal: AbortSignal.timeout(8000),
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              Referer: 'https://miya.studio/',
              Origin: 'https://miya.studio',
            },
            body: JSON.stringify({
              name,
              email,
              _replyto: email,
              _subject: `New Miya® Studio Inquiry from ${name}${budget ? ` · ${budget}` : ''}`,
              message: `${budget ? `Scope / Budget: ${budget}\n\n` : ''}${brief}\n\nRef: ${inquiry.id}`,
              _template: 'table',
              _captcha: 'false',
            }),
          });
          emailForwarded = r.ok;
        }
      } catch {
        emailForwarded = false;
      }

      res.status(201).json({
        ok: true,
        id: inquiry.id,
        submittedAt: inquiry.submittedAt,
        emailForwarded,
        message: 'Inquiry received and forwarded to Amjad Miya.',
      });
    } catch {
      res.status(500).json({ error: 'Unable to save your inquiry right now. Please email directly.' });
    }
  });

  app.get('/api/studio/config', (_req: Request, res: Response) => {
    res.json({
      ...readConfig(),
      defaultPrompt: DEFAULT_WALK_PROMPT,
      presets: getAvailablePresets(),
    });
  });

  const requireStudioAdmin = (req: Request, res: Response, next: () => void) => {
    const adminToken = process.env.STUDIO_ADMIN_TOKEN;
    if (adminToken) {
      const auth = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
      const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      const headerTok = typeof req.headers['x-studio-token'] === 'string' ? req.headers['x-studio-token'].trim() : '';
      const supplied = headerTok || bearer;
      const a = Buffer.from(supplied);
      const b = Buffer.from(adminToken);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(403).json({ error: 'Forbidden: invalid or missing studio admin token.' });
        return;
      }
      next();
      return;
    }

    const ip = req.ip || req.socket.remoteAddress || '';
    const isLocal = ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
    if (process.env.NODE_ENV === 'production' || !isLocal) {
      res.status(403).json({ error: 'Studio admin endpoints are disabled without STUDIO_ADMIN_TOKEN.' });
      return;
    }
    next();
  };

  app.post('/api/studio/config', requireStudioAdmin, express.json({ limit: '12mb' }), (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const current = readConfig();
    const updates: Partial<StudioConfig> = {};

    if (body.activeMode === 'fox' || body.activeMode === 'custom') {
      if (body.activeMode === 'custom' && !current.hasCustomVideo) {
        res.status(400).json({ error: 'No custom walk video exists yet. Generate or upload an MP4 first.' });
        return;
      }
      updates.activeMode = body.activeMode;
    }

    if (typeof body.lastPrompt === 'string' && body.lastPrompt.trim().length > 0) {
      updates.lastPrompt = body.lastPrompt.trim().slice(0, 2000);
    }

    if (typeof body.heroStillDataUrl === 'string') {
      const heroBuf = parseImageDataUrl(body.heroStillDataUrl);
      if (heroBuf) {
        writeAtomic(HERO_STILL_PATH, heroBuf);
      }
    }

    if (typeof body.storyStillDataUrl === 'string') {
      const storyBuf = parseImageDataUrl(body.storyStillDataUrl);
      if (storyBuf) {
        writeAtomic(STORY_STILL_PATH, storyBuf);
      }
    }

    updates.updatedAt = new Date().toISOString();
    const saved = saveConfig(updates);
    res.json({
      ...saved,
      defaultPrompt: DEFAULT_WALK_PROMPT,
      presets: getAvailablePresets(),
    });
  });

  app.post(
    '/api/studio/upload-walk',
    requireStudioAdmin,
    express.raw({ type: ['video/mp4', 'application/octet-stream'], limit: '60mb' }),
    (req: Request, res: Response) => {
      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (buf.length === 0) {
        res.status(400).json({ error: 'Empty file upload. Please select a valid .mp4 video file.' });
        return;
      }
      if (!isLikelyMp4(buf)) {
        res.status(400).json({ error: 'Invalid video format. Please upload an H.264/MP4 (.mp4) file.' });
        return;
      }

      writeAtomic(CUSTOM_VIDEO_PATH, buf);
      // Clear old extracted stills so frontend captures fresh stills from the newly uploaded MP4
      if (fs.existsSync(HERO_STILL_PATH)) fs.unlinkSync(HERO_STILL_PATH);
      if (fs.existsSync(STORY_STILL_PATH)) fs.unlinkSync(STORY_STILL_PATH);

      const saved = saveConfig({
        activeMode: 'custom',
        hasCustomVideo: true,
        updatedAt: new Date().toISOString(),
      });

      res.json({
        ...saved,
        defaultPrompt: DEFAULT_WALK_PROMPT,
        presets: getAvailablePresets(),
      });
    }
  );

  app.post('/api/studio/generate-walk', requireStudioAdmin, express.json({ limit: '25mb' }), async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(400).json({
        error:
          'Missing paid Gemini API key. Select a billing-enabled GEMINI_API_KEY in AI Studio Settings > Secrets and try again.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const referenceMode: ReferenceMode =
      body.referenceMode === 'custom_upload' ? 'custom_upload' : 'preset_likeness';
    const includeOutfitRefs = body.includeOutfitRefs !== false;
    const rawPrompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const promptText = rawPrompt.length >= 10 ? rawPrompt.slice(0, 2000) : DEFAULT_WALK_PROMPT;

    const imageBlocks: Array<{ type: 'image'; mime_type: string; data: string }> = [];
    const guidanceLines: string[] = [];

    if (referenceMode === 'custom_upload') {
      const customBase64 = typeof body.customImageBase64 === 'string' ? body.customImageBase64.trim() : '';
      const customMime =
        typeof body.customImageMimeType === 'string' &&
        /^image\/(jpeg|jpg|png|webp)$/.test(body.customImageMimeType)
          ? body.customImageMimeType
          : 'image/jpeg';

      if (!customBase64 || customBase64.length > 15_000_000) {
        res.status(400).json({ error: 'Please upload a valid reference photo (JPEG, PNG, or WebP under 10MB).' });
        return;
      }

      imageBlocks.push({
        type: 'image',
        mime_type: customMime === 'image/jpg' ? 'image/jpeg' : customMime,
        data: customBase64,
      });
      guidanceLines.push('Reference image 1 defines the exact face, hair, skin tone, and likeness of the subject.');

      if (includeOutfitRefs) {
        const heroRef = loadDiskImageBlock(PRESET_REFS[1]);
        const backRef = loadDiskImageBlock(PRESET_REFS[2]);
        if (heroRef) {
          imageBlocks.push(heroRef);
          guidanceLines.push(
            `Reference image ${imageBlocks.length} shows the required studio lighting (#e9e6e1), translucent burnt-orange round sunglasses, silver Cuban link chain, and front of the oversized white varsity jacket.`
          );
        }
        if (backRef) {
          imageBlocks.push(backRef);
          guidanceLines.push(
            `Reference image ${imageBlocks.length} shows the required back view of the oversized white/light-grey varsity jacket with the dark number 26 patch.`
          );
        }
      }
    } else {
      for (const ref of PRESET_REFS) {
        const block = loadDiskImageBlock(ref);
        if (block) {
          imageBlocks.push(block);
          guidanceLines.push(`Reference image ${imageBlocks.length} (${ref.label}) anchors identity, glasses, chain, and the "26" varsity outfit.`);
        }
      }
      if (imageBlocks.length === 0) {
        res.status(400).json({ error: 'Preset likeness reference images were not found on disk. Upload a photo instead.' });
        return;
      }
    }

    const fullPrompt = `${guidanceLines.join(' ')}\n\nVideo direction: ${promptText}`;

    try {
      const mediaBetaAi = new GoogleGenAI({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          timeout: 300_000,
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const interaction = await mediaBetaAi.interactions.create(
        {
          model: 'gemini-omni-1.2-flash',
          input: [...imageBlocks, { type: 'text', text: fullPrompt }],
          background: false,
          store: false,
          stream: false,
          response_format: {
            type: 'video',
            aspect_ratio: '16:9',
            duration: '10s',
            resolution: '720p',
          },
        },
        { timeout: 300_000 }
      );

      let videoPart: { data?: string; uri?: string } | undefined = interaction.output_video;
      if (!videoPart && Array.isArray(interaction.steps)) {
        for (const step of interaction.steps) {
          if (step.type === 'model_output' && Array.isArray(step.content)) {
            for (const block of step.content) {
              if (block.type === 'video' && (block.data || block.uri)) {
                videoPart = block;
              }
            }
          }
        }
      }

      let videoBuffer: Buffer;
      if (videoPart?.data) {
        videoBuffer = Buffer.from(videoPart.data, 'base64');
      } else if (videoPart?.uri) {
        const parsedUri = new URL(videoPart.uri);
        if (parsedUri.protocol !== 'https:' || parsedUri.hostname !== 'generativelanguage.googleapis.com') {
          throw new Error(`Unexpected video output host: ${parsedUri.origin}`);
        }
        const upstream = await fetch(parsedUri, {
          headers: { 'x-goog-api-key': apiKey },
        });
        if (!upstream.ok) {
          throw new Error(`Video download failed: HTTP ${upstream.status}`);
        }
        videoBuffer = Buffer.from(await upstream.arrayBuffer());
      } else {
        throw new Error(`No video output returned (interaction status: ${interaction.status ?? 'unknown'})`);
      }

      if (videoBuffer.length < 1024) {
        throw new Error('Generated video file was unexpectedly empty.');
      }

      writeAtomic(CUSTOM_VIDEO_PATH, videoBuffer);
      if (fs.existsSync(HERO_STILL_PATH)) fs.unlinkSync(HERO_STILL_PATH);
      if (fs.existsSync(STORY_STILL_PATH)) fs.unlinkSync(STORY_STILL_PATH);

      const saved = saveConfig({
        activeMode: 'custom',
        hasCustomVideo: true,
        lastPrompt: promptText,
        updatedAt: new Date().toISOString(),
      });

      res.json({
        ...saved,
        defaultPrompt: DEFAULT_WALK_PROMPT,
        presets: getAvailablePresets(),
      });
    } catch (err: unknown) {
      const parsed = extractGeminiError(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch (viteErr) {
      console.warn('Vite middleware unavailable, serving public assets & index.html directly:', (viteErr as Error)?.message || viteErr);
      app.use(express.static(path.resolve(ROOT_DIR, 'public'), { dotfiles: 'ignore' }));
      app.get('/', (_req: Request, res: Response) => {
        res.sendFile(path.join(ROOT_DIR, 'index.html'));
      });
      app.get('*', (req: Request, res: Response, next) => {
        if (req.path.startsWith('/api/') || req.path.includes('/.') || path.extname(req.path)) {
          res.status(404).end();
          return;
        }
        next();
      });
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(ROOT_DIR, 'index.html'));
      });
    }
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Miya Studio server listening on http://0.0.0.0:${PORT}`);
  });
  server.requestTimeout = 360_000;
  server.headersTimeout = 365_000;
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
