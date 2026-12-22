export default {
  'tenantAdmin.shared.description':
    'Manage enterprise shared models, instances, capability Hub entries, and Completions for the current enterprise. Organization contexts inherit these resources read-only.',
  'tenantAdmin.shared.inheritedDescription':
    'Enterprise shared resources are inherited read-only in the current organization context.',
  'tenantAdmin.shared.inheritedHint':
    'You are viewing enterprise shared resources from an organization context. Write actions are hidden and rejected by the backend.',
  'tenantAdmin.shared.readOnly': 'Read-only',
  'tenantAdmin.shared.noPermission':
    'You do not have permission to view shared resources.',
  'tenantAdmin.shared.tab.models': 'Models',
  'tenantAdmin.shared.tab.instances': 'Instances',
  'tenantAdmin.shared.tab.capabilities': 'Capabilities Hub',
  'tenantAdmin.shared.tab.completions': 'Completions',
  'tenantAdmin.shared.models.description':
    'Manage enterprise shared providers, API keys, and model routes. Personal providers and routes are managed in Settings.',
  'tenantAdmin.shared.models.inheritedDescription':
    'Enterprise shared providers, API keys, and routes are inherited read-only from the enterprise.',
  'tenantAdmin.shared.instances.description':
    'Manage enterprise shared instances, their model routes, and capability bindings. Shared instances can use chat, group router, or project router roles.',
  'tenantAdmin.shared.instances.inheritedDescription':
    'Enterprise shared instances are inherited read-only from the enterprise.',
  'tenantAdmin.shared.instances.create': 'New shared instance',
  'tenantAdmin.shared.instances.createTitle': 'Create shared instance',
  'tenantAdmin.shared.instances.editTitle': 'Edit shared instance',
  'tenantAdmin.shared.instances.deleteTitle': 'Delete shared instance',
  'tenantAdmin.shared.instances.deleteConfirm':
    'Delete shared instance "{name}"?',
  'tenantAdmin.shared.instances.searchPlaceholder': 'Search by name',
  'tenantAdmin.shared.instances.empty': 'No enterprise shared instances yet.',
  'tenantAdmin.shared.instances.roleHint':
    'Shared instances can use chat, group router, or project router roles.',
  'tenantAdmin.shared.instances.roleLockedHint':
    'The instance role cannot be changed after creation.',
  'tenantAdmin.shared.instances.builtin': 'Built-in',
  'tenantAdmin.shared.instances.builtinHint':
    'Built-in instances are provisioned automatically by the system for routing features.',
  'tenantAdmin.shared.instances.builtinDeleteTitle': 'Delete built-in instance',
  'tenantAdmin.shared.instances.builtinDeleteConfirm':
    'Delete built-in instance "{name}"? Routing or project assistant features that depend on it may stop working.',
  'tenantAdmin.capabilities.takedown': 'Takedown',
  'tenantAdmin.capabilities.takedownTitle': 'Takedown Hub entry',
  'tenantAdmin.capabilities.takedownConfirm':
    'Take down "{name}" from the enterprise Hub? Installed copies keep their snapshot but stop auto-updating.',
  'tenantAdmin.capabilities.takedownSuccess': 'Hub entry taken down',
  'tenantAdmin.capabilities.withdrawTitle': 'Withdraw CLI from Hub',
  'tenantAdmin.capabilities.scopeFilterLabel': 'Hub scope',
  'tenantAdmin.capabilities.detailTitle': 'Hub entry details',
  'tenantAdmin.capabilities.definition': 'Definition',
  'tenantAdmin.capabilities.cliGovernanceHint':
    'CLI Hub entries do not expose a takedown endpoint yet. Use details to inspect a CLI entry; enterprise takedown actions are available for MCP and Skill entries.',
} as const;
