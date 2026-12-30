import { useMemo } from 'react';
import { useLanguage } from '../../hooks/useLanguage';
import { useStoreConfig } from '../../hooks/useStoreConfig';

export function AnnouncementTicker() {
  const { storeConfig } = useStoreConfig();
  const { isRtl } = useLanguage();
  const messages = useMemo(
    () => (Array.isArray(storeConfig.announcementMessages)
      ? storeConfig.announcementMessages
        .filter((message) => message?.enabled && typeof message.text === 'string' && message.text.trim())
        .sort((left, right) => Number(left.sortOrder || 0) - Number(right.sortOrder || 0))
      : []),
    [storeConfig.announcementMessages]
  );

  if (messages.length === 0) return null;

  return (
    <div
      className="announcement-ticker bg-navy text-white"
      dir={isRtl ? 'rtl' : 'ltr'}
      aria-label="Store announcements"
    >
      <div className="announcement-ticker-viewport">
        <div className="announcement-ticker-track">
          {[0, 1].map((copy) => (
            <div
              key={copy}
              className="announcement-ticker-group"
              aria-hidden={copy === 1 ? 'true' : undefined}
            >
              {messages.map((message) => (
                <span key={`${copy}-${message.id}`} className="announcement-ticker-item">
                  {message.text.trim()}
                  <span className="announcement-ticker-separator" aria-hidden="true">·</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
