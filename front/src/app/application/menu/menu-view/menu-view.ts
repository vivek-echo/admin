import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import {
  MENU_TYPE_OPTIONS,
  MenuItem,
  MenuService,
  MenuType,
} from '../../../services/menu.service';
import { MenuTabsBar } from '../../../shared/menu-tabs-bar/menu-tabs-bar';

interface HierarchyRow {
  item: MenuItem;
  depth: number;
}

@Component({
  selector: 'app-menu-view',
  imports: [RouterLink, MenuTabsBar],
  templateUrl: './menu-view.html',
})
export class MenuView implements OnInit {
  protected readonly menuService = inject(MenuService);
  private readonly router = inject(Router);

  protected readonly menuTypeOptions = MENU_TYPE_OPTIONS;

  protected readonly canAdd = computed(() =>
    this.menuService.hasRouteAccess('/application/menu/add'),
  );

  protected readonly searchTerm = signal('');
  protected readonly filterType = signal<MenuType | ''>('');
  protected readonly filterStatus = signal<0 | 1 | ''>('');
  protected readonly viewMode = signal<'table' | 'tree'>('table');

  protected readonly errorMessage = signal<string | null>(null);
  protected readonly statusMessage = signal<string | null>(null);
  protected readonly pendingDelete = signal<MenuItem | null>(null);
  protected readonly isMutating = signal(false);

  protected readonly stats = computed(() => {
    const all = this.menuService.menus();
    return {
      total: all.length,
      mainMenu: all.filter((m) => m.menuType === 1).length,
      subMenu: all.filter((m) => m.menuType === 2).length,
      tabs: all.filter((m) => m.menuType === 3).length,
      takeAction: all.filter((m) => m.menuType === 4).length,
    };
  });

  protected readonly filteredMenus = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();
    const typeFilter = this.filterType();
    const statusFilter = this.filterStatus();

    return this.menuService
      .menus()
      .filter((item) => {
        if (typeFilter !== '' && item.menuType !== typeFilter) {
          return false;
        }
        if (statusFilter !== '' && item.status !== statusFilter) {
          return false;
        }
        if (term) {
          const haystack = [
            item.menuName,
            item.menuRouting ?? '',
            item.menuIcon ?? '',
            this.menuService.getHierarchyLabel(item),
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(term)) {
            return false;
          }
        }
        return true;
      })
      .sort(
        (a, b) =>
          a.menuType - b.menuType || a.menuOrder - b.menuOrder || a.id - b.id,
      );
  });

  protected readonly hierarchyRows = computed<HierarchyRow[]>(() => {
    const all = [...this.menuService.menus()].sort(
      (a, b) => a.menuOrder - b.menuOrder || a.id - b.id,
    );
    const childrenByParent = new Map<number | null, MenuItem[]>();
    for (const item of all) {
      const key = item.parentId ?? null;
      const list = childrenByParent.get(key) ?? [];
      list.push(item);
      childrenByParent.set(key, list);
    }

    const visibleIds = new Set(this.filteredMenus().map((m) => m.id));
    const hasFilter =
      this.searchTerm().trim() !== '' ||
      this.filterType() !== '' ||
      this.filterStatus() !== '';

    const rows: HierarchyRow[] = [];
    const visited = new Set<number>();

    const walk = (parentId: number | null, depth: number): void => {
      const children = childrenByParent.get(parentId) ?? [];
      for (const child of children) {
        if (visited.has(child.id)) {
          continue;
        }
        visited.add(child.id);
        if (!hasFilter || visibleIds.has(child.id)) {
          rows.push({ item: child, depth });
        }
        walk(child.id, depth + 1);
      }
    };

    walk(null, 0);

    for (const item of this.filteredMenus()) {
      if (!visited.has(item.id)) {
        rows.push({ item, depth: 0 });
      }
    }

    return rows;
  });

  protected readonly pendingDeleteChildCount = computed(() => {
    const target = this.pendingDelete();
    if (!target) {
      return 0;
    }
    const all = this.menuService.menus();
    const queue = [target.id];
    const descendants = new Set<number>();

    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const item of all) {
        if (item.parentId === current && !descendants.has(item.id)) {
          descendants.add(item.id);
          queue.push(item.id);
        }
      }
    }
    return descendants.size;
  });

  ngOnInit(): void {
    this.refreshMenus();
  }

  protected refreshMenus(): void {
    this.errorMessage.set(null);
    this.menuService.loadMenus().subscribe({
      error: (err: HttpErrorResponse) => {
        this.errorMessage.set(this.extractErrorMessage(err, 'Failed to load menus.'));
      },
    });
  }

  protected setTypeFilter(type: MenuType | ''): void {
    this.filterType.set(type);
  }

  protected setTypeFilterFromSelect(raw: string): void {
    const parsed = Number(raw);
    if (parsed === 1 || parsed === 2 || parsed === 3 || parsed === 4) {
      this.filterType.set(parsed);
      return;
    }
    this.filterType.set('');
  }

  protected setStatusFilter(raw: string): void {
    if (raw === '1') {
      this.filterStatus.set(1);
    } else if (raw === '0') {
      this.filterStatus.set(0);
    } else {
      this.filterStatus.set('');
    }
  }

  protected clearFilters(): void {
    this.searchTerm.set('');
    this.filterType.set('');
    this.filterStatus.set('');
  }

  protected toggleStatus(item: MenuItem): void {
    if (this.isMutating()) {
      return;
    }
    this.errorMessage.set(null);
    this.statusMessage.set(null);
    this.isMutating.set(true);
    const nextStatus = item.status === 1 ? 0 : 1;

    this.menuService
      .toggleMenuStatus(item.id, nextStatus)
      .pipe(finalize(() => this.isMutating.set(false)))
      .subscribe({
        next: (res) => {
          this.statusMessage.set(res.message || 'Status updated successfully.');
        },
        error: (err: HttpErrorResponse) => {
          this.errorMessage.set(this.extractErrorMessage(err, 'Failed to update status.'));
        },
      });
  }

  protected openDeleteConfirm(item: MenuItem): void {
    this.pendingDelete.set(item);
  }

  protected cancelDelete(): void {
    this.pendingDelete.set(null);
  }

  protected confirmDelete(): void {
    const target = this.pendingDelete();
    if (!target || this.isMutating()) {
      return;
    }

    this.errorMessage.set(null);
    this.statusMessage.set(null);
    this.isMutating.set(true);

    this.menuService
      .deleteMenu(target.id)
      .pipe(finalize(() => this.isMutating.set(false)))
      .subscribe({
        next: (res) => {
          this.pendingDelete.set(null);
          this.statusMessage.set(res.message || 'Menu deleted successfully.');
        },
        error: (err: HttpErrorResponse) => {
          this.pendingDelete.set(null);
          this.errorMessage.set(this.extractErrorMessage(err, 'Failed to delete menu.'));
        },
      });
  }

  protected addChildFor(item: MenuItem): void {
    const suggestedChildType: MenuType =
      item.menuType === 1 ? 2 : item.menuType === 2 ? 3 : 4;
    this.router.navigate(['/application/menu/add'], {
      queryParams: {
        menuType: suggestedChildType,
        parentId: item.id,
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
