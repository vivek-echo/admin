import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { MenuService } from '../../services/menu.service';
import { MenuTabsBar } from '../../shared/menu-tabs-bar/menu-tabs-bar';

@Component({
  selector: 'app-welcome',
  imports: [RouterLink, MenuTabsBar],
  templateUrl: './welcome.html',
})
export class Welcome {
  protected readonly authService = inject(AuthService);
  protected readonly menuService = inject(MenuService);

  protected readonly displayName = computed(
    () =>
      this.authService.user()?.name ||
      this.authService.user()?.email ||
      this.authService.user()?.code ||
      'User',
  );
  protected readonly userEmail = computed(() => this.authService.user()?.email || '—');
  protected readonly userCode = computed(() => this.authService.user()?.code || '—');
  protected readonly userPhone = computed(() => this.authService.user()?.phone || '—');
  protected readonly userRoleLabel = computed(() => {
    const user = this.authService.user();
    if (user?.roleName) {
      return user.roleName;
    }
    if (user?.role) {
      return `Role #${user.role}`;
    }
    return 'Standard Access';
  });
  protected readonly canAccessDashboard = computed(() =>
    this.menuService.hasRouteAccess('/dashboard'),
  );
}
