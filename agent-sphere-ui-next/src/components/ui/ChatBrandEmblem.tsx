import { BrandMark } from '@/components/ui/BrandMark';
import { BRANDING } from '@/constants/branding';

const EMBLEM_LOGO_SIZE = 54;

/**
 * Decorative empty-chat brand emblem: the fox logo sits inside a slowly
 * rotating orbit ring while the terminal prompt blinks underneath.
 */
export function ChatBrandEmblem() {
  return (
    <div className="chat-brand-emblem" aria-hidden="true">
      <span className="chat-brand-orbit" />
      <BrandMark size={EMBLEM_LOGO_SIZE} className="chat-brand-logo" />
      <span className="chat-brand-prompt">{BRANDING.PROMPT_GLYPH}</span>
    </div>
  );
}
