import type { SafeUser } from './db.ts';
import type { AppUsageLog, UsageRecord } from './wellbeing.ts';

export function sanitizePhoneDigits(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  // Auto-prepend India country code 91 if a 10-digit local Indian mobile number is entered
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function formatReportMessage(
  student: SafeUser,
  latestRecord: UsageRecord | null,
  appLogs: AppUsageLog[],
  wellbeingScore: number | null,
  isBettingAlert: boolean
): { subject: string; body: string } {
  const location = [student.city, student.state].filter(Boolean).join(', ');
  const header = isBettingAlert
    ? `HA DigitalWell — Supportive Wellbeing Alert`
    : `HA DigitalWell — Screen-Time Summary`;

  const lines: string[] = [
    header,
    `Student: ${student.full_name}`,
    `College: ${student.college_name}${location ? ` (${location})` : ''}`,
    '',
  ];

  if (!latestRecord) {
    lines.push('No screen-time records have been logged yet.');
  } else {
    lines.push(`Date: ${latestRecord.usage_date}`);
    lines.push(`Total Screen Time: ${latestRecord.total_hours.toFixed(1)}h (Daily Goal: ${student.daily_goal.toFixed(1)}h)`);
    if (wellbeingScore !== null) {
      lines.push(`Wellbeing Score: ${wellbeingScore}/100`);
    }
    lines.push('');
    lines.push('Category Breakdown:');
    lines.push(`- Education: ${latestRecord.education.toFixed(1)}h`);
    lines.push(`- Social Media: ${latestRecord.social_media.toFixed(1)}h`);
    lines.push(`- Gaming: ${latestRecord.gaming.toFixed(1)}h`);
    lines.push(`- Betting / Real-Money Apps: ${(latestRecord.betting_apps || 0).toFixed(1)}h`);
    lines.push(`- Entertainment: ${latestRecord.entertainment.toFixed(1)}h`);
    lines.push(`- Communication: ${latestRecord.communication.toFixed(1)}h`);
    lines.push(`- Other: ${latestRecord.other.toFixed(1)}h`);

    if (appLogs.length > 0) {
      lines.push('');
      lines.push('Per-App Breakdown:');
      for (const app of appLogs) {
        const tag = app.is_betting_app ? ' [Betting Risk]' : '';
        lines.push(`- ${app.app_name}: ${app.hours.toFixed(1)}h (${app.category})${tag}`);
      }
    }

    if (isBettingAlert || (latestRecord.betting_apps || 0) > 0) {
      lines.push('');
      lines.push('Support Note:');
      lines.push(
        'Your recent log shows time spent on betting or real-money gaming apps. Please take a pause, set an app timer or block deposits, and speak with a trusted friend, family member, or campus counselor whenever needed. You are not alone.'
      );
    }
  }

  lines.push('');
  lines.push('— HA DigitalWell · Take Control of Your Screen. Take Control of Your Life.');

  return {
    subject: isBettingAlert
      ? `HA DigitalWell Wellbeing Alert — ${student.full_name}`
      : `HA DigitalWell Screen-Time Report (${latestRecord?.usage_date ?? 'Summary'})`,
    body: lines.join('\n'),
  };
}

export function buildWhatsAppUrl(phone: string, text: string): string | null {
  const digits = sanitizePhoneDigits(phone);
  if (digits.length < 10 || digits.length > 15) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function buildMailtoUrl(email: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function getDispatchCapabilities() {
  const emailApiReady = Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim());
  const whatsappApiReady = Boolean(
    process.env.WHATSAPP_TOKEN?.trim() && process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
  );
  return { emailApiReady, whatsappApiReady };
}

export async function dispatchViaConfiguredProvider(
  channel: 'email' | 'whatsapp',
  recipient: string,
  subject: string,
  body: string
): Promise<{ delivered: boolean; mode: 'webhook_api' | 'manual_link'; note: string }> {
  if (channel === 'email') {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    const from = process.env.EMAIL_FROM?.trim();
    if (apiKey && from) {
      try {
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from,
            to: [recipient],
            subject,
            text: body,
          }),
          signal: AbortSignal.timeout(10000),
        });
        if (resp.ok) {
          return { delivered: true, mode: 'webhook_api', note: 'Email sent automatically via Resend API.' };
        }
        return {
          delivered: false,
          mode: 'manual_link',
          note: `Email API returned status ${resp.status}. Use the direct Email link to send.`,
        };
      } catch {
        return {
          delivered: false,
          mode: 'manual_link',
          note: 'Email API unreachable. Use the direct Email link to send.',
        };
      }
    }
    return {
      delivered: false,
      mode: 'manual_link',
      note: 'Automatic Email API is not configured yet. Message prepared with a ready-to-send Email link.',
    };
  }

  const token = process.env.WHATSAPP_TOKEN?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const digits = sanitizePhoneDigits(recipient);
  if (token && phoneId && digits.length >= 10) {
    try {
      const resp = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: digits,
          type: 'text',
          text: { body },
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (resp.ok) {
        return { delivered: true, mode: 'webhook_api', note: 'WhatsApp message sent automatically via WhatsApp Cloud API.' };
      }
      return {
        delivered: false,
        mode: 'manual_link',
        note: `WhatsApp API returned status ${resp.status}. Use the direct WhatsApp link to send.`,
      };
    } catch {
      return {
        delivered: false,
        mode: 'manual_link',
        note: 'WhatsApp API unreachable. Use the direct WhatsApp link to send.',
      };
    }
  }
  return {
    delivered: false,
    mode: 'manual_link',
    note: 'Automatic WhatsApp Business API is not configured yet. Message prepared with a ready-to-send WhatsApp link.',
  };
}
