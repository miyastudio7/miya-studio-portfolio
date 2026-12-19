import crypto from 'node:crypto';

interface VercelReq {
  method?: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
  end: () => void;
}

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQ = 5;
const EMAIL_MAX_REQ = 2;
const ipHits = new Map<string, number[]>();
const emailHits = new Map<string, number[]>();

function stripNewlines(s: string): string {
  return s.replace(/[\r\n]+/g, ' ').trim();
}

const SUSPICIOUS_LINK_RE =
  /(?:javascript:|data:|vbscript:|file:|https?:\/\/\d{1,3}(?:\.\d{1,3}){3}|\b(?:bit\.ly|tinyurl\.com|rb\.gy|is\.gd|cutt\.ly|shorturl\.at|t\.co|goo\.gl)\/\S+|\.(?:exe|msi|bat|cmd|ps1|vbs|scr|apk|dmg|iso|jar|sh)(?:\b|[?#]))/i;

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  let body: Record<string, unknown> = {};
  if (typeof req.body === 'string') {
    try {
      body = JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      res.status(400).json({ error: 'Invalid JSON payload.' });
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    body = req.body as Record<string, unknown>;
  }

  const honeypot = typeof body.website === 'string' ? body.website.trim() : '';
  if (honeypot) {
    res.status(200).json({
      ok: true,
      id: 'inq_ok',
      submittedAt: new Date().toISOString(),
      emailForwarded: false,
    });
    return;
  }

  const fwd = req.headers['x-forwarded-for'];
  const clientIp =
    (typeof fwd === 'string' ? fwd.split(',')[0]?.trim() : Array.isArray(fwd) ? fwd[0] : '') ||
    req.socket?.remoteAddress ||
    'unknown';

  const now = Date.now();
  if (ipHits.size > 2000) ipHits.clear();
  const recentIp = (ipHits.get(clientIp) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recentIp.length >= RATE_MAX_REQ) {
    res.status(429).json({
      error: 'Too many inquiries sent. Please wait a few minutes or email ambhai78600@gmail.com directly.',
    });
    return;
  }
  recentIp.push(now);
  ipHits.set(clientIp, recentIp);

  const name = typeof body.name === 'string' ? stripNewlines(body.name) : '';
  const email = typeof body.email === 'string' ? stripNewlines(body.email) : '';
  const brief = typeof body.brief === 'string' ? body.brief.trim() : '';
  const budget = typeof body.budget === 'string' ? stripNewlines(body.budget).slice(0, 60) : '';

  const emailKey = email.toLowerCase();
  if (emailKey) {
    if (emailHits.size > 2000) emailHits.clear();
    const recentEmail = (emailHits.get(emailKey) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
    if (recentEmail.length >= EMAIL_MAX_REQ) {
      res.status(429).json({
        error: 'An inquiry from this email was just received. Please wait a few minutes.',
      });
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
  } else if (SUSPICIOUS_LINK_RE.test(brief) || SUSPICIOUS_LINK_RE.test(name)) {
    fieldErrors.brief = 'Suspicious links, shortened URLs, or executable file references are not allowed.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    res.status(400).json({
      error: 'Please fix the highlighted fields before sending.',
      fieldErrors,
    });
    return;
  }

  const inquiryId = `inq_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const submittedAt = new Date().toISOString();
  const ownerEmail = (process.env.CONTACT_TO_EMAIL || 'ambhai78600@gmail.com').toLowerCase();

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
          to: [ownerEmail],
          reply_to: email,
          subject: `New Project Inquiry from ${name}${budget ? ` (${budget})` : ''}`,
          text: `Name: ${name}\nEmail: ${email}\n${budget ? `Scope/Budget: ${budget}\n` : ''}\nProject Brief:\n${brief}\n\nInquiry ID: ${inquiryId}`,
        }),
      });
      emailForwarded = r.ok;
    }
  } catch {
    emailForwarded = false;
  }

  if (!emailForwarded) {
    res.status(502).json({
      error: 'Email service temporarily unavailable. Please email ambhai78600@gmail.com directly.',
    });
    return;
  }

  res.status(201).json({
    ok: true,
    id: inquiryId,
    submittedAt,
    emailForwarded: true,
    message: 'Inquiry received and forwarded to Amjad Miya.',
  });
}
