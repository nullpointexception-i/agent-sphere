import { render } from '@testing-library/react';
import { BrandMark } from '@/components/ui/BrandMark';

describe('BrandMark', () => {
  it('renders a unique mask id per instance', () => {
    const { container } = render(
      <>
        <BrandMark />
        <BrandMark size={52} />
      </>,
    );
    const svgs = container.querySelectorAll('svg');
    expect(svgs).toHaveLength(2);
    expect(svgs[0].getAttribute('width')).toBe('36');
    expect(svgs[1].getAttribute('width')).toBe('52');

    const ids = Array.from(container.querySelectorAll('mask'))
      .map((node) => node.getAttribute('id'))
      .filter(Boolean);
    expect(new Set(ids).size).toBe(ids.length);
    expect(container.textContent).toBe('');
  });
});
