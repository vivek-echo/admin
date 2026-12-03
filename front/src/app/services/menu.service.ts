import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, PLATFORM_ID, computed, effect, inject, signal } from '@angular/core';
import { Observable, finalize, shareReplay, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

export type MenuType = 1 | 2 | 3 | 4;

export interface MenuParentRef {
  id: number;
  menuName: string;
  menuType: MenuType;
  menuRouting?: string | null;
}

export interface MenuItem {
  id: number;
  menuType: MenuType;
  parentId: number | null;
  menuName: string;
  menuRouting: string | null;
  menuIcon: string | null;
  menuOrder: number;
  status: number;
  deletedFlag?: number;
  created_at?: string;
  updated_at?: string;
  parent?: MenuParentRef | null;
}

export interface MenuTreeNode extends MenuItem {
  subMenus: MenuTreeNode[];
  tabs: MenuTreeNode[];
  takeActions: MenuTreeNode[];
}

export interface SaveMenuPayload {
  menuType: MenuType;
  parentId: number | null;
  menuName: string;
  menuRouting: string | null;
  menuIcon: string | null;
  menuOrder: number;
  status: number;
}

export interface ApiResponse<T> {
  status: string;
  message?: string;
  data: T;
}

export interface RouteMenuContext {
  matchedNode: MenuTreeNode | null;
  ownerMenu: MenuTreeNode | null;
  parentMainMenu: MenuTreeNode | null;
  activeTab: MenuTreeNode | null;
  tabs: MenuTreeNode[];
  takeActions: MenuTreeNode[];
  subMenus: MenuTreeNode[];
}

export interface MenuTypeOption {
  value: MenuType;
  label: string;
  shortLabel: string;
  badgeClass: string;
  description: string;
}

export const MENU_TYPE_OPTIONS: ReadonlyArray<MenuTypeOption> = [
  {
    value: 1,
    label: '1 -> Main Menu',
    shortLabel: 'Main Menu',
    badgeClass: 'badge-gradient-primary',
    description: 'Top-level sidebar navigation item or expandable parent group.',
  },
  {
    value: 2,
    label: '2 -> Sub-Menu',
    shortLabel: 'Sub-Menu',
    badgeClass: 'badge-gradient-info',
    description: 'Nested child item inside a Main Menu in the sidebar.',
  },
  {
    value: 3,
    label: '3 -> Tabs',
    shortLabel: 'Tabs',
    badgeClass: 'badge-gradient-success',
    description: 'Page tab displayed under a Main Menu or Sub-Menu.',
  },
  {
    value: 4,
    label: '4 -> Take-Action',
    shortLabel: 'Take-Action',
    badgeClass: 'badge-gradient-warning',
    description: 'Action control attached to a Menu, Sub-Menu, or Tab.',
  },
];

export const COMMON_MDI_ICONS: ReadonlyArray<{ label: string; iconClass: string }> = [
  { label: 'Home', iconClass: 'mdi mdi-home' },
  { label: 'Dashboard', iconClass: 'mdi mdi-view-dashboard' },
  { label: 'Welcome', iconClass: 'mdi mdi-hand-wave' },
  { label: 'Menu', iconClass: 'mdi mdi-menu' },
  { label: 'Apps', iconClass: 'mdi mdi-apps' },
  { label: 'Layers', iconClass: 'mdi mdi-layers' },
  { label: 'Plus Circle', iconClass: 'mdi mdi-plus-circle-outline' },
  { label: 'Plus Box', iconClass: 'mdi mdi-plus-box-outline' },
  { label: 'Plus', iconClass: 'mdi mdi-plus' },
  { label: 'List', iconClass: 'mdi mdi-format-list-bulleted' },
  { label: 'View List', iconClass: 'mdi mdi-view-list' },
  { label: 'Table Eye', iconClass: 'mdi mdi-table-eye' },
  { label: 'Clipboard', iconClass: 'mdi mdi-clipboard-list' },
  { label: 'Edit', iconClass: 'mdi mdi-pencil' },
  { label: 'Delete', iconClass: 'mdi mdi-delete' },
  { label: 'Eye / View', iconClass: 'mdi mdi-eye' },
  { label: 'Tab', iconClass: 'mdi mdi-tab' },
  { label: 'Take Action', iconClass: 'mdi mdi-flash' },
  { label: 'Check Circle', iconClass: 'mdi mdi-check-circle' },
  { label: 'Toggle Switch', iconClass: 'mdi mdi-toggle-switch' },
  { label: 'Settings', iconClass: 'mdi mdi-cog' },
  { label: 'Wrench', iconClass: 'mdi mdi-wrench' },
  { label: 'Users', iconClass: 'mdi mdi-account-group' },
  { label: 'Account Settings', iconClass: 'mdi mdi-account-cog' },
  { label: 'Shield Account', iconClass: 'mdi mdi-shield-account' },
  { label: 'Shield Key', iconClass: 'mdi mdi-shield-key' },
  { label: 'Account Key', iconClass: 'mdi mdi-account-key' },
  { label: 'Shield Check', iconClass: 'mdi mdi-shield-check' },
  { label: 'Lock', iconClass: 'mdi mdi-lock' },
  { label: 'Products', iconClass: 'mdi mdi-package-variant' },
  { label: 'Cart', iconClass: 'mdi mdi-cart' },
  { label: 'Store', iconClass: 'mdi mdi-store' },
  { label: 'Delivery', iconClass: 'mdi mdi-truck-delivery' },
  { label: 'Payments', iconClass: 'mdi mdi-cash-multiple' },
  { label: 'Bar Chart', iconClass: 'mdi mdi-chart-bar' },
  { label: 'Line Chart', iconClass: 'mdi mdi-chart-line' },
  { label: 'Document', iconClass: 'mdi mdi-file-document' },
  { label: 'Folder', iconClass: 'mdi mdi-folder' },
  { label: 'Database', iconClass: 'mdi mdi-database' },
  { label: 'Tag', iconClass: 'mdi mdi-tag' },
  { label: 'Notifications', iconClass: 'mdi mdi-bell' },
  { label: 'Email', iconClass: 'mdi mdi-email' },
  { label: 'Calendar', iconClass: 'mdi mdi-calendar' },
  { label: 'Search', iconClass: 'mdi mdi-magnify' },
  { label: 'Refresh', iconClass: 'mdi mdi-refresh' },
  { label: 'Download', iconClass: 'mdi mdi-download' },
  { label: 'Upload', iconClass: 'mdi mdi-upload' },
  { label: 'Export', iconClass: 'mdi mdi-export' },
  { label: 'Star', iconClass: 'mdi mdi-star' },
  { label: 'Bookmark', iconClass: 'mdi mdi-bookmark' },
];

@Injectable({ providedIn: 'root' })
export class MenuService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly platformId = inject(PLATFORM_ID);

  private readonly baseUrl = `${environment.apiUrl}/menu`;

  private readonly _sidebarTree = signal<MenuTreeNode[]>([]);
  private readonly _menus = signal<MenuItem[]>([]);
  private readonly _loadingTree = signal(false);
  private readonly _loadingList = signal(false);
  private readonly _treeLoaded = signal(false);
  private inFlightTree$: Observable<ApiResponse<MenuTreeNode[]>> | null = null;

  readonly sidebarTree = computed(() =>
    this._treeLoaded() ? this._sidebarTree() : (this.authService.menus() ?? this._sidebarTree()),
  );
  readonly menus = this._menus.asReadonly();
  readonly loadingTree = this._loadingTree.asReadonly();
  readonly loadingList = this._loadingList.asReadonly();
  readonly treeLoaded = computed(
    () =>
      this.authService.isAuthenticated() &&
      (this._treeLoaded() || Array.isArray(this.authService.menus())),
  );

  readonly mainMenus = computed(() =>
    this._menus()
      .filter((m) => m.menuType === 1)
      .sort((a, b) => a.menuOrder - b.menuOrder || a.id - b.id),
  );

  constructor() {
    effect(() => {
      if (!this.authService.isAuthenticated()) {
        this._sidebarTree.set([]);
        this._menus.set([]);
        this._treeLoaded.set(false);
        this.inFlightTree$ = null;
      }
    });
  }

  ensureLoaded(): void {
    if (!isPlatformBrowser(this.platformId) || !this.authService.isAuthenticated()) {
      return;
    }
    if (this.treeLoaded() || this._loadingTree()) {
      return;
    }
    this.loadMenuTree().subscribe({ error: () => {} });
  }

  loadMenuTree(): Observable<ApiResponse<MenuTreeNode[]>> {
    if (this.inFlightTree$) {
      return this.inFlightTree$;
    }

    this._loadingTree.set(true);
    this.inFlightTree$ = this.http.get<ApiResponse<MenuTreeNode[]>>(`${this.baseUrl}/tree`).pipe(
      tap({
        next: (res) => {
          const tree = res.data ?? [];
          this._sidebarTree.set(tree);
          this._treeLoaded.set(true);
          this._loadingTree.set(false);
          this.authService.updateStoredMenus(tree);
        },
        error: () => {
          this._loadingTree.set(false);
        },
      }),
      finalize(() => {
        this.inFlightTree$ = null;
      }),
      shareReplay(1),
    );

    return this.inFlightTree$;
  }

  loadMenus(filters?: {
    menuType?: MenuType | '';
    parentId?: number | '';
    status?: 0 | 1 | '';
    search?: string;
  }): Observable<ApiResponse<MenuItem[]>> {
    let params = new HttpParams();
    if (filters?.menuType) {
      params = params.set('menuType', String(filters.menuType));
    }
    if (filters?.parentId) {
      params = params.set('parentId', String(filters.parentId));
    }
    if (filters?.status === 0 || filters?.status === 1) {
      params = params.set('status', String(filters.status));
    }
    if (filters?.search?.trim()) {
      params = params.set('search', filters.search.trim());
    }

    this._loadingList.set(true);
    return this.http.get<ApiResponse<MenuItem[]>>(`${this.baseUrl}/list`, { params }).pipe(
      tap({
        next: (res) => {
          this._menus.set(res.data ?? []);
          this._loadingList.set(false);
        },
        error: () => {
          this._loadingList.set(false);
        },
      }),
    );
  }

  getMenuById(id: number): Observable<ApiResponse<MenuItem>> {
    return this.http.get<ApiResponse<MenuItem>>(`${this.baseUrl}/${id}`);
  }

  createMenu(payload: SaveMenuPayload): Observable<ApiResponse<MenuItem>> {
    return this.http.post<ApiResponse<MenuItem>>(`${this.baseUrl}/create`, payload).pipe(
      tap((res) => {
        if (res.data) {
          this._menus.update((list) =>
            [...list, res.data].sort((a, b) => a.menuOrder - b.menuOrder || a.id - b.id),
          );
        }
        this.loadMenuTree().subscribe({ error: () => {} });
      }),
    );
  }

  updateMenu(id: number, payload: SaveMenuPayload): Observable<ApiResponse<MenuItem>> {
    return this.http.put<ApiResponse<MenuItem>>(`${this.baseUrl}/update/${id}`, payload).pipe(
      tap((res) => {
        if (res.data) {
          this._menus.update((list) =>
            list
              .map((item) => (item.id === id ? res.data : item))
              .sort((a, b) => a.menuOrder - b.menuOrder || a.id - b.id),
          );
        }
        this.loadMenuTree().subscribe({ error: () => {} });
      }),
    );
  }

  toggleMenuStatus(id: number, status?: 0 | 1): Observable<ApiResponse<MenuItem>> {
    return this.http
      .patch<ApiResponse<MenuItem>>(`${this.baseUrl}/status/${id}`, status !== undefined ? { status } : {})
      .pipe(
        tap((res) => {
          if (res.data) {
            this._menus.update((list) =>
              list.map((item) =>
                item.id === id ? { ...item, status: res.data.status } : item,
              ),
            );
          }
          this.loadMenuTree().subscribe({ error: () => {} });
        }),
      );
  }

  deleteMenu(id: number): Observable<ApiResponse<{ deletedIds: number[] }>> {
    return this.http
      .delete<ApiResponse<{ deletedIds: number[] }>>(`${this.baseUrl}/delete/${id}`)
      .pipe(
        tap((res) => {
          const deletedSet = new Set(res.data?.deletedIds ?? [id]);
          this._menus.update((list) => list.filter((item) => !deletedSet.has(item.id)));
          this.loadMenuTree().subscribe({ error: () => {} });
        }),
      );
  }

  getParentOptions(menuType: MenuType, excludeId?: number | null): MenuItem[] {
    const allowedParentTypes: Record<MenuType, MenuType[]> = {
      1: [],
      2: [1],
      3: [1, 2],
      4: [1, 2, 3],
    };
    const allowed = allowedParentTypes[menuType];
    if (allowed.length === 0) {
      return [];
    }

    return this._menus()
      .filter((item) => allowed.includes(item.menuType) && item.id !== excludeId)
      .sort((a, b) => a.menuType - b.menuType || a.menuOrder - b.menuOrder || a.id - b.id);
  }

  getNextOrder(menuType: MenuType, parentId: number | null): number {
    const siblings = this._menus().filter(
      (item) => item.menuType === menuType && (item.parentId ?? null) === (parentId ?? null),
    );
    if (siblings.length === 0) {
      return 1;
    }
    const maxOrder = Math.max(...siblings.map((item) => item.menuOrder || 0));
    return maxOrder + 1;
  }

  getTypeOption(menuType: MenuType): MenuTypeOption {
    return MENU_TYPE_OPTIONS.find((opt) => opt.value === menuType) ?? MENU_TYPE_OPTIONS[0];
  }

  getHierarchyLabel(item: MenuItem): string {
    const all = this._menus();
    const map = new Map(all.map((m) => [m.id, m]));
    const names: string[] = [];
    let currentParentId = item.parentId;
    const visited = new Set<number>();

    while (currentParentId && !visited.has(currentParentId)) {
      visited.add(currentParentId);
      const parent = map.get(currentParentId);
      if (!parent) {
        break;
      }
      names.unshift(parent.menuName);
      currentParentId = parent.parentId;
    }

    if (names.length === 0 && item.parent?.menuName) {
      names.push(item.parent.menuName);
    }

    return names.join(' > ');
  }

  normalizeIconClass(icon?: string | null, fallback = 'mdi mdi-circle-small'): string {
    const trimmed = typeof icon === 'string' ? icon.trim() : '';
    if (!trimmed) {
      return fallback;
    }
    if (trimmed.startsWith('mdi-')) {
      return `mdi ${trimmed}`;
    }
    if (trimmed.startsWith('fa-')) {
      return `fa ${trimmed}`;
    }
    return trimmed;
  }

  normalizeRoutePath(route?: string | null): string {
    if (typeof route !== 'string') {
      return '';
    }
    const withoutQueryOrHash = route.trim().split(/[?#]/)[0].trim();
    if (!withoutQueryOrHash) {
      return '';
    }
    const cleaned = withoutQueryOrHash.replace(/^\/+|\/+$/g, '');
    return cleaned ? `/${cleaned}` : '/';
  }

  isNavigableRoute(route?: string | null): boolean {
    const trimmed = typeof route === 'string' ? route.trim() : '';
    return trimmed.startsWith('/');
  }

  resolveRouteContext(currentUrl: string): RouteMenuContext {
    const targetPath = this.normalizeRoutePath(currentUrl);
    const tree = this.sidebarTree();

    const empty: RouteMenuContext = {
      matchedNode: null,
      ownerMenu: null,
      parentMainMenu: null,
      activeTab: null,
      tabs: [],
      takeActions: [],
      subMenus: [],
    };

    if (!targetPath || tree.length === 0) {
      return empty;
    }

    for (const main of tree) {
      for (const sub of main.subMenus) {
        if (this.normalizeRoutePath(sub.menuRouting) === targetPath) {
          const tabs = sub.tabs.length > 0 ? sub.tabs : main.tabs;
          const matchingTab =
            tabs.find((t) => this.normalizeRoutePath(t.menuRouting) === targetPath) ?? null;
          const takeActions = this.mergeUniqueNodes(
            sub.takeActions,
            matchingTab?.takeActions ?? [],
          );
          return {
            matchedNode: sub,
            ownerMenu: sub,
            parentMainMenu: main,
            activeTab: matchingTab,
            tabs,
            takeActions,
            subMenus: [],
          };
        }

        const subTabMatch = sub.tabs.find(
          (t) => this.normalizeRoutePath(t.menuRouting) === targetPath,
        );
        if (subTabMatch) {
          return {
            matchedNode: subTabMatch,
            ownerMenu: sub,
            parentMainMenu: main,
            activeTab: subTabMatch,
            tabs: sub.tabs,
            takeActions: this.mergeUniqueNodes(sub.takeActions, subTabMatch.takeActions),
            subMenus: [],
          };
        }
      }

      if (this.normalizeRoutePath(main.menuRouting) === targetPath) {
        return {
          matchedNode: main,
          ownerMenu: main,
          parentMainMenu: null,
          activeTab: main.tabs[0] ?? null,
          tabs: main.tabs,
          takeActions: main.takeActions,
          subMenus: main.subMenus,
        };
      }

      const mainTabMatch = main.tabs.find(
        (t) => this.normalizeRoutePath(t.menuRouting) === targetPath,
      );
      if (mainTabMatch) {
        return {
          matchedNode: mainTabMatch,
          ownerMenu: main,
          parentMainMenu: null,
          activeTab: mainTabMatch,
          tabs: main.tabs,
          takeActions: this.mergeUniqueNodes(main.takeActions, mainTabMatch.takeActions),
          subMenus: main.subMenus,
        };
      }
    }

    // Fallback for parameterized child routes like /application/menu/edit/12 or /application/permission/assign/2
    const paramAlias = this.resolveParameterizedFallbackPath(targetPath);
    if (paramAlias && paramAlias !== targetPath) {
      return this.resolveRouteContext(paramAlias);
    }

    return empty;
  }

  hasRouteAccess(targetUrl: string): boolean {
    const user = this.authService.user();
    if (!user?.role || !this.treeLoaded()) {
      return true;
    }

    const targetPath = this.normalizeRoutePath(targetUrl);
    if (
      !targetPath ||
      targetPath === '/application/welcome' ||
      targetPath === '/application/unauthorized'
    ) {
      return true;
    }

    if (targetPath.startsWith('/application/menu/edit/')) {
      return (
        this.hasDirectMenuRoute('/application/menu/view') ||
        this.hasDirectMenuRoute('/application/menu/add') ||
        this.hasDirectMenuRoute('/application/menu')
      );
    }
    if (targetPath.startsWith('/application/role/edit/')) {
      return (
        this.hasDirectMenuRoute('/application/role/view') ||
        this.hasDirectMenuRoute('/application/role/add') ||
        this.hasDirectMenuRoute('/application/role')
      );
    }
    if (targetPath.startsWith('/application/permission/assign/')) {
      return (
        this.hasDirectMenuRoute('/application/permission/assign') ||
        this.hasDirectMenuRoute('/application/permission')
      );
    }

    if (this.hasDirectMenuRoute(targetPath)) {
      return true;
    }

    const knownModulePrefixes = [
      '/dashboard',
      '/application/menu',
      '/application/role',
      '/application/permission',
    ];
    const isKnownRoute = knownModulePrefixes.some(
      (prefix) => targetPath === prefix || targetPath.startsWith(`${prefix}/`),
    );

    if (!isKnownRoute && this.hasDirectMenuRoute('/application/menu/add')) {
      return true;
    }

    return false;
  }

  getFirstPermittedRoute(): string | null {
    for (const main of this.sidebarTree()) {
      for (const sub of main.subMenus) {
        if (this.isNavigableRoute(sub.menuRouting)) {
          return this.normalizeRoutePath(sub.menuRouting);
        }
        for (const tab of sub.tabs) {
          if (this.isNavigableRoute(tab.menuRouting)) {
            return this.normalizeRoutePath(tab.menuRouting);
          }
        }
      }
      if (main.tabs.length > 0) {
        const firstNavTab = main.tabs.find((t) => this.isNavigableRoute(t.menuRouting));
        if (firstNavTab) {
          return this.normalizeRoutePath(firstNavTab.menuRouting);
        }
      }
      if (this.isNavigableRoute(main.menuRouting)) {
        return this.normalizeRoutePath(main.menuRouting);
      }
    }
    return null;
  }

  private hasDirectMenuRoute(targetPath: string): boolean {
    return this.findNodeByRoute(targetPath) !== null;
  }

  private findNodeByRoute(targetPath: string): MenuTreeNode | null {
    if (!targetPath) {
      return null;
    }
    for (const main of this.sidebarTree()) {
      for (const sub of main.subMenus) {
        if (this.normalizeRoutePath(sub.menuRouting) === targetPath) {
          return sub;
        }
        for (const tab of sub.tabs) {
          if (this.normalizeRoutePath(tab.menuRouting) === targetPath) {
            return tab;
          }
          const tabAction = tab.takeActions.find(
            (a) => this.normalizeRoutePath(a.menuRouting) === targetPath,
          );
          if (tabAction) {
            return tabAction;
          }
        }
        const subAction = sub.takeActions.find(
          (a) => this.normalizeRoutePath(a.menuRouting) === targetPath,
        );
        if (subAction) {
          return subAction;
        }
      }

      for (const tab of main.tabs) {
        if (this.normalizeRoutePath(tab.menuRouting) === targetPath) {
          return tab;
        }
        const tabAction = tab.takeActions.find(
          (a) => this.normalizeRoutePath(a.menuRouting) === targetPath,
        );
        if (tabAction) {
          return tabAction;
        }
      }

      if (this.normalizeRoutePath(main.menuRouting) === targetPath) {
        return main;
      }

      const mainAction = main.takeActions.find(
        (a) => this.normalizeRoutePath(a.menuRouting) === targetPath,
      );
      if (mainAction) {
        return mainAction;
      }
    }
    return null;
  }

  private resolveParameterizedFallbackPath(targetPath: string): string | null {
    if (targetPath.startsWith('/application/menu/edit/')) {
      return '/application/menu/view';
    }
    if (targetPath.startsWith('/application/role/edit/')) {
      return '/application/role/view';
    }
    if (targetPath.startsWith('/application/permission/assign/')) {
      return '/application/permission/assign';
    }
    return null;
  }

  private mergeUniqueNodes(...lists: MenuTreeNode[][]): MenuTreeNode[] {
    const seen = new Set<number>();
    const result: MenuTreeNode[] = [];
    for (const list of lists) {
      for (const node of list) {
        if (!seen.has(node.id)) {
          seen.add(node.id);
          result.push(node);
        }
      }
    }
    return result.sort((a, b) => a.menuOrder - b.menuOrder || a.id - b.id);
  }
}
