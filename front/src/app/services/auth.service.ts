import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import type { MenuTreeNode } from './menu.service';

export interface AuthUser {
  id: string;
  code?: string | null;
  userType?: number | null;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  role?: number | null;
  roleName?: string | null;
  profileImg?: string | null;
  thumbnailImg?: string | null;
}

export interface LoginPayload {
  username: string;
  password: string;
}

export interface LoginResponse {
  status: string | boolean;
  message: string;
  data?: AuthUser;
  token?: string;
  menus?: MenuTreeNode[];
}

export interface LogoutResponse {
  status: string | boolean;
  message: string;
}

const TOKEN_KEY = 'auth_token';
const USER_KEY = 'auth_user';
const MENUS_KEY = 'auth_menus';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);

  private readonly _token = signal<string | null>(null);
  private readonly _user = signal<AuthUser | null>(null);
  private readonly _menus = signal<MenuTreeNode[] | null>(null);

  readonly token = this._token.asReadonly();
  readonly user = this._user.asReadonly();
  readonly menus = this._menus.asReadonly();
  readonly isAuthenticated = computed(() => Boolean(this._token()));

  constructor() {
    this.restoreSession();
  }

  login(payload: LoginPayload, keepSignedIn = true): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${environment.apiUrl}/auth/login`, payload).pipe(
      tap((res) => {
        if (res.token && res.data) {
          this.saveSession(res.token, res.data, keepSignedIn, res.menus);
        }
      }),
    );
  }

  logout(notifyServer = true): void {
    const currentToken = this._token();
    this.clearSessionState();

    if (notifyServer && currentToken && isPlatformBrowser(this.platformId)) {
      this.http
        .post<LogoutResponse>(
          `${environment.apiUrl}/auth/logout`,
          {},
          {
            headers: {
              Authorization: `Bearer ${currentToken}`,
            },
          },
        )
        .subscribe({ error: () => {} });
    }

    this.router.navigate(['/login']);
  }

  private clearSessionState(): void {
    this._token.set(null);
    this._user.set(null);
    this._menus.set(null);
    if (isPlatformBrowser(this.platformId)) {
      this.getStorage('local')?.removeItem(TOKEN_KEY);
      this.getStorage('local')?.removeItem(USER_KEY);
      this.getStorage('local')?.removeItem(MENUS_KEY);
      this.getStorage('session')?.removeItem(TOKEN_KEY);
      this.getStorage('session')?.removeItem(USER_KEY);
      this.getStorage('session')?.removeItem(MENUS_KEY);
    }
  }

  updateStoredMenus(menus: MenuTreeNode[]): void {
    this._menus.set(menus);
    if (!isPlatformBrowser(this.platformId) || !this.isAuthenticated()) {
      return;
    }
    const local = this.getStorage('local');
    local?.setItem(MENUS_KEY, JSON.stringify(menus));
  }

  private saveSession(
    token: string,
    user: AuthUser,
    persistent: boolean,
    menus?: MenuTreeNode[],
  ): void {
    this._token.set(token);
    this._user.set(user);
    this._menus.set(Array.isArray(menus) ? menus : null);

    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const local = this.getStorage('local');
    const session = this.getStorage('session');
    const primary = persistent ? local : session;
    const secondary = persistent ? session : local;
    secondary?.removeItem(TOKEN_KEY);
    secondary?.removeItem(USER_KEY);
    secondary?.removeItem(MENUS_KEY);
    primary?.setItem(TOKEN_KEY, token);
    primary?.setItem(USER_KEY, JSON.stringify(user));

    if (Array.isArray(menus)) {
      local?.setItem(MENUS_KEY, JSON.stringify(menus));
    } else {
      local?.removeItem(MENUS_KEY);
      session?.removeItem(MENUS_KEY);
    }
  }

  private restoreSession(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const local = this.getStorage('local');
    const session = this.getStorage('session');
    const token = local?.getItem(TOKEN_KEY) ?? session?.getItem(TOKEN_KEY);
    const rawUser = local?.getItem(USER_KEY) ?? session?.getItem(USER_KEY);
    const rawMenus = local?.getItem(MENUS_KEY) ?? session?.getItem(MENUS_KEY);
    if (!token) {
      return;
    }
    this._token.set(token);
    if (rawUser) {
      try {
        this._user.set(JSON.parse(rawUser) as AuthUser);
      } catch {
        this._user.set(null);
      }
    }
    if (rawMenus) {
      try {
        const parsedMenus = JSON.parse(rawMenus);
        this._menus.set(Array.isArray(parsedMenus) ? (parsedMenus as MenuTreeNode[]) : null);
      } catch {
        this._menus.set(null);
      }
    }
  }

  private getStorage(kind: 'local' | 'session'): Storage | null {
    try {
      const storage = kind === 'local' ? globalThis.localStorage : globalThis.sessionStorage;
      return typeof storage?.getItem === 'function' ? storage : null;
    } catch {
      return null;
    }
  }
}
