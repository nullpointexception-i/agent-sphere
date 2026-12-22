import { BrandMark } from '@/components/ui/BrandMark';

const EMBLEM_LOGO_SIZE = 72;

/**
 * Decorative empty-chat brand emblem: the fox logo is clipped to a circle
 * and slowly rotates on its own.
 */
export function ChatBrandEmblem() {
  return (
    <div className="chat-brand-emblem" aria-hidden="true">
      <BrandMark size={EMBLEM_LOGO_SIZE} className="chat-brand-logo" />
    </div>
  );
}
