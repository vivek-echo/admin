import { Routes } from '@angular/router';
import { AdminLayout } from './layout/admin-layout/admin-layout';
import { authGuard, guestGuard } from './guards/auth.guard';
import { menuPermissionGuard } from './guards/menu-permission.guard';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full',
  },
  {
    path: 'login',
    loadComponent: () => import('./pages/login/login').then((m) => m.Login),
    canActivate: [guestGuard],
    title: 'Login | Vijay Electronics',
  },
  {
    path: '',
    component: AdminLayout,
    canActivate: [authGuard],
    canActivateChild: [menuPermissionGuard],
    children: [
      {
        path: 'application',
        loadChildren: () =>
          import('./application/application.routes').then((m) => m.applicationRoutes),
      },
      {
        path: 'dashboard',
        loadComponent: () => import('./pages/dashboard/dashboard').then((m) => m.Dashboard),
        title: 'Dashboard | Vijay Electronics',
      },
      {
        path: '**',
        loadComponent: () =>
          import('./application/menu/dynamic-menu-page/dynamic-menu-page').then(
            (m) => m.DynamicMenuPage,
          ),
        title: 'Workspace | Vijay Electronics',
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'login',
  },
];
