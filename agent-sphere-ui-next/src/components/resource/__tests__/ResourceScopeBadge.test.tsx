import { render } from '@testing-library/react';
import {
  RESOURCE_SCOPE,
  RESOURCE_SCOPE_LABEL_KEYS,
  RESOURCE_SCOPE_READ_ONLY_INHERITED_KEY,
  RESOURCE_SCOPE_UNKNOWN_LABEL_KEY,
} from '@/constants/status';

const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
}));

const { ResourceScopeBadge, RESOURCE_SCOPE_TONES } = require(
  '@/components/resource/ResourceScopeBadge',
) as typeof import('@/components/resource/ResourceScopeBadge');

describe('ResourceScopeBadge', () => {
  it('renders the i18n label and tone for a known scope', () => {
    const { container } = render(
      <ResourceScopeBadge scope={RESOURCE_SCOPE.ENTERPRISE} />,
    );

    expect(container.textContent).toBe(
      RESOURCE_SCOPE_LABEL_KEYS[RESOURCE_SCOPE.ENTERPRISE],
    );
    expect(
      container.querySelector(
        `.tag-pill.${RESOURCE_SCOPE_TONES[RESOURCE_SCOPE.ENTERPRISE]}`,
      ),
    ).not.toBeNull();
  });

  it('normalizes uppercase values and renders the inherited read-only hint', () => {
    const normalizedScope = `  ${RESOURCE_SCOPE.ENTERPRISE.toLowerCase()}  `;
    const { container } = render(
      <ResourceScopeBadge scope={normalizedScope} readOnlyInherited />,
    );

    expect(container.textContent).toContain(
      RESOURCE_SCOPE_LABEL_KEYS[RESOURCE_SCOPE.ENTERPRISE],
    );
    expect(container.textContent).toContain(
      RESOURCE_SCOPE_READ_ONLY_INHERITED_KEY,
    );
    expect(
      container.querySelector(`[data-scope="${RESOURCE_SCOPE.ENTERPRISE}"]`),
    ).not.toBeNull();
  });

  it('falls back to the unknown label for unsupported scope values', () => {
    const { container } = render(<ResourceScopeBadge scope="LEGACY" />);

    expect(container.textContent).toBe(RESOURCE_SCOPE_UNKNOWN_LABEL_KEY);
    const pill = container.querySelector('.tag-pill');
    expect(pill).not.toBeNull();
    expect(pill?.className.trim()).toBe('tag-pill');
  });
});
