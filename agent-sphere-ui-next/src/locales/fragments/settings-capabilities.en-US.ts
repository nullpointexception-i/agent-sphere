export default {
  'capabilities.personalScopeHint':
    'Only capabilities you created in the current tenant are listed. Published Hub entries are managed in Capability Hub.',
  'capabilities.localOnly': 'Local only',
  'capabilities.publishModalTitle': 'Publish to Hub',
  'capabilities.publishState': 'Publish status',
  'capabilities.publishNoPermission':
    'You do not have permission to publish this capability.',
  'capabilities.publishNoTarget':
    'No publish target is available in the current tenant context.',
  'capabilities.publishEnterpriseHint':
    'Published to the enterprise library. Organization users publish to their enterprise root library automatically.',
  'capabilities.publishPlatformHint':
    'Published to the platform library and visible across all tenants.',
  'capabilities.publishAuthConfigWarning':
    'After publishing, this MCP configuration and its authConfig (if set) become visible to members of the target library, who can install and use it. Make sure it contains no credentials beyond the intended sharing scope.',
  'capabilities.autoUpdateUpdated': 'Auto-update setting updated',
} as const;
