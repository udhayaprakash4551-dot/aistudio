export interface NavRouteItem {
  path: string;
  label: string;
  breadcrumb: string;
  iconName:
    | 'dashboard'
    | 'documents'
    | 'workspace'
    | 'knowledge'
    | 'proactive'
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
    path: '/knowledge',
    label: 'Knowledge',
    breadcrumb: 'Knowledge Intelligence',
    iconName: 'knowledge',
  },
  {
    path: '/proactive',
    label: 'Decision Intel',
    breadcrumb: 'Proactive & Decision Intelligence',
    iconName: 'proactive',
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

export const ALL_ROUTE_ITEMS: readonly NavRouteItem[] = [
  ...PRIMARY_NAV_ITEMS,
  {
    path: '/workspaces',
    label: 'Workspaces',
    breadcrumb: 'Workspaces',
    iconName: 'workspace',
  },
] as const;

