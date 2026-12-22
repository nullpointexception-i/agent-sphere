import { render } from '@testing-library/react';
import { ChatBrandEmblem } from '@/components/ui/ChatBrandEmblem';
import { BRANDING } from '@/constants/branding';

describe('ChatBrandEmblem', () => {
  it('renders the shared logo and blinking prompt glyph', () => {
    const { container } = render(<ChatBrandEmblem />);
    const emblem = container.querySelector('.chat-brand-emblem');
    expect(emblem?.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('.chat-brand-orbit')).not.toBeNull();
    expect(
      container.querySelector('.chat-brand-logo')?.getAttribute('src'),
    ).toBe(BRANDING.LOGO_SRC);
    expect(container.querySelector('.chat-brand-prompt')?.textContent).toBe(
      BRANDING.PROMPT_GLYPH,
    );
  });
});
