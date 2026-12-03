import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import {
  MENU_TYPE_OPTIONS,
  MenuService,
  MenuType,
} from '../../../services/menu.service';
import {
  MenuPermissionService,
  RoleMenuPermissionItem,
} from '../../../services/menu-permission.service';
import { RoleService } from '../../../services/role.service';
import { MenuTabsBar } from '../../../shared/menu-tabs-bar/menu-tabs-bar';

interface PermissionTreeRow {
  item: RoleMenuPermissionItem;
  depth: number;
  hasChildren: boolean;
}

@Component({
  selector: 'app-permission-assign',
  imports: [RouterLink, MenuTabsBar],
  templateUrl: './permission-assign.html',
})
export class PermissionAssign implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly roleService = inject(RoleService);
  protected readonly menuService = inject(MenuService);
  protected readonly permissionService = inject(MenuPermissionService);

  protected readonly menuTypeOptions = MENU_TYPE_OPTIONS;

  protected readonly selectedRoleId = signal<number | null>(null);
  protected readonly copySourceRoleId = signal<number | null>(null);
  protected readonly draftPermissions = signal<RoleMenuPermissionItem[]>([]);
  protected readonly savedSnapshot = signal<string>('[]');
  protected readonly isRoleConfigured = signal(false);

  protected readonly searchTerm = signal('');
  protected readonly filterType = signal<MenuType | ''>('');
  protected readonly collapsedIds = signal<Set<number>>(new Set());

  protected readonly isSaving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly statusMessage = signal<string | null>(null);

  protected readonly selectedRole = computed(() => {
    const id = this.selectedRoleId();
    if (!id) {
      return null;
    }
    return this.roleService.roles().find((r) => r.id === id) ?? null;
  });

  protected readonly copySourceRoles = computed(() => {
    const currentId = this.selectedRoleId();
    return this.roleService.roles().filter((r) => r.id !== currentId);
  });

  protected readonly hasUnsavedChanges = computed(() => {
    return this.serializePermittedIds(this.draftPermissions()) !== this.savedSnapshot();
  });

  protected readonly stats = computed(() => {
    const items = this.draftPermissions();
    return {
      totalMenus: items.length,
      permittedCount: items.filter((m) => m.isPermitted).length,
      mainMenus: items.filter((m) => m.isPermitted && m.menuType === 1).length,
      subMenus: items.filter((m) => m.isPermitted && m.menuType === 2).length,
      tabs: items.filter((m) => m.isPermitted && m.menuType === 3).length,
      takeActions: items.filter((m) => m.isPermitted && m.menuType === 4).length,
    };
  });

  private readonly childrenMap = computed(() => {
    const sorted = [...this.draftPermissions()].sort(
      (a, b) => a.menuOrder - b.menuOrder || a.menuId - b.menuId,
    );
    const map = new Map<number | null, RoleMenuPermissionItem[]>();
    for (const item of sorted) {
      const key = item.parentId ?? null;
      const group = map.get(key) ?? [];
      group.push(item);
      map.set(key, group);
    }
    return map;
  });

  protected readonly visibleRows = computed<PermissionTreeRow[]>(() => {
    const items = this.draftPermissions();
    const map = this.childrenMap();
    const term = this.searchTerm().trim().toLowerCase();
    const typeFilter = this.filterType();
    const collapsed = this.collapsedIds();
    const hasFilter = term !== '' || typeFilter !== '';

    const matchingIds = new Set<number>();
    if (hasFilter) {
      for (const item of items) {
        if (typeFilter !== '' && item.menuType !== typeFilter) {
          continue;
        }
        if (term) {
          const text = `${item.menuName} ${item.menuRouting ?? ''}`.toLowerCase();
          if (!text.includes(term)) {
            continue;
          }
        }
        matchingIds.add(item.menuId);
      }
    }

    const rows: PermissionTreeRow[] = [];
    const visited = new Set<number>();

    const walk = (parentId: number | null, depth: number): void => {
      const children = map.get(parentId) ?? [];
      for (const child of children) {
        if (visited.has(child.menuId)) {
          continue;
        }
        visited.add(child.menuId);
        const childList = map.get(child.menuId) ?? [];
        const hasChildren = childList.length > 0;

        if (!hasFilter || matchingIds.has(child.menuId)) {
          rows.push({ item: child, depth: hasFilter ? 0 : depth, hasChildren });
        }

        if (hasFilter || !collapsed.has(child.menuId)) {
          walk(child.menuId, depth + 1);
        }
      }
    };

    walk(null, 0);

    for (const item of items) {
      if (!visited.has(item.menuId) && (!hasFilter || matchingIds.has(item.menuId))) {
        rows.push({
          item,
          depth: 0,
          hasChildren: (map.get(item.menuId) ?? []).length > 0,
        });
      }
    }

    return rows;
  });

  protected readonly allMenusChecked = computed(() => {
    const items = this.draftPermissions();
    return items.length > 0 && items.every((item) => item.isPermitted);
  });

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const paramRoleId = Number(params.get('roleId'));
      const queryRoleId = Number(this.route.snapshot.queryParamMap.get('roleId'));
      const initialRoleId =
        Number.isInteger(paramRoleId) && paramRoleId > 0
          ? paramRoleId
          : Number.isInteger(queryRoleId) && queryRoleId > 0
            ? queryRoleId
            : null;

      if (this.roleService.roles().length === 0) {
        this.loadRolesAndSelect(initialRoleId);
      } else if (initialRoleId && this.roleService.roles().some((r) => r.id === initialRoleId)) {
        this.selectRole(initialRoleId);
      } else {
        this.clearRoleSelection();
      }
    });
  }

  protected onRoleSelectChange(rawValue: string): void {
    const parsed = Number(rawValue);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      this.clearRoleSelection();
      return;
    }
    this.selectRole(parsed);
  }

  protected onCopySourceChange(rawValue: string): void {
    const parsed = Number(rawValue);
    this.copySourceRoleId.set(Number.isInteger(parsed) && parsed > 0 ? parsed : null);
  }

  protected copyFromSelectedRole(): void {
    const sourceId = this.copySourceRoleId();
    const targetId = this.selectedRoleId();
    if (!sourceId || !targetId || this.isSaving()) {
      return;
    }

    this.errorMessage.set(null);
    this.statusMessage.set(null);
    this.isSaving.set(true);

    this.permissionService
      .copyRolePermissions(sourceId, targetId)
      .pipe(finalize(() => this.isSaving.set(false)))
      .subscribe({
        next: (res) => {
          this.applyLoadedDetail(res.data);
          this.statusMessage.set(res.message || 'Permissions copied successfully.');
          this.copySourceRoleId.set(null);
        },
        error: (err: HttpErrorResponse) => {
          this.errorMessage.set(
            this.extractErrorMessage(err, 'Failed to copy role permissions.'),
          );
        },
      });
  }

  protected toggleCollapse(menuId: number): void {
    this.collapsedIds.update((current) => {
      const next = new Set(current);
      if (next.has(menuId)) {
        next.delete(menuId);
      } else {
        next.add(menuId);
      }
      return next;
    });
  }

  protected isCollapsed(menuId: number): boolean {
    return this.collapsedIds().has(menuId);
  }

  protected expandAll(): void {
    this.collapsedIds.set(new Set());
  }

  protected collapseAll(): void {
    const parentIds = new Set<number>();
    for (const [parentId, children] of this.childrenMap().entries()) {
      if (parentId !== null && children.length > 0) {
        parentIds.add(parentId);
      }
    }
    this.collapsedIds.set(parentIds);
  }

  protected setTypeFilterFromSelect(raw: string): void {
    const parsed = Number(raw);
    if (parsed === 1 || parsed === 2 || parsed === 3 || parsed === 4) {
      this.filterType.set(parsed);
      return;
    }
    this.filterType.set('');
  }

  protected toggleMenuPermission(menuId: number, checked: boolean): void {
    const items = this.draftPermissions();
    const byId = new Map(items.map((item) => [item.menuId, { ...item }]));
    const target = byId.get(menuId);
    if (!target) {
      return;
    }

    target.isPermitted = checked;
    if (checked) {
      this.enableAncestors(target, byId);
    } else {
      for (const descId of this.collectDescendantIds(menuId, items)) {
        const desc = byId.get(descId);
        if (desc) {
          desc.isPermitted = false;
        }
      }
    }

    this.draftPermissions.set(items.map((item) => byId.get(item.menuId) ?? item));
  }

  protected isBranchChecked(row: PermissionTreeRow): boolean {
    const items = this.draftPermissions();
    const byId = new Map(items.map((item) => [item.menuId, item]));
    const branchIds = [row.item.menuId, ...this.collectDescendantIds(row.item.menuId, items)];
    return branchIds.every((id) => byId.get(id)?.isPermitted === true);
  }

  protected toggleBranch(row: PermissionTreeRow, checked: boolean): void {
    const items = this.draftPermissions();
    const byId = new Map(items.map((item) => [item.menuId, { ...item }]));
    const branchIds = [row.item.menuId, ...this.collectDescendantIds(row.item.menuId, items)];

    for (const id of branchIds) {
      const entry = byId.get(id);
      if (entry) {
        entry.isPermitted = checked;
      }
    }

    if (checked) {
      const target = byId.get(row.item.menuId);
      if (target) {
        this.enableAncestors(target, byId);
      }
    }

    this.draftPermissions.set(items.map((item) => byId.get(item.menuId) ?? item));
  }

  protected setAllPermitted(checked: boolean): void {
    this.draftPermissions.update((items) =>
      items.map((item) => ({ ...item, isPermitted: checked })),
    );
  }

  protected savePermissions(): void {
    const roleId = this.selectedRoleId();
    if (!roleId || this.isSaving()) {
      return;
    }

    this.errorMessage.set(null);
    this.statusMessage.set(null);
    this.isSaving.set(true);

    const permittedMenuIds = this.draftPermissions()
      .filter((item) => item.isPermitted)
      .map((item) => item.menuId);

    this.permissionService
      .saveRolePermissions(roleId, permittedMenuIds)
      .pipe(finalize(() => this.isSaving.set(false)))
      .subscribe({
        next: (res) => {
          this.applyLoadedDetail(res.data);
          this.statusMessage.set(res.message || 'Menu permissions saved successfully.');
        },
        error: (err: HttpErrorResponse) => {
          this.errorMessage.set(
            this.extractErrorMessage(err, 'Failed to save menu permissions.'),
          );
        },
      });
  }

  protected resetDraft(): void {
    const roleId = this.selectedRoleId();
    if (!roleId) {
      return;
    }
    this.errorMessage.set(null);
    this.statusMessage.set(null);
    this.loadRolePermissions(roleId);
  }

  protected typeOption(menuType: MenuType) {
    return this.menuService.getTypeOption(menuType);
  }

  protected iconClass(icon?: string | null): string {
    return this.menuService.normalizeIconClass(icon, 'mdi mdi-circle-small');
  }

  private loadRolesAndSelect(preferredRoleId: number | null): void {
    this.errorMessage.set(null);
    this.roleService.loadRoles().subscribe({
      next: () => {
        if (preferredRoleId && this.roleService.roles().some((r) => r.id === preferredRoleId)) {
          this.selectRole(preferredRoleId);
          return;
        }
        this.clearRoleSelection();
      },
      error: (err: HttpErrorResponse) => {
        this.errorMessage.set(this.extractErrorMessage(err, 'Failed to load roles.'));
      },
    });
  }

  private clearRoleSelection(): void {
    this.selectedRoleId.set(null);
    this.copySourceRoleId.set(null);
    this.isRoleConfigured.set(false);
    this.draftPermissions.set([]);
    this.savedSnapshot.set('[]');
    this.errorMessage.set(null);
    this.statusMessage.set(null);
  }

  private selectRole(roleId: number): void {
    this.selectedRoleId.set(roleId);
    this.copySourceRoleId.set(null);
    this.errorMessage.set(null);
    this.statusMessage.set(null);
    this.loadRolePermissions(roleId);
  }

  private loadRolePermissions(roleId: number): void {
    this.permissionService.getPermissionsByRole(roleId).subscribe({
      next: (res) => {
        this.applyLoadedDetail(res.data);
      },
      error: (err: HttpErrorResponse) => {
        this.draftPermissions.set([]);
        this.savedSnapshot.set('[]');
        this.errorMessage.set(
          this.extractErrorMessage(err, 'Failed to load permissions for the selected role.'),
        );
      },
    });
  }

  private applyLoadedDetail(
    detail: { isConfigured: boolean; menus: RoleMenuPermissionItem[] } | undefined,
  ): void {
    const menus = (detail?.menus ?? []).map((item) => ({ ...item }));
    this.isRoleConfigured.set(Boolean(detail?.isConfigured));
    this.draftPermissions.set(menus);
    this.savedSnapshot.set(this.serializePermittedIds(menus));
  }

  private enableAncestors(
    item: RoleMenuPermissionItem,
    byId: Map<number, RoleMenuPermissionItem>,
  ): void {
    const visited = new Set<number>([item.menuId]);
    let currentParentId = item.parentId;
    while (currentParentId !== null && currentParentId !== undefined) {
      if (visited.has(currentParentId)) {
        break;
      }
      visited.add(currentParentId);
      const parent = byId.get(currentParentId);
      if (!parent) {
        break;
      }
      parent.isPermitted = true;
      currentParentId = parent.parentId;
    }
  }

  private collectDescendantIds(parentId: number, items: RoleMenuPermissionItem[]): number[] {
    const descendants: number[] = [];
    const queue = [parentId];
    const seen = new Set<number>([parentId]);

    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const item of items) {
        if (item.parentId === current && !seen.has(item.menuId)) {
          seen.add(item.menuId);
          descendants.push(item.menuId);
          queue.push(item.menuId);
        }
      }
    }

    return descendants;
  }

  private serializePermittedIds(items: RoleMenuPermissionItem[]): string {
    return JSON.stringify(
      items
        .filter((m) => m.isPermitted)
        .map((m) => m.menuId)
        .sort((a, b) => a - b),
    );
  }

  private extractErrorMessage(err: HttpErrorResponse, fallback: string): string {
    if (typeof err.error === 'object' && err.error !== null && 'message' in err.error) {
      return String((err.error as { message: unknown }).message);
    }
    return fallback;
  }
}
