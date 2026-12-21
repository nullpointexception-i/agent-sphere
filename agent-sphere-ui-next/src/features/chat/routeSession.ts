export function shouldFallbackToChatOnSessionError(params: {
  embeddedMode: boolean;
  routeSessionId?: number;
  sessionQueryFailed: boolean;
  tenantId?: number;
}): boolean {
  return Boolean(
    !params.embeddedMode &&
      params.routeSessionId &&
      params.sessionQueryFailed &&
      params.tenantId,
  );
}
