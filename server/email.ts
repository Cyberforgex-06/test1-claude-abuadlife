// Verification emails. With RESEND_API_KEY and EMAIL_FROM set, codes go out by email through Resend.
// Without them the game runs in "test campus" mode: the code is shown on screen and clearly labelled.

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export async function sendVerificationCode(to: string, username: string, code: string): Promise<{ sent: boolean }> {
  if (!emailConfigured()) return { sent: false };
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [to],
      subject: `${code} is your ABUAD LIFE code`,
      text:
        `Hi ${username},\n\nYour ABUAD LIFE verification code is ${code}. It expires in 15 minutes.\n\n` +
        `If you didn't sign up, ignore this email.\n\nABUAD LIFE is an independent, fictional game by CyberForgeX. ` +
        `It is not affiliated with Afe Babalola University.`,
    }),
  });
  if (!res.ok) throw new Error(`Email provider error ${res.status}`);
  return { sent: true };
}
