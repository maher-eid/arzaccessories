import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useStoreConfig } from '../../hooks/useStoreConfig';
import { WhatsAppIcon } from '../common/WhatsAppIcon';

const DISMISS_STORAGE_KEY = 'arz_support_bubble_dismissed_v1';
const ROTATION_INTERVAL_MS = 3000;

function readDismissedState() {
  try {
    return window.sessionStorage.getItem(DISMISS_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveDismissedState() {
  try {
    window.sessionStorage.setItem(DISMISS_STORAGE_KEY, '1');
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
}

export function FloatingSupportWidgets() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { storeConfig } = useStoreConfig();
  const [dismissed, setDismissed] = useState(readDismissedState);
  const [phraseIndex, setPhraseIndex] = useState(0);

  const phrases = [
    t('support.phrase1'),
    t('support.phrase2'),
    t('support.phrase3'),
  ];

  const whatsappDigits = String(storeConfig.whatsappNumber || '').replace(/\D/g, '');
  const whatsappUrl = whatsappDigits ? `https://wa.me/${whatsappDigits}` : '';
  const isCheckoutPage = pathname.startsWith('/checkout');
  const showBubble = Boolean(whatsappUrl) && !dismissed && !isCheckoutPage;

  useEffect(() => {
    if (!showBubble) return undefined;
    const timer = window.setInterval(() => {
      setPhraseIndex((current) => (current + 1) % phrases.length);
    }, ROTATION_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [showBubble, phrases.length]);

  function handleDismiss() {
    setDismissed(true);
    saveDismissedState();
  }

  function handleSearchShortcut() {
    window.dispatchEvent(new CustomEvent('arz:focus-search'));
  }

  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-40 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6"
      aria-label={t('support.widgetLabel')}
    >
      <button
        type="button"
        onClick={handleSearchShortcut}
        aria-label={t('support.searchShortcut')}
        title={t('support.searchShortcut')}
        className="pointer-events-auto grid h-12 w-12 place-items-center rounded-full border border-border bg-surface text-navy shadow-[var(--shadow-float)] transition-all duration-200 hover:-translate-y-0.5 hover:border-navy hover:bg-navy hover:text-white active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2 sm:h-13 sm:w-13"
      >
        <Search size={20} strokeWidth={1.9} />
      </button>

      {whatsappUrl && (
        <div className="flex items-end gap-2.5">
          {showBubble && (
            <div
              className="store-support-bubble pointer-events-auto relative flex max-w-[235px] items-center gap-2 rounded-[var(--radius-card)] border border-border/90 bg-surface py-2.5 pl-4 pr-2.5 text-ink shadow-[var(--shadow-float)] sm:max-w-[260px]"
              role="status"
              aria-live="polite"
            >
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-w-0 flex-1 overflow-hidden"
              >
                <span
                  key={phraseIndex}
                  className="store-support-phrase block text-xs font-medium leading-snug text-ink sm:text-[13px]"
                >
                  {phrases[phraseIndex]}
                </span>
              </a>
              <button
                type="button"
                onClick={handleDismiss}
                aria-label={t('support.closeMessage')}
                title={t('support.closeMessage')}
                className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-ink-muted transition hover:bg-surface-muted hover:text-ink"
              >
                <X size={13} strokeWidth={2.2} />
              </button>
              <span
                aria-hidden="true"
                className="absolute -right-1.5 bottom-4 h-3 w-3 rotate-45 border-r border-t border-border/90 bg-surface"
              />
            </div>
          )}

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t('contact.whatsappCta')}
            title={t('contact.whatsappCta')}
            className="pointer-events-auto grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[#25D366] text-white shadow-[var(--shadow-float)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#1EBE5D] hover:shadow-xl active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
          >
            <WhatsAppIcon className="h-7 w-7" />
          </a>
        </div>
      )}
    </div>
  );
}
