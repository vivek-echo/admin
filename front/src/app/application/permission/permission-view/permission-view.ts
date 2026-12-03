import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { MenuItem, MenuService, MenuType } from '../../../services/menu.service';
import {
  MenuPermissionService,
  RoleMenuPermissionItem,
  RolePermissionOverviewEntry,
} from '../../../services/menu-permission.service';
import { MenuTabsBar } from '../../../shared/menu-tabs-bar/menu-tabs-bar';

interface PermittedHierarchyRow {
  item: RoleMenuPermissionItem;
  depth: number;
}

interface MatrixMenuRow {
  menu: MenuItem;
  depth: number;
}

@Component({
  selector: 'app-permission-view',
  imports: [RouterLink, MenuTabsBar],
  templateUrl: './permission-view.html',
})
export class PermissionView implements OnInit {
  protected readonly permissionService = inject(MenuPermissionService);
  protected readonly menuService = inject(MenuService);

  protected readonly searchTerm = signal('');
  protected readonly selectedRoleFilter = signal<number | ''>('');
  protected readonly filterConfigured = signal<'configured' | 'unconfigured' | ''>('');
  protected readonly filterActive = signal<boolean | ''>('');
  protected readonly viewMode = signal<'role-wise' | 'matrix'>('role-wise');

  protected readonly expandedRoleIds = signal<Set<number>>(new Set());
  protected readonly pendingResetRole = signal<RolePermissionOverviewEntry | null>(null);
  protected readonly isMutating = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly statusMessage = signal<string | null>(null);

  protected readonly canAssign = computed(() =>
    this.menuService.hasRouteAccess('/application/permission/assign'),
  );

  protected readonly allRoles = computed(() => this.permissionService.overview().roles);
  protected readonly allMenus = computed(() => this.permissionService.overview().menus);

  protected readonly stats = computed(() => {
    const roles = this.allRoles();
    const menus = this.allMenus();
    return {
      totalRoles: roles.length,
      configuredRoles: roles.filter((r) => r.isConfigured).length,
      unconfiguredRoles: roles.filter((r) => !r.isConfigured).length,
      activeMenus: menus.filter((m) => m.status === 1).length,
    };
  });

  protected readonly filteredRoleEntries = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();
    const roleFilter = this.selectedRoleFilter();
    const configuredFilter = this.filterConfigured();
    const activeFilter = this.filterActive();

    return this.allRoles().filter((entry) => {
      if (roleFilter !== '' && entry.role.id !== roleFilter) {
        return false;
      }
      if (configuredFilter === 'configured' && !entry.isConfigured) {
        return false;
      }
      if (configuredFilter === 'unconfigured' && entry.isConfigured) {
        return false;
      }
      if (activeFilter !== '' && Boolean(entry.role.isActive) !== activeFilter) {
        return false;
      }
      if (term) {
        const matchesRole = entry.role.roleName.toLowerCase().includes(term);
        const matchesMenu = entry.permissions.some(
          (p) =>
            p.isPermitted &&
            (p.menuName.toLowerCase().includes(term) ||
              (p.menuRouting ?? '').toLowerCase().includes(term)),
        );
        if (!matchesRole && !matchesMenu) {
          return false;
        }
      }
      return true;
    });
  });

  protected readonly matrixMenuRows = computed<MatrixMenuRow[]>(() => {
    const menus = [...this.allMenus()].sort(
      (a, b) => a.menuOrder - b.menuOrder || a.id - b.id,
    );
    const term = this.searchTerm().trim().toLowerCase();
    const childrenByParent = new Map<number | null, MenuItem[]>();

    for (const menu of menus) {
      const key = menu.parentId ?? null;
      const list = childrenByParent.get(key) ?? [];
      list.push(menu);
      childrenByParent.set(key, list);
    }

    const rows: MatrixMenuRow[] = [];
    const visited = new Set<number>();

    const walk = (parentId: number | null, depth: number): void => {
      const children = childrenByParent.get(parentId) ?? [];
      for (const child of children) {
        if (visited.has(child.id)) {
          continue;
        }
        visited.add(child.id);
        const matchesTerm =
          !term ||
          child.menuName.toLowerCase().includes(term) ||
          (child.menuRouting ?? '').toLowerCase().includes(term);
        if (matchesTerm) {
          rows.push({ menu: child, depth: term ? 0 : depth });
        }
        walk(child.id, depth + 1);
      }
    };

    walk(null, 0);

    for (const menu of menus) {
      if (!visited.has(menu.id)) {
        rows.push({ menu, depth: 0 });
      }
    }

    return rows;
  });

  ngOnInit(): void {
    this.refreshOverview();
  }

  protected refreshOverview(): void {
    this.errorMessage.set(null);
    this.permissionService.loadOverview().subscribe({
      next: (res) => {
        const entries = res.data?.roles ?? [];
        if (this.expandedRoleIds().size === 0 && entries.length > 0) {
          const firstConfigured = entries.find((e) => e.isConfigured && e.summary.totalPermitted > 0);
          const target = firstConfigured ?? entries[0];
          this.expandedRoleIds.set(new Set([target.role.id]));
        }
      },
      error: (err: HttpErrorResponse) => {
        this.errorMessage.set(
          this.extractErrorMessage(err, 'Failed to load role menu permissions.'),
        );
      },
    });
  }

  protected setConfiguredFilterCard(value: 'configured' | 'unconfigured' | ''): void {
    this.filterConfigured.set(value);
  }

  protected setRoleFilter(raw: string): void {
    const parsed = Number(raw);
    this.selectedRoleFilter.set(Number.isInteger(parsed) && parsed > 0 ? parsed : '');
  }

  protected setActiveFilter(raw: string): void {
    if (raw === 'true') {
      this.filterActive.set(true);
    } else if (raw === 'false') {
      this.filterActive.set(false);
    } else {
      this.filterActive.set('');
    }
  }

  protected clearFilters(): void {
    this.searchTerm.set('');
    this.selectedRoleFilter.set('');
    this.filterConfigured.set('');
    this.filterActive.set('');
  }

  protected toggleRoleExpanded(roleId: number): void {
    this.expandedRoleIds.update((current) => {
      const next = new Set(current);
      if (next.has(roleId)) {
        next.delete(roleId);
      } else {
        next.add(roleId);
      }
      return next;
    });
  }

  protected isRoleExpanded(roleId: number): boolean {
    return this.expandedRoleIds().has(roleId);
  }

  protected getPermittedHierarchy(entry: RolePermissionOverviewEntry): PermittedHierarchyRow[] {
    const permitted = entry.permissions
      .filter((p) => p.isPermitted)
      .sort((a, b) => a.menuOrder - b.menuOrder || a.menuId - b.menuId);

    const childrenByParent = new Map<number | null, RoleMenuPermissionItem[]>();
    const permittedIds = new Set(permitted.map((p) => p.menuId));

    for (const item of permitted) {
      const parentKey = item.parentId && permittedIds.has(item.parentId) ? item.parentId : null;
      const list = childrenByParent.get(parentKey) ?? [];
      list.push(item);
      childrenByParent.set(parentKey, list);
    }

    const rows: PermittedHierarchyRow[] = [];
    const visited = new Set<number>();

    const walk = (parentId: number | null, depth: number): void => {
      for (const child of childrenByParent.get(parentId) ?? []) {
        if (visited.has(child.menuId)) {
          continue;
        }
        visited.add(child.menuId);
        rows.push({ item: child, depth });
        walk(child.menuId, depth + 1);
      }
    };

    walk(null, 0);

    for (const item of permitted) {
      if (!visited.has(item.menuId)) {
        rows.push({ item, depth: 0 });
      }
    }

    return rows;
  }

  protected isMenuPermittedForRole(entry: RolePermissionOverviewEntry, menuId: number): boolean {
    return entry.permissions.some((p) => p.menuId === menuId && p.isPermitted);
  }

  protected openResetConfirm(entry: RolePermissionOverviewEntry): void {
    this.pendingResetRole.set(entry);
  }

  protected cancelReset(): void {
    this.pendingResetRole.set(null);
  }

  protected confirmReset(): void {
    const target = this.pendingResetRole();
    if (!target || this.isMutating()) {
      return;
    }

    this.errorMessage.set(null);
    this.statusMessage.set(null);
    this.isMutating.set(true);

    this.permissionService
      .resetRolePermissions(target.role.id)
      .pipe(finalize(() => this.isMutating.set(false)))
      .subscribe({
        next: (res) => {
          this.pendingResetRole.set(null);
          this.statusMessage.set(res.message || 'Role permissions cleared successfully.');
          this.refreshOverview();
        },
        error: (err: HttpErrorResponse) => {
          this.pendingResetRole.set(null);
          this.errorMessage.set(
            this.extractErrorMessage(err, 'Failed to clear role permissions.'),
          );
        },
      });
  }

  protected revokeMenu(roleId: number, item: RoleMenuPermissionItem): void {
    if (this.isMutating()) {
      return;
    }

    this.errorMessage.set(null);
    this.statusMessage.set(null);
    this.isMutating.set(true);

    this.permissionService
      .revokeMenuPermission(roleId, item.menuId)
      .pipe(finalize(() => this.isMutating.set(false)))
      .subscribe({
        next: (res) => {
          this.statusMessage.set(res.message || `Revoked "${item.menuName}" permission.`);
          this.refreshOverview();
        },
        error: (err: HttpErrorResponse) => {
          this.errorMessage.set(
            this.extractErrorMessage(err, 'Failed to revoke menu permission.'),
          );
        },
      });
  }

  protected typeOption(menuType: MenuType) {
    return this.menuService.getTypeOption(menuType);
  }

  protected iconClass(icon?: string | null): string {
    return this.menuService.normalizeIconClass(icon, 'mdi mdi-circle-small');
  }

  private extractErrorMessage(err: HttpErrorResponse, fallback: string): string {
    if (typeof err.error === 'object' && err.error !== null && 'message' in err.error) {
      return String((err.error as { message: unknown }).message);
    }
    return fallback;
  }
}
