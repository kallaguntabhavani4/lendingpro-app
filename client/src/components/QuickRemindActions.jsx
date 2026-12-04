import { MessageCircle, MessageSquare } from 'lucide-react';
import { buildSmsReminderUrl, buildWhatsAppReminderUrl } from '../utils/formatters';

/**
 * Render free 1-tap WhatsApp and SMS reminder buttons for an unpaid borrower
 * using the user's own WhatsApp app or device SMS app.
 */
export default function QuickRemindActions({ borrower, compact = false }) {
  if (!borrower || Number(borrower.remainingAmount) <= 0) {
    return null;
  }

  const whatsappUrl = buildWhatsAppReminderUrl(borrower);
  const smsUrl = buildSmsReminderUrl(borrower);
  if (!whatsappUrl && !smsUrl) {
    return null;
  }

  const sizeClass = compact
    ? 'inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition'
    : 'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition';
  const iconClass = compact ? 'h-3 w-3' : 'h-3.5 w-3.5';

  return (
    <>
      {whatsappUrl && (
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={`Send WhatsApp reminder to ${borrower.name}`}
          className={`${sizeClass} border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100`}
        >
          <MessageCircle className={iconClass} />
          WhatsApp
        </a>
      )}
      {smsUrl && (
        <a
          href={smsUrl}
          title={`Send SMS reminder to ${borrower.name}`}
          className={`${sizeClass} border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100`}
        >
          <MessageSquare className={iconClass} />
          SMS
        </a>
      )}
    </>
  );
}
