import { render } from '@testing-library/react';
import { BrandMark } from '@/components/ui/BrandMark';
import { BRANDING } from '@/constants/branding';

describe('BrandMark', () => {
  it('renders the shared fox logo at the requested size', () => {
    const { container } = render(
      <>
        <BrandMark />
        <BrandMark size={52} className="custom-mark" />
      </>,
    );
    const images = container.querySelectorAll('img');
    expect(images).toHaveLength(2);
    expect(images[0].getAttribute('src')).toBe(BRANDING.LOGO_SRC);
    expect(images[0].getAttribute('width')).toBe('36');
    expect(images[0].getAttribute('height')).toBe('36');
    expect(images[1].getAttribute('width')).toBe('52');
    expect(images[1].getAttribute('height')).toBe('52');
    expect(images[1].className).toContain('custom-mark');
    expect(images[0].getAttribute('alt')).toBe('');
    expect(images[0].getAttribute('aria-hidden')).toBe('true');
  });
});
