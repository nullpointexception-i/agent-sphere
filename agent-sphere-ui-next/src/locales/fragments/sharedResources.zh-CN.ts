export default {
  'tenantAdmin.shared.description':
    '管理当前企业的共享模型、实例、能力 Hub 条目与 Completions；组织上下文只读继承这些资源。',
  'tenantAdmin.shared.inheritedDescription':
    '当前为组织上下文，企业共享资源在此仅作只读继承展示。',
  'tenantAdmin.shared.inheritedHint':
    '当前正在组织上下文中查看企业共享资源，写操作将被隐藏并由后端拒绝。',
  'tenantAdmin.shared.readOnly': '只读',
  'tenantAdmin.shared.noPermission': '当前账号没有查看共享资源的权限。',
  'tenantAdmin.shared.tab.models': '模型',
  'tenantAdmin.shared.tab.instances': '实例',
  'tenantAdmin.shared.tab.capabilities': '能力 Hub',
  'tenantAdmin.shared.tab.completions': 'Completions',
  'tenantAdmin.shared.models.description':
    '管理企业共享的模型供应商、API Key 与模型路由；个人供应商与路由请在设置中心维护。',
  'tenantAdmin.shared.models.inheritedDescription':
    '企业共享供应商、API Key 与路由在组织上下文中只读继承。',
  'tenantAdmin.shared.instances.description':
    '管理企业共享实例、模型路由与能力绑定；共享实例支持对话、群聊路由与项目路由角色。',
  'tenantAdmin.shared.instances.inheritedDescription':
    '企业共享实例在组织上下文中只读继承。',
  'tenantAdmin.shared.instances.create': '新建共享实例',
  'tenantAdmin.shared.instances.createTitle': '创建共享实例',
  'tenantAdmin.shared.instances.editTitle': '编辑共享实例',
  'tenantAdmin.shared.instances.deleteTitle': '删除共享实例',
  'tenantAdmin.shared.instances.deleteConfirm': '确定删除共享实例“{name}”吗？',
  'tenantAdmin.shared.instances.searchPlaceholder': '按名称搜索',
  'tenantAdmin.shared.instances.empty': '暂无企业共享实例。',
  'tenantAdmin.shared.instances.roleHint':
    '共享实例可选择对话、群聊路由或项目路由角色。',
  'tenantAdmin.shared.instances.roleLockedHint': '实例角色创建后不可修改。',
  'tenantAdmin.shared.instances.builtin': '系统内置',
  'tenantAdmin.shared.instances.builtinHint':
    '系统内置实例由系统自动创建，供路由相关能力使用。',
  'tenantAdmin.shared.instances.builtinDeleteTitle': '删除系统内置实例',
  'tenantAdmin.shared.instances.builtinDeleteConfirm':
    '确定删除系统内置实例“{name}”吗？依赖它的路由或项目助手能力可能无法正常工作。',
  'tenantAdmin.capabilities.takedown': '下架',
  'tenantAdmin.capabilities.takedownTitle': '下架 Hub 条目',
  'tenantAdmin.capabilities.takedownConfirm':
    '确定将“{name}”从企业 Hub 下架吗？已安装副本会保留当前快照，但会停止自动更新。',
  'tenantAdmin.capabilities.takedownSuccess': 'Hub 条目已下架',
  'tenantAdmin.capabilities.withdrawTitle': '从 Hub 撤回 CLI',
  'tenantAdmin.capabilities.scopeFilterLabel': 'Hub 范围',
  'tenantAdmin.capabilities.detailTitle': 'Hub 条目详情',
  'tenantAdmin.capabilities.definition': '定义',
  'tenantAdmin.capabilities.cliGovernanceHint':
    'CLI Hub 条目暂未提供下架接口，可通过详情查看条目内容；MCP 与 Skill 条目支持企业下架操作。',
} as const;
