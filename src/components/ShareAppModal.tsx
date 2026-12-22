import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Mail,
  MessageCircle,
  MessageSquare,
  QrCode,
  Send,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';
import { useFeedback } from './ToastAndConfirm';

type ShareTargetPath = '/' | '/register' | '/plans';

interface ShareAppModalProps {
  open: boolean;
  onClose: () => void;
  defaultTarget?: ShareTargetPath;
}

const TARGET_OPTIONS: Array<{ path: ShareTargetPath; label: string; summary: string }> = [
  { path: '/', label: 'Home Page', summary: 'Overview & features' },
  { path: '/register', label: 'Sign Up', summary: 'Direct student signup' },
  { path: '/plans', label: 'Plans & Offers', summary: 'Free, ₹99, ₹299 & ₹999' },
];

function normalizeOrigin(raw: string): string {
  try {
    const parsed = new URL(raw);
    if (parsed.hostname.startsWith('ais-dev-')) {
      parsed.hostname = parsed.hostname.replace(/^ais-dev-/, 'ais-pre-');
    }
    return parsed.origin;
  } catch {
    return raw.replace(/\/+$/, '');
  }
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to textarea copy inside restricted iframe contexts.
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

function defaultInviteMessage(target: ShareTargetPath): string {
  if (target === '/register') {
    return 'Join HA DigitalWell to track your daily screen time, balance study and entertainment, and build healthier digital habits. Create your student account here:';
  }
  if (target === '/plans') {
    return 'Check out HA DigitalWell student plans (Free, ₹99/month, ₹299/3 months, ₹999/year Gold Pass) with Focus Studio timers and Email/WhatsApp screen-time reports:';
  }
  return 'Take control of your screen time with HA DigitalWell — a smart student digital wellbeing platform for tracking daily app usage, study balance, and focus goals:';
}

export function ShareAppModal({ open, onClose, defaultTarget = '/' }: ShareAppModalProps) {
  const { notify } = useFeedback();
  const [baseUrl, setBaseUrl] = useState<string>(() =>
    typeof window !== 'undefined' ? normalizeOrigin(window.location.origin) : ''
  );
  const [target, setTarget] = useState<ShareTargetPath>(defaultTarget);
  const [message, setMessage] = useState<string>(() => defaultInviteMessage(defaultTarget));
  const [copiedState, setCopiedState] = useState<'link' | 'full' | string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [downloadingQr, setDownloadingQr] = useState(false);

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    if (!open) return;
    setTarget(defaultTarget);
    setMessage(defaultInviteMessage(defaultTarget));
    setCopiedState(null);

    let active = true;
    fetch('/api/share-config', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { share_url?: string } | null) => {
        if (!active || !data?.share_url) return;
        setBaseUrl(normalizeOrigin(data.share_url));
      })
      .catch(() => {
        // Keep normalized browser origin fallback.
      });

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      active = false;
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, defaultTarget, onClose]);

  const shareUrl = useMemo(() => {
    const cleanBase = (baseUrl || (typeof window !== 'undefined' ? normalizeOrigin(window.location.origin) : '')).replace(/\/+$/, '');
    return target === '/' ? cleanBase : `${cleanBase}${target}`;
  }, [baseUrl, target]);

  const withRef = (ref: string) => {
    try {
      const u = new URL(shareUrl);
      u.searchParams.set('ref', ref);
      return u.toString();
    } catch {
      return `${shareUrl}?ref=${encodeURIComponent(ref)}`;
    }
  };

  const fullShareText = useMemo(() => {
    const trimmed = message.trim();
    return trimmed ? `${trimmed}\n${shareUrl}` : shareUrl;
  }, [message, shareUrl]);

  useEffect(() => {
    if (!open || !shareUrl) return;
    let active = true;
    QRCode.toDataURL(withRef('qr'), {
      width: 240,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [open, shareUrl]);

  const flashCopied = (key: string, toastText: string) => {
    setCopiedState(key);
    notify(toastText, 'success');
    window.setTimeout(() => {
      setCopiedState((prev) => (prev === key ? null : prev));
    }, 2200);
  };

  const handleCopyLink = async () => {
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) flashCopied('link', 'Share link copied to clipboard.');
    else notify('Copy failed — please select and copy the link manually.', 'error');
  };

  const handleCopyMessage = async () => {
    const ok = await copyTextToClipboard(fullShareText);
    if (ok) flashCopied('full', 'Invite message and link copied.');
    else notify('Copy failed — please select and copy the text manually.', 'error');
  };

  const handleCopyForPlatform = async (platformKey: string, label: string) => {
    const ok = await copyTextToClipboard(fullShareText);
    if (ok) {
      flashCopied(platformKey, `Copied for ${label}! Open ${label} and paste it.`);
    } else {
      notify(`Unable to copy automatically for ${label}.`, 'error');
    }
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) return;
    try {
      await navigator.share({
        title: 'HA DigitalWell — Smart Student Digital Wellbeing',
        text: message.trim(),
        url: shareUrl,
      });
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        notify('Unable to open device share sheet. Use a platform button below.', 'info');
      }
    }
  };

  const handleDownloadQrCard = async () => {
    if (!shareUrl) return;
    setDownloadingQr(true);
    try {
      const qrCanvas = document.createElement('canvas');
      await QRCode.toCanvas(qrCanvas, withRef('qr'), {
        width: 520,
        margin: 2,
        color: { dark: '#0f172a', light: '#ffffff' },
        errorCorrectionLevel: 'M',
      });

      const poster = document.createElement('canvas');
      poster.width = 680;
      poster.height = 840;
      const ctx = poster.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      // Background card
      ctx.fillStyle = '#0B1120';
      ctx.fillRect(0, 0, poster.width, poster.height);

      // Subtle top accent bar
      const grad = ctx.createLinearGradient(0, 0, poster.width, 0);
      grad.addColorStop(0, '#7c3aed');
      grad.addColorStop(0.5, '#06b6d4');
      grad.addColorStop(1, '#ec4899');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, poster.width, 10);

      // Brand title
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 38px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HA DigitalWell', poster.width / 2, 76);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 20px "DM Sans", system-ui, sans-serif';
      ctx.fillText('Take Control of Your Screen. Take Control of Your Life.', poster.width / 2, 114);

      // White QR container
      const boxSize = 540;
      const boxX = (poster.width - boxSize) / 2;
      const boxY = 148;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxSize, boxSize, 24);
      ctx.fill();

      ctx.drawImage(qrCanvas, boxX + 10, boxY + 10, 520, 520);

      // Footer instruction
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 22px "DM Sans", system-ui, sans-serif';
      ctx.fillText('Scan to open HA DigitalWell', poster.width / 2, 742);

      ctx.fillStyle = '#38bdf8';
      ctx.font = '500 16px "JetBrains Mono", monospace';
      const displayUrl = shareUrl.length > 54 ? `${shareUrl.slice(0, 51)}...` : shareUrl;
      ctx.fillText(displayUrl, poster.width / 2, 782);

      const link = document.createElement('a');
      link.download = `HA-DigitalWell-QR-${target === '/' ? 'home' : target.slice(1)}.png`;
      link.href = poster.toDataURL('image/png');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      notify('QR poster PNG downloaded — ready for Status, Story, or print.', 'success');
    } catch {
      notify('Unable to download QR image. You can screenshot the QR code instead.', 'error');
    } finally {
      setDownloadingQr(false);
    }
  };

  if (!open) return null;

  const encodedText = encodeURIComponent(message.trim());
  const encodedSubject = encodeURIComponent('Check out HA DigitalWell — Student Digital Wellbeing App');
  const buildRefText = (ref: string) =>
    encodeURIComponent(message.trim() ? `${message.trim()}\n${withRef(ref)}` : withRef(ref));

  const directPlatforms = [
    {
      name: 'WhatsApp',
      href: `https://wa.me/?text=${buildRefText('whatsapp')}`,
      color: 'border-emerald-200 dark:border-emerald-900/70 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300',
      icon: MessageCircle,
    },
    {
      name: 'Telegram',
      href: `https://t.me/share/url?url=${encodeURIComponent(withRef('telegram'))}&text=${encodedText}`,
      color: 'border-sky-200 dark:border-sky-900/70 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-sky-700 dark:text-sky-300',
      icon: Send,
    },
    {
      name: 'Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(withRef('facebook'))}&quote=${encodedText}`,
      color: 'border-blue-200 dark:border-blue-900/70 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-blue-700 dark:text-blue-300',
      icon: ExternalLink,
    },
    {
      name: 'X (Twitter)',
      href: `https://twitter.com/intent/tweet?url=${encodeURIComponent(withRef('x'))}&text=${encodedText}`,
      color: 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100',
      icon: ExternalLink,
    },
    {
      name: 'LinkedIn',
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(withRef('linkedin'))}`,
      color: 'border-indigo-200 dark:border-indigo-900/70 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300',
      icon: ExternalLink,
    },
    {
      name: 'Gmail',
      href: `https://mail.google.com/mail/?view=cm&fs=1&su=${encodedSubject}&body=${buildRefText('gmail')}`,
      color: 'border-rose-200 dark:border-rose-900/70 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-700 dark:text-rose-300',
      icon: Mail,
    },
    {
      name: 'Email App',
      href: `mailto:?subject=${encodedSubject}&body=${buildRefText('email')}`,
      color: 'border-violet-200 dark:border-violet-900/70 hover:bg-violet-50 dark:hover:bg-violet-950/40 text-violet-700 dark:text-violet-300',
      icon: Mail,
    },
    {
      name: 'SMS / Text',
      href: `sms:?body=${buildRefText('sms')}`,
      color: 'border-teal-200 dark:border-teal-900/70 hover:bg-teal-50 dark:hover:bg-teal-950/40 text-teal-700 dark:text-teal-300',
      icon: Smartphone,
    },
    {
      name: 'Threads',
      href: `https://www.threads.net/intent/post?text=${buildRefText('threads')}`,
      color: 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100',
      icon: MessageSquare,
    },
    {
      name: 'Reddit',
      href: `https://www.reddit.com/submit?url=${encodeURIComponent(withRef('reddit'))}&title=${encodedSubject}`,
      color: 'border-orange-200 dark:border-orange-900/70 hover:bg-orange-50 dark:hover:bg-orange-950/40 text-orange-700 dark:text-orange-300',
      icon: ExternalLink,
    },
    {
      name: 'Pinterest',
      href: `https://pinterest.com/pin/create/button/?url=${encodeURIComponent(withRef('pinterest'))}&description=${encodedText}`,
      color: 'border-red-200 dark:border-red-900/70 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-700 dark:text-red-300',
      icon: ExternalLink,
    },
    {
      name: 'MS Teams',
      href: `https://teams.microsoft.com/share?href=${encodeURIComponent(withRef('teams'))}&msgText=${encodedText}`,
      color: 'border-indigo-200 dark:border-indigo-900/70 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300',
      icon: ExternalLink,
    },
  ];

  const copyOnlyPlatforms = [
    { key: 'instagram', name: 'Instagram (Story / Bio / DM)' },
    { key: 'snapchat', name: 'Snapchat' },
    { key: 'discord', name: 'Discord' },
    { key: 'whatsapp_status', name: 'WhatsApp Status' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-app-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 via-blue-600 to-cyan-500 text-white flex items-center justify-center shrink-0">
              <Share2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="share-app-title" className="text-base font-bold text-slate-950 dark:text-white truncate">
                Share HA DigitalWell
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Send the app link via WhatsApp, social media, email, SMS, or QR code
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Page selector */}
          <div>
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
              Which link do you want to share?
            </p>
            <div className="grid sm:grid-cols-3 gap-2.5">
              {TARGET_OPTIONS.map((opt) => {
                const active = target === opt.path;
                return (
                  <button
                    key={opt.path}
                    type="button"
                    onClick={() => {
                      setTarget(opt.path);
                      setMessage(defaultInviteMessage(opt.path));
                    }}
                    className={`text-left px-3.5 py-2.5 rounded-xl border transition-colors ${
                      active
                        ? 'border-indigo-600 dark:border-cyan-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-900 dark:text-cyan-200'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <p className="text-sm font-semibold">{opt.label}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{opt.summary}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Share URL box + Copy controls */}
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-4">
              <div>
                <label htmlFor="share-link-input" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Shareable link
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="share-link-input"
                    type="text"
                    readOnly
                    value={shareUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="flex-1 min-w-0 px-3.5 py-2.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    {copiedState === 'link' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedState === 'link' ? 'Copied' : 'Copy Link'}</span>
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="share-message-input" className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Invite message
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleCopyMessage()}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-cyan-400 hover:underline"
                  >
                    {copiedState === 'full' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedState === 'full' ? 'Message copied' : 'Copy message + link'}</span>
                  </button>
                </div>
                <textarea
                  id="share-message-input"
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                />
              </div>

              {canNativeShare && (
                <button
                  type="button"
                  onClick={() => void handleNativeShare()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Open Device Share Menu (All Installed Apps)</span>
                </button>
              )}
            </div>

            {/* Scannable QR Code card */}
            <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 flex flex-col items-center text-center">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 mb-3">
                <QrCode className="w-3.5 h-3.5 text-indigo-600 dark:text-cyan-400" />
                <span>Scan QR Code</span>
              </div>
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="QR code to open HA DigitalWell"
                  className="w-36 h-36 rounded-lg bg-white p-1.5 border border-slate-200 dark:border-slate-800"
                />
              ) : (
                <div className="w-36 h-36 rounded-lg bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-xs text-slate-500">
                  Generating QR…
                </div>
              )}
              <button
                type="button"
                disabled={!qrDataUrl || downloadingQr}
                onClick={() => void handleDownloadQrCard()}
                className="mt-3 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{downloadingQr ? 'Saving…' : 'Download QR Poster'}</span>
              </button>
            </div>
          </div>

          {/* Direct Platform Share Links */}
          <div>
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2.5">
              Share directly on platforms
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {directPlatforms.map((platform) => {
                const Icon = platform.icon;
                const isExternal = platform.href.startsWith('http');
                return (
                  <a
                    key={platform.name}
                    href={platform.href}
                    target={isExternal ? '_blank' : undefined}
                    rel={isExternal ? 'noopener noreferrer' : undefined}
                    className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${platform.color}`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{platform.name}</span>
                  </a>
                );
              })}
            </div>
          </div>

          {/* Copy-and-paste apps */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2.5">
              Quick copy for Story, Bio & Group apps
            </p>
            <div className="flex flex-wrap gap-2">
              {copyOnlyPlatforms.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => void handleCopyForPlatform(p.key, p.name)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
                >
                  {copiedState === p.key ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  <span>{copiedState === p.key ? `Copied for ${p.name}` : p.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
