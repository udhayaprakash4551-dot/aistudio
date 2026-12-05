export interface NavRouteItem {
  path: string;
  label: string;
  breadcrumb: string;
  iconName:
    | 'dashboard'
    | 'documents'
    | 'workspace'
    | 'knowledge'
    | 'assistant'
    | 'settings';
}

export const PRIMARY_NAV_ITEMS: readonly NavRouteItem[] = [
  {
    path: '/',
    label: 'Dashboard',
    breadcrumb: 'Dashboard',
    iconName: 'dashboard',
  },
  {
    path: '/documents',
    label: 'Documents',
    breadcrumb: 'Documents Library',
    iconName: 'documents',
  },
  {
    path: '/workspaces',
    label: 'Workspaces',
    breadcrumb: 'Workspaces',
    iconName: 'workspace',
  },
  {
    path: '/knowledge',
    label: 'Knowledge',
    breadcrumb: 'Knowledge Intelligence',
    iconName: 'knowledge',
  },
  {
    path: '/assistant',
    label: 'AI Assistant',
    breadcrumb: 'AI Assistant',
    iconName: 'assistant',
  },
  {
    path: '/settings',
    label: 'Settings',
    breadcrumb: 'Settings',
    iconName: 'settings',
  },
] as const;
