const ENTRY_SOURCE_KEY = 'ha_dw_entry_source';

function cleanSourceLabel(raw: string): string {
  const trimmed = raw.trim().slice(0, 60).replace(/[^a-zA-Z0-9._\-\s]/g, '');
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'wa' || lower === 'whatsapp') return 'WhatsApp';
  if (lower === 'qr') return 'QR Code';
  if (lower === 'tg' || lower === 'telegram') return 'Telegram';
  if (lower === 'ig' || lower === 'instagram') return 'Instagram';
  if (lower === 'fb' || lower === 'facebook') return 'Facebook';
  if (lower === 'x' || lower === 'twitter') return 'X (Twitter)';
  if (lower === 'linkedin') return 'LinkedIn';
  if (lower === 'gmail' || lower === 'email') return 'Email';
  if (lower === 'sms') return 'SMS';
  if (lower === 'threads') return 'Threads';
  if (lower === 'reddit') return 'Reddit';
  if (lower === 'pinterest') return 'Pinterest';
  if (lower === 'teams' || lower === 'ms_teams') return 'MS Teams';
  if (lower === 'discord') return 'Discord';
  if (lower === 'snapchat') return 'Snapchat';
  return trimmed;
}

export function captureEntrySource(): void {
  try {
    const params = new URLSearchParams(window.location.search);
    const tagged = params.get('ref') || params.get('utm_source') || '';
    if (tagged) {
      const cleaned = cleanSourceLabel(tagged);
      if (cleaned) {
        window.sessionStorage.setItem(ENTRY_SOURCE_KEY, cleaned);
        return;
      }
    }
    if (window.sessionStorage.getItem(ENTRY_SOURCE_KEY)) return;

    if (document.referrer) {
      const refUrl = new URL(document.referrer);
      if (refUrl.host && refUrl.host !== window.location.host) {
        const host = refUrl.hostname.replace(/^www\./, '');
        const label =
          host.includes('whatsapp') ? 'WhatsApp' :
          host.includes('t.me') || host.includes('telegram') ? 'Telegram' :
          host.includes('instagram') ? 'Instagram' :
          host.includes('facebook') || host.includes('fb.com') ? 'Facebook' :
          host.includes('twitter') || host.includes('x.com') ? 'X (Twitter)' :
          host.includes('linkedin') ? 'LinkedIn' :
          host.includes('mail.google') ? 'Email' :
          host.includes('reddit') ? 'Reddit' :
          host;
        window.sessionStorage.setItem(ENTRY_SOURCE_KEY, label.slice(0, 60));
        return;
      }
    }
    window.sessionStorage.setItem(ENTRY_SOURCE_KEY, 'Direct');
  } catch {
    // Ignore storage/URL parsing errors in restricted browsing modes.
  }
}

export function getEntrySource(): string {
  try {
    return window.sessionStorage.getItem(ENTRY_SOURCE_KEY) || 'Direct';
  } catch {
    return 'Direct';
  }
}
