import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { MenuService } from '../../../services/menu.service';
import { RoleItem, RoleService } from '../../../services/role.service';
import { MenuTabsBar } from '../../../shared/menu-tabs-bar/menu-tabs-bar';

@Component({
  selector: 'app-role-view',
  imports: [DatePipe, RouterLink, MenuTabsBar],
  templateUrl: './role-view.html',
})
export class RoleView implements OnInit {
  protected readonly roleService = inject(RoleService);
  protected readonly menuService = inject(MenuService);

  protected readonly canAdd = computed(() =>
    this.menuService.hasRouteAccess('/application/role/add'),
  );
  protected readonly canManagePermissions = computed(() =>
    this.menuService.hasRouteAccess('/application/permission/assign'),
  );

  protected readonly searchTerm = signal('');
  protected readonly filterStatus = signal<boolean | ''>('');

  protected readonly errorMessage = signal<string | null>(null);
  protected readonly statusMessage = signal<string | null>(null);
  protected readonly pendingDelete = signal<RoleItem | null>(null);
  protected readonly isMutating = signal(false);

  protected readonly stats = computed(() => {
    const all = this.roleService.roles();
    return {
      total: all.length,
      active: all.filter((r) => r.isActive).length,
      inactive: all.filter((r) => !r.isActive).length,
    };
  });

  protected readonly filteredRoles = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();
    const statusFilter = this.filterStatus();

    return this.roleService
      .roles()
      .filter((item) => {
        if (statusFilter !== '' && item.isActive !== statusFilter) {
          return false;
        }
        if (term && !item.roleName.toLowerCase().includes(term)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.id - b.id);
  });

  ngOnInit(): void {
    this.refreshRoles();
  }

  protected refreshRoles(): void {
    this.errorMessage.set(null);
    this.roleService.loadRoles().subscribe({
      error: (err: HttpErrorResponse) => {
        this.errorMessage.set(this.extractErrorMessage(err, 'Failed to load roles.'));
      },
    });
  }

  protected setStatusFilterCard(status: boolean | ''): void {
    this.filterStatus.set(status);
  }

  protected setStatusFilter(raw: string): void {
    if (raw === 'true') {
      this.filterStatus.set(true);
    } else if (raw === 'false') {
      this.filterStatus.set(false);
    } else {
      this.filterStatus.set('');
    }
  }

  protected clearFilters(): void {
    this.searchTerm.set('');
    this.filterStatus.set('');
  }

  protected toggleStatus(item: RoleItem): void {
    if (this.isMutating()) {
      return;
    }
    this.errorMessage.set(null);
    this.statusMessage.set(null);
    this.isMutating.set(true);
    const nextIsActive = !item.isActive;

    this.roleService
      .toggleRoleStatus(item.id, nextIsActive)
      .pipe(finalize(() => this.isMutating.set(false)))
      .subscribe({
        next: (res) => {
          this.statusMessage.set(res.message || 'Role status updated successfully.');
        },
        error: (err: HttpErrorResponse) => {
          this.errorMessage.set(this.extractErrorMessage(err, 'Failed to update role status.'));
        },
      });
  }

  protected openDeleteConfirm(item: RoleItem): void {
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

    this.roleService
      .deleteRole(target.id)
      .pipe(finalize(() => this.isMutating.set(false)))
      .subscribe({
        next: (res) => {
          this.pendingDelete.set(null);
          this.statusMessage.set(res.message || 'Role deleted successfully.');
        },
        error: (err: HttpErrorResponse) => {
          this.pendingDelete.set(null);
          this.errorMessage.set(this.extractErrorMessage(err, 'Failed to delete role.'));
        },
      });
  }

  private extractErrorMessage(err: HttpErrorResponse, fallback: string): string {
    if (typeof err.error === 'object' && err.error !== null && 'message' in err.error) {
      return String((err.error as { message: unknown }).message);
    }
    return fallback;
  }
}
