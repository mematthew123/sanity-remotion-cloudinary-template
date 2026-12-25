import {NextRequest, NextResponse} from 'next/server';
import {Resend} from 'resend';
import {render} from '@react-email/render';
import {client} from '@/lib/sanity.client';
import {WELCOME_EMAIL_QUERY} from '@/lib/sanity.queries';
import {ConfirmEmailTemplate} from '@/components/emails/ConfirmEmailTemplate';
import {createSubscribeToken, SUBSCRIBE_TOKEN_SECRET} from '@/lib/subscribeToken';
import {createLimiter} from '@/lib/rateLimit';

// Public double opt-in: only emails a signed confirm link; the contact is created in the confirm route.
const RESEND_API_KEY = process.env.RESEND_API_KEY;
const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const RESEND_FROM_EMAIL = process.env.RESEND_FROM_EMAIL;
const RESEND_FROM_NAME = process.env.RESEND_FROM_NAME;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const limitSignup = createLimiter({prefix: 'signup', limit: 1, windowSeconds: 60});

function fromAddress(): string {
  if (!RESEND_FROM_EMAIL) throw new Error('RESEND_FROM_EMAIL not configured');
  return RESEND_FROM_NAME ? `${RESEND_FROM_NAME} <${RESEND_FROM_EMAIL}>` : RESEND_FROM_EMAIL;
}

export async function POST(req: NextRequest) {
  if (!RESEND_API_KEY || !SUBSCRIBE_TOKEN_SECRET) {
    return NextResponse.json({error: 'Newsletter signup is not configured.'}, {status: 500});
  }

  const body = (await req.json().catch(() => ({}))) as {email?: string; company?: string};

  // Honeypot: a filled hidden `company` field means a bot; fake success so it doesn't retry.
  if (body.company) return NextResponse.json({ok: true});

  const email = (body.email ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({error: 'Enter a valid email address.'}, {status: 400});
  }

  // Always ok past validation so the form never reveals whether an address is pending or subscribed.
  const signupLimit = await limitSignup(email);
  if (signupLimit.limited) return NextResponse.json({ok: true});

  const welcome = await client.fetch(WELCOME_EMAIL_QUERY);
  if (!welcome || welcome.enabled === false) {
    await signupLimit.refund();
    return NextResponse.json({ok: true, skipped: true});
  }

  const confirmSubject = welcome.confirmationSubject ?? 'Confirm your subscription';
  const token = createSubscribeToken(email, SUBSCRIBE_TOKEN_SECRET);
  const confirmUrl = `${SITE_URL}/api/newsletter/confirm?token=${encodeURIComponent(token)}`;
  // Built outside the try because the lint rule flags JSX inside try/catch.
  const confirmEmail = (
    <ConfirmEmailTemplate
      confirmUrl={confirmUrl}
      subject={confirmSubject}
      body={welcome.confirmationBody ?? 'Click the button below to confirm your subscription.'}
    />
  );

  try {
    const html = await render(confirmEmail);
    const resend = new Resend(RESEND_API_KEY);
    const {error} = await resend.emails.send({
      from: fromAddress(),
      to: email,
      subject: confirmSubject,
      html,
    });
    if (error) throw new Error(JSON.stringify(error));

    return NextResponse.json({ok: true});
  } catch (err) {
    console.error('Subscribe confirm-send failed:', err);
    await signupLimit.refund();
    return NextResponse.json(
      {error: 'Could not send the confirmation email. Please try again.'},
      {status: 500},
    );
  }
}
