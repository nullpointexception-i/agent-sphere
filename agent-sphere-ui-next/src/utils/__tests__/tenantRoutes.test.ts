import { ROUTES } from '@/constants/routes';
import { tenantSafeFallbackRoute } from '@/utils/tenantRoutes';

describe('tenant route fallback helpers', () => {
  it('maps tenant detail routes to their safe parent route', () => {
    expect(tenantSafeFallbackRoute(ROUTES.CHAT_DETAIL(1))).toBe(ROUTES.CHAT);
    expect(tenantSafeFallbackRoute(`${ROUTES.CHAT_DETAIL('123')}/detail`)).toBe(
      ROUTES.CHAT,
    );
    expect(tenantSafeFallbackRoute(ROUTES.COLLAB_DETAIL(2))).toBe(
      ROUTES.COLLAB,
    );
    expect(tenantSafeFallbackRoute(ROUTES.AVATAR_TRAINING(3))).toBe(
      ROUTES.COLLAB,
    );
    expect(tenantSafeFallbackRoute(ROUTES.APP_DETAIL('demo'))).toBe(
      ROUTES.APPS,
    );
  });

  it('keeps base and non-detail routes unchanged', () => {
    expect(tenantSafeFallbackRoute(ROUTES.CHAT)).toBeNull();
    expect(tenantSafeFallbackRoute(ROUTES.COLLAB)).toBeNull();
    expect(tenantSafeFallbackRoute(ROUTES.APPS)).toBeNull();
    expect(tenantSafeFallbackRoute(ROUTES.INSTANCES)).toBeNull();
    expect(tenantSafeFallbackRoute(ROUTES.TENANT_ADMIN)).toBeNull();
    expect(tenantSafeFallbackRoute(ROUTES.PLATFORM_ADMIN)).toBeNull();
    expect(tenantSafeFallbackRoute(ROUTES.LOGIN)).toBeNull();
  });
});
