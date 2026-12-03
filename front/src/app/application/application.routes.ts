import { Routes } from '@angular/router';
import { Application } from './application';

export const applicationRoutes: Routes = [
  {
    path: '',
    component: Application,
    children: [
      {
        path: '',
        redirectTo: 'welcome',
        pathMatch: 'full',
      },
      {
        path: 'welcome',
        loadComponent: () => import('./welcome/welcome').then((m) => m.Welcome),
        title: 'Welcome | Vijay Electronics',
      },
      {
        path: 'menu',
        children: [
          {
            path: '',
            redirectTo: 'view',
            pathMatch: 'full',
          },
          {
            path: 'add',
            loadComponent: () => import('./menu/menu-add/menu-add').then((m) => m.MenuAdd),
            title: 'Add Menu | Vijay Electronics',
          },
          {
            path: 'edit/:id',
            loadComponent: () => import('./menu/menu-add/menu-add').then((m) => m.MenuAdd),
            title: 'Edit Menu | Vijay Electronics',
          },
          {
            path: 'view',
            loadComponent: () => import('./menu/menu-view/menu-view').then((m) => m.MenuView),
            title: 'View Menus | Vijay Electronics',
          },
        ],
      },
      {
        path: 'role',
        children: [
          {
            path: '',
            redirectTo: 'view',
            pathMatch: 'full',
          },
          {
            path: 'add',
            loadComponent: () => import('./role/role-add/role-add').then((m) => m.RoleAdd),
            title: 'Add Role | Vijay Electronics',
          },
          {
            path: 'edit/:id',
            loadComponent: () => import('./role/role-add/role-add').then((m) => m.RoleAdd),
            title: 'Edit Role | Vijay Electronics',
          },
          {
            path: 'view',
            loadComponent: () => import('./role/role-view/role-view').then((m) => m.RoleView),
            title: 'View Roles | Vijay Electronics',
          },
        ],
      },
      {
        path: 'permission',
        children: [
          {
            path: '',
            redirectTo: 'view',
            pathMatch: 'full',
          },
          {
            path: 'assign',
            loadComponent: () =>
              import('./permission/permission-assign/permission-assign').then(
                (m) => m.PermissionAssign,
              ),
            title: 'Assign Menu Permissions | Vijay Electronics',
          },
          {
            path: 'assign/:roleId',
            loadComponent: () =>
              import('./permission/permission-assign/permission-assign').then(
                (m) => m.PermissionAssign,
              ),
            title: 'Assign Menu Permissions | Vijay Electronics',
          },
          {
            path: 'view',
            loadComponent: () =>
              import('./permission/permission-view/permission-view').then(
                (m) => m.PermissionView,
              ),
            title: 'View Menu Permissions | Vijay Electronics',
          },
        ],
      },
      {
        path: 'unauthorized',
        loadComponent: () =>
          import('./unauthorized/unauthorized').then((m) => m.Unauthorized),
        title: 'Access Restricted | Vijay Electronics',
      },
      {
        path: '**',
        loadComponent: () =>
          import('./menu/dynamic-menu-page/dynamic-menu-page').then((m) => m.DynamicMenuPage),
        title: 'Workspace | Vijay Electronics',
      },
    ],
  },
];
