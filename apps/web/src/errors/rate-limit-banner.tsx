import { useCountdownSeconds, useRateLimit } from '@c3/web-data-access/query-client';
import { m } from '@c3/web-i18n';

/** Shown while a query is waiting out a `429 Retry-After` delay before retrying automatically. */
export function RateLimitBanner() {
  const rateLimit = useRateLimit();
  const seconds = useCountdownSeconds(rateLimit?.retryAt ?? null);

  if (rateLimit === null) {
    return null;
  }

  return (
    <div className="px-6">
      <output
        aria-live="polite"
        aria-atomic="true"
        className="border-primary/40 bg-primary/10 text-foreground mx-auto block max-w-2xl rounded-md border px-4 py-2.5 text-sm"
      >
        {seconds > 0 ? m.rate_limit_banner_countdown({ seconds }) : m.rate_limit_banner_retrying()}
      </output>
    </div>
  );
}
