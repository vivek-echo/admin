import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import { ApiResponse, MenuItem, MenuService, MenuType } from './menu.service';
import { RoleItem } from './role.service';

export interface RoleMenuPermissionItem {
  menuId: number;
  menuType: MenuType;
  parentId: number | null;
  menuName: string;
  menuRouting: string | null;
  menuIcon: string | null;
  menuOrder: number;
  status: number;
  isPermitted: boolean;
}

export interface RolePermissionSummary {
  totalMenus: number;
  totalPermitted: number;
  mainMenus: number;
  subMenus: number;
  tabs: number;
  takeActions: number;
}

export interface RolePermissionDetail {
  role: RoleItem;
  isConfigured: boolean;
  permittedMenuIds: number[];
  menus: RoleMenuPermissionItem[];
  summary: RolePermissionSummary;
}

export interface RolePermissionOverviewEntry {
  role: RoleItem;
  isConfigured: boolean;
  summary: RolePermissionSummary;
  permissions: RoleMenuPermissionItem[];
}

export interface RolePermissionOverviewData {
  roles: RolePermissionOverviewEntry[];
  menus: MenuItem[];
}

@Injectable({ providedIn: 'root' })
export class MenuPermissionService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly menuService = inject(MenuService);

  private readonly baseUrl = `${environment.apiUrl}/menu-permission`;

  private readonly _loadingRolePermissions = signal(false);
  private readonly _loadingOverview = signal(false);
  private readonly _overview = signal<RolePermissionOverviewData>({ roles: [], menus: [] });

  readonly loadingRolePermissions = this._loadingRolePermissions.asReadonly();
  readonly loadingOverview = this._loadingOverview.asReadonly();
  readonly overview = this._overview.asReadonly();

  getPermissionsByRole(roleId: number): Observable<ApiResponse<RolePermissionDetail>> {
    this._loadingRolePermissions.set(true);
    return this.http.get<ApiResponse<RolePermissionDetail>>(`${this.baseUrl}/role/${roleId}`).pipe(
      tap({
        next: () => this._loadingRolePermissions.set(false),
        error: () => this._loadingRolePermissions.set(false),
      }),
    );
  }

  saveRolePermissions(
    roleId: number,
    menuIds: number[],
  ): Observable<ApiResponse<RolePermissionDetail>> {
    return this.http
      .put<ApiResponse<RolePermissionDetail>>(`${this.baseUrl}/role/${roleId}`, { menuIds })
      .pipe(
        tap(() => {
          this.refreshTreeIfCurrentUserRole(roleId);
        }),
      );
  }

  loadOverview(filters?: {
    roleId?: number | '';
    search?: string;
    configured?: 'configured' | 'unconfigured' | '';
    isActive?: boolean | '';
  }): Observable<ApiResponse<RolePermissionOverviewData>> {
    let params = new HttpParams();
    if (filters?.roleId) {
      params = params.set('roleId', String(filters.roleId));
    }
    if (filters?.search?.trim()) {
      params = params.set('search', filters.search.trim());
    }
    if (filters?.configured) {
      params = params.set('configured', filters.configured);
    }
    if (filters?.isActive === true || filters?.isActive === false) {
      params = params.set('isActive', String(filters.isActive));
    }

    this._loadingOverview.set(true);
    return this.http
      .get<ApiResponse<RolePermissionOverviewData>>(`${this.baseUrl}/overview`, { params })
      .pipe(
        tap({
          next: (res) => {
            this._overview.set(res.data ?? { roles: [], menus: [] });
            this._loadingOverview.set(false);
          },
          error: () => {
            this._loadingOverview.set(false);
          },
        }),
      );
  }

  copyRolePermissions(
    sourceRoleId: number,
    targetRoleId: number,
  ): Observable<ApiResponse<RolePermissionDetail>> {
    return this.http
      .post<ApiResponse<RolePermissionDetail>>(`${this.baseUrl}/copy`, {
        sourceRoleId,
        targetRoleId,
      })
      .pipe(
        tap(() => {
          this.refreshTreeIfCurrentUserRole(targetRoleId);
        }),
      );
  }

  resetRolePermissions(roleId: number): Observable<ApiResponse<{ roleId: number }>> {
    return this.http
      .delete<ApiResponse<{ roleId: number }>>(`${this.baseUrl}/role/${roleId}`)
      .pipe(
        tap(() => {
          this.refreshTreeIfCurrentUserRole(roleId);
        }),
      );
  }

  revokeMenuPermission(
    roleId: number,
    menuId: number,
  ): Observable<ApiResponse<{ roleId: number; revokedMenuIds: number[] }>> {
    return this.http
      .delete<ApiResponse<{ roleId: number; revokedMenuIds: number[] }>>(
        `${this.baseUrl}/revoke/${roleId}/${menuId}`,
      )
      .pipe(
        tap(() => {
          this.refreshTreeIfCurrentUserRole(roleId);
        }),
      );
  }

  private refreshTreeIfCurrentUserRole(roleId: number): void {
    const currentUserRole = this.authService.user()?.role;
    if (currentUserRole && Number(currentUserRole) === Number(roleId)) {
      this.menuService.loadMenuTree().subscribe({ error: () => {} });
    }
  }
}
