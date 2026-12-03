import { isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID, inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { MenuService } from '../services/menu.service';

export const menuPermissionGuard: CanActivateChildFn = (childRoute, state) => {
  const platformId = inject(PLATFORM_ID);
  if (!isPlatformBrowser(platformId)) {
    return true;
  }

  const authService = inject(AuthService);
  if (!authService.isAuthenticated()) {
    return true;
  }

  if (!authService.user()?.role) {
    return true;
  }

  if (childRoute.routeConfig?.redirectTo) {
    return true;
  }

  const menuService = inject(MenuService);
  const router = inject(Router);
  const targetUrl = state.url;

  const evaluateAccess = () => {
    if (menuService.hasRouteAccess(targetUrl)) {
      return true;
    }

    const normalized = menuService.normalizeRoutePath(targetUrl);
    return router.createUrlTree(['/application/unauthorized'], {
      queryParams: normalized ? { from: normalized } : undefined,
    });
  };

  if (menuService.treeLoaded()) {
    return evaluateAccess();
  }

  return menuService.loadMenuTree().pipe(
    map(() => evaluateAccess()),
    catchError(() => of(true)),
  );
};
