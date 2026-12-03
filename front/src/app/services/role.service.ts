import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, effect, inject, signal } from '@angular/core';
import { map, Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import { ApiResponse } from './menu.service';

export interface RoleItem {
  id: number;
  roleName: string;
  isActive: boolean;
  deletedFlag?: number;
  created_at?: string;
  updated_at?: string;
}

export interface SaveRolePayload {
  roleName: string;
  isActive: boolean;
}

@Injectable({ providedIn: 'root' })
export class RoleService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);

  private readonly baseUrl = `${environment.apiUrl}/role`;

  private readonly _roles = signal<RoleItem[]>([]);
  private readonly _loadingList = signal(false);

  readonly roles = this._roles.asReadonly();
  readonly loadingList = this._loadingList.asReadonly();

  constructor() {
    effect(() => {
      if (!this.authService.isAuthenticated()) {
        this._roles.set([]);
      }
    });
  }

  loadRoles(filters?: {
    isActive?: boolean | '';
    search?: string;
  }): Observable<ApiResponse<RoleItem[]>> {
    let params = new HttpParams();
    if (filters?.isActive === true || filters?.isActive === false) {
      params = params.set('isActive', String(filters.isActive));
    }
    if (filters?.search?.trim()) {
      params = params.set('search', filters.search.trim());
    }

    this._loadingList.set(true);
    return this.http.get<ApiResponse<RoleItem[]>>(`${this.baseUrl}/list`, { params }).pipe(
      map((res) => ({
        ...res,
        data: (res.data ?? []).map((item) => this.normalizeRole(item)),
      })),
      tap({
        next: (res) => {
          this._roles.set(res.data);
          this._loadingList.set(false);
        },
        error: () => {
          this._loadingList.set(false);
        },
      }),
    );
  }

  getRoleById(id: number): Observable<ApiResponse<RoleItem>> {
    return this.http.get<ApiResponse<RoleItem>>(`${this.baseUrl}/${id}`).pipe(
      map((res) => ({
        ...res,
        data: res.data ? this.normalizeRole(res.data) : res.data,
      })),
    );
  }

  createRole(payload: SaveRolePayload): Observable<ApiResponse<RoleItem>> {
    return this.http.post<ApiResponse<RoleItem>>(`${this.baseUrl}/create`, payload).pipe(
      map((res) => ({
        ...res,
        data: res.data ? this.normalizeRole(res.data) : res.data,
      })),
      tap((res) => {
        if (res.data) {
          this._roles.update((list) => [...list, res.data].sort((a, b) => a.id - b.id));
        }
      }),
    );
  }

  updateRole(id: number, payload: SaveRolePayload): Observable<ApiResponse<RoleItem>> {
    return this.http.put<ApiResponse<RoleItem>>(`${this.baseUrl}/update/${id}`, payload).pipe(
      map((res) => ({
        ...res,
        data: res.data ? this.normalizeRole(res.data) : res.data,
      })),
      tap((res) => {
        if (res.data) {
          this._roles.update((list) =>
            list.map((item) => (item.id === id ? res.data : item)),
          );
        }
      }),
    );
  }

  toggleRoleStatus(id: number, isActive?: boolean): Observable<ApiResponse<RoleItem>> {
    return this.http
      .patch<ApiResponse<RoleItem>>(
        `${this.baseUrl}/status/${id}`,
        isActive !== undefined ? { isActive } : {},
      )
      .pipe(
        map((res) => ({
          ...res,
          data: res.data ? this.normalizeRole(res.data) : res.data,
        })),
        tap((res) => {
          if (res.data) {
            this._roles.update((list) =>
              list.map((item) =>
                item.id === id ? { ...item, isActive: res.data.isActive } : item,
              ),
            );
          }
        }),
      );
  }

  deleteRole(id: number): Observable<ApiResponse<{ deletedId: number }>> {
    return this.http
      .delete<ApiResponse<{ deletedId: number }>>(`${this.baseUrl}/delete/${id}`)
      .pipe(
        tap(() => {
          this._roles.update((list) => list.filter((item) => item.id !== id));
        }),
      );
  }

  private normalizeRole(role: RoleItem): RoleItem {
    return {
      ...role,
      isActive: Boolean(role.isActive),
    };
  }
}
