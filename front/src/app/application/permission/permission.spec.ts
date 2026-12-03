import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { authInterceptor } from '../../interceptors/auth.interceptor';
import { Sidebar } from '../../layout/sidebar/sidebar';
import { AuthService } from '../../services/auth.service';
import { MenuService, MenuTreeNode } from '../../services/menu.service';
import {
  MenuPermissionService,
  RolePermissionOverviewData,
} from '../../services/menu-permission.service';
import { RoleItem } from '../../services/role.service';
import { RoleView } from '../role/role-view/role-view';
import { PermissionAssign } from './permission-assign/permission-assign';
import { PermissionView } from './permission-view/permission-view';

const SAMPLE_ROLES: RoleItem[] = [
  { id: 1, roleName: 'Admin', isActive: true },
  { id: 2, roleName: 'Manager', isActive: true },
];

const SAMPLE_ROLE_MENUS = [
  {
    menuId: 1,
    menuType: 1 as const,
    parentId: null,
    menuName: 'Dashboard',
    menuRouting: '/dashboard',
    menuIcon: 'mdi mdi-home',
    menuOrder: 1,
    status: 1,
    isPermitted: true,
  },
  {
    menuId: 2,
    menuType: 1 as const,
    parentId: null,
    menuName: 'Role Management',
    menuRouting: '/application/role',
    menuIcon: 'mdi mdi-shield-account',
    menuOrder: 2,
    status: 1,
    isPermitted: false,
  },
  {
    menuId: 3,
    menuType: 3 as const,
    parentId: 2,
    menuName: 'View Roles',
    menuRouting: '/application/role/view',
    menuIcon: 'mdi mdi-view-list',
    menuOrder: 1,
    status: 1,
    isPermitted: false,
  },
  {
    menuId: 4,
    menuType: 4 as const,
    parentId: 3,
    menuName: 'Export Roles',
    menuRouting: 'export',
    menuIcon: 'mdi mdi-export',
    menuOrder: 1,
    status: 1,
    isPermitted: false,
  },
];

const MANAGER_TREE: MenuTreeNode[] = [
  {
    id: 1,
    menuType: 1,
    parentId: null,
    menuName: 'Dashboard',
    menuRouting: '/dashboard',
    menuIcon: 'mdi mdi-home',
    menuOrder: 1,
    status: 1,
    subMenus: [],
    tabs: [],
    takeActions: [],
  },
  {
    id: 2,
    menuType: 1,
    parentId: null,
    menuName: 'Role Management',
    menuRouting: '/application/role',
    menuIcon: 'mdi mdi-shield-account',
    menuOrder: 2,
    status: 1,
    subMenus: [],
    tabs: [
      {
        id: 3,
        menuType: 3,
        parentId: 2,
        menuName: 'Add Role',
        menuRouting: '/application/role/add',
        menuIcon: 'mdi mdi-plus-box-outline',
        menuOrder: 1,
        status: 1,
        subMenus: [],
        tabs: [],
        takeActions: [],
      },
    ],
    takeActions: [],
  },
];

describe('Role-Wise Menu Permission & View Feature', () => {
  let httpTesting: HttpTestingController;
  let authService: AuthService;
  let menuService: MenuService;
  let permissionService: MenuPermissionService;
  let router: Router;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PermissionAssign, PermissionView, Sidebar, RoleView],
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
    menuService = TestBed.inject(MenuService);
    permissionService = TestBed.inject(MenuPermissionService);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function signIn(roleId: number | null = 1, roleName: string | null = 'Admin'): void {
    authService.login({ username: 'user', password: 'secret' }).subscribe();
    const loginReq = httpTesting.expectOne('http://localhost:8080/auth/login');
    loginReq.flush({
      status: 'success',
      message: 'Login successful',
      token: 'jwt-test-token',
      data: {
        id: 'enc-1',
        name: 'Test User',
        email: 'user@example.com',
        role: roleId,
        roleName,
      },
    });
  }

  it('should require selecting a role first, keep select synced, auto-permit ancestors, and save menuIds', async () => {
    signIn(1, 'Admin');
    const fixture = TestBed.createComponent(PermissionAssign);
    fixture.detectChanges();

    httpTesting.expectOne('http://localhost:8080/role/list').flush({
      status: 'success',
      data: SAMPLE_ROLES,
    });

    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const roleSelect = el.querySelector('#roleSelector') as HTMLSelectElement;
    expect(roleSelect.value).toBe('');
    expect(el.textContent).toContain('Select a Role First');
    expect(el.querySelectorAll('tbody tr').length).toBe(0);
    expect(el.textContent).not.toContain('Configured');
    httpTesting.expectNone('http://localhost:8080/menu-permission/role/1');

    // Select Role #1 (Admin)
    roleSelect.value = '1';
    roleSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    httpTesting.expectOne('http://localhost:8080/menu-permission/role/1').flush({
      status: 'success',
      data: {
        role: SAMPLE_ROLES[0],
        isConfigured: true,
        permittedMenuIds: [1],
        menus: SAMPLE_ROLE_MENUS,
        summary: {
          totalMenus: 4,
          totalPermitted: 1,
          mainMenus: 1,
          subMenus: 0,
          tabs: 0,
          takeActions: 0,
        },
      },
    });

    await fixture.whenStable();
    fixture.detectChanges();

    expect(roleSelect.value).toBe('1');
    expect(el.querySelectorAll('tbody tr').length).toBe(4);
    expect(el.textContent).not.toContain('canView');

    // Permit child tab "View Roles" -> should auto-permit parent "Role Management"
    const permitViewRoles = el.querySelector(
      'input[aria-label="Permit View Roles"]',
    ) as HTMLInputElement;
    permitViewRoles.click();
    fixture.detectChanges();

    const permitRoleMgmt = el.querySelector(
      'input[aria-label="Permit Role Management"]',
    ) as HTMLInputElement;
    expect(permitRoleMgmt.checked).toBe(true);

    // Save permissions
    const saveBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Save Permissions'),
    ) as HTMLButtonElement;
    saveBtn.click();

    const saveReq = httpTesting.expectOne('http://localhost:8080/menu-permission/role/1');
    expect(saveReq.request.method).toBe('PUT');
    expect(saveReq.request.body).toEqual({ menuIds: [1, 2, 3] });

    saveReq.flush({
      status: 'success',
      message: 'Permissions updated for role "Admin"',
      data: {
        role: SAMPLE_ROLES[0],
        isConfigured: true,
        permittedMenuIds: [1, 2, 3],
        menus: SAMPLE_ROLE_MENUS.map((m) => ({ ...m, isPermitted: m.menuId <= 3 })),
        summary: {
          totalMenus: 4,
          totalPermitted: 3,
          mainMenus: 2,
          subMenus: 0,
          tabs: 1,
          takeActions: 0,
        },
      },
    });

    // Updating the current user's role refreshes sidebar menu tree
    httpTesting.expectOne('http://localhost:8080/menu/tree').flush({
      status: 'success',
      data: MANAGER_TREE,
    });

    fixture.detectChanges();
    expect(el.textContent).toContain('Permissions updated for role "Admin"');

    // Clearing the role selection returns to the "Select a Role First" state
    roleSelect.value = '';
    roleSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(el.textContent).toContain('Select a Role First');
    expect(el.querySelectorAll('tbody tr').length).toBe(0);
  });

  it('should uncheck child menus when parent menu is unchecked', async () => {
    signIn(2, 'Manager');
    const fixture = TestBed.createComponent(PermissionAssign);
    fixture.detectChanges();

    httpTesting.expectOne('http://localhost:8080/role/list').flush({
      status: 'success',
      data: SAMPLE_ROLES,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const roleSelect = el.querySelector('#roleSelector') as HTMLSelectElement;
    roleSelect.value = '1';
    roleSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    httpTesting.expectOne('http://localhost:8080/menu-permission/role/1').flush({
      status: 'success',
      data: {
        role: SAMPLE_ROLES[0],
        isConfigured: true,
        permittedMenuIds: [1, 2, 3, 4],
        menus: SAMPLE_ROLE_MENUS.map((m) => ({ ...m, isPermitted: true })),
        summary: {
          totalMenus: 4,
          totalPermitted: 4,
          mainMenus: 2,
          subMenus: 0,
          tabs: 1,
          takeActions: 1,
        },
      },
    });

    await fixture.whenStable();
    fixture.detectChanges();

    const permitRoleMgmt = el.querySelector(
      'input[aria-label="Permit Role Management"]',
    ) as HTMLInputElement;
    permitRoleMgmt.click();
    fixture.detectChanges();

    const permitViewRoles = el.querySelector(
      'input[aria-label="Permit View Roles"]',
    ) as HTMLInputElement;
    const permitExport = el.querySelector(
      'input[aria-label="Permit Export Roles"]',
    ) as HTMLInputElement;
    expect(permitViewRoles.checked).toBe(false);
    expect(permitExport.checked).toBe(false);
  });

  it('should pre-select the role and sync #roleSelector when navigated with :roleId route param', async () => {
    signIn(null, null);
    menuService['_treeLoaded'].set(true);

    const harness = await RouterTestingHarness.create('/application/permission/assign/2');

    httpTesting.expectOne('http://localhost:8080/role/list').flush({
      status: 'success',
      data: SAMPLE_ROLES,
    });

    httpTesting.expectOne('http://localhost:8080/menu-permission/role/2').flush({
      status: 'success',
      data: {
        role: SAMPLE_ROLES[1],
        isConfigured: false,
        permittedMenuIds: [],
        menus: SAMPLE_ROLE_MENUS.map((m) => ({ ...m, isPermitted: false })),
        summary: {
          totalMenus: 4,
          totalPermitted: 0,
          mainMenus: 0,
          subMenus: 0,
          tabs: 0,
          takeActions: 0,
        },
      },
    });

    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();

    const el = harness.routeNativeElement as HTMLElement;
    const roleSelect = el.querySelector('#roleSelector') as HTMLSelectElement;
    expect(roleSelect.value).toBe('2');
    expect(el.textContent).toContain('Not Configured Yet');
  });

  it('should render role-wise view and matrix view with only permitted menus and support revoking', async () => {
    signIn(1, 'Admin');
    const overviewData: RolePermissionOverviewData = {
      menus: SAMPLE_ROLE_MENUS.map((m) => ({
        id: m.menuId,
        menuType: m.menuType,
        parentId: m.parentId,
        menuName: m.menuName,
        menuRouting: m.menuRouting,
        menuIcon: m.menuIcon,
        menuOrder: m.menuOrder,
        status: m.status,
      })),
      roles: [
        {
          role: SAMPLE_ROLES[0],
          isConfigured: true,
          summary: {
            totalMenus: 4,
            totalPermitted: 2,
            mainMenus: 2,
            subMenus: 0,
            tabs: 0,
            takeActions: 0,
          },
          permissions: SAMPLE_ROLE_MENUS.map((m) => ({ ...m, isPermitted: m.menuId <= 2 })),
        },
        {
          role: SAMPLE_ROLES[1],
          isConfigured: false,
          summary: {
            totalMenus: 4,
            totalPermitted: 0,
            mainMenus: 0,
            subMenus: 0,
            tabs: 0,
            takeActions: 0,
          },
          permissions: SAMPLE_ROLE_MENUS.map((m) => ({ ...m, isPermitted: false })),
        },
      ],
    };

    const fixture = TestBed.createComponent(PermissionView);
    fixture.detectChanges();

    httpTesting.expectOne('http://localhost:8080/menu-permission/overview').flush({
      status: 'success',
      data: overviewData,
    });

    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Admin');
    expect(el.textContent).toContain('Manager');
    expect(el.textContent).toContain('Configured');
    expect(el.textContent).toContain('Not Configured');
    expect(el.textContent).toContain('Permitted');

    // Switch to Matrix view
    const matrixBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Matrix'),
    ) as HTMLButtonElement;
    matrixBtn.click();
    fixture.detectChanges();

    expect(el.querySelector('table.table-bordered')).toBeTruthy();
    expect(el.textContent).toContain('Export Roles');

    // Switch back to Role-Wise and revoke a single menu
    const roleWiseBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Role-Wise'),
    ) as HTMLButtonElement;
    roleWiseBtn.click();
    fixture.detectChanges();

    const revokeBtn = el.querySelector('button[title="Revoke menu permission"]') as HTMLButtonElement;
    revokeBtn.click();

    const revokeReq = httpTesting.expectOne('http://localhost:8080/menu-permission/revoke/1/1');
    expect(revokeReq.request.method).toBe('DELETE');
    revokeReq.flush({
      status: 'success',
      message: 'Menu permission revoked successfully',
      data: { roleId: 1, revokedMenuIds: [1] },
    });

    httpTesting.expectOne('http://localhost:8080/menu/tree').flush({
      status: 'success',
      data: [],
    });
    httpTesting.expectOne('http://localhost:8080/menu-permission/overview').flush({
      status: 'success',
      data: overviewData,
    });
  });

  it('should enforce role-wise menu permissions in route guard and sidebar links', async () => {
    signIn(2, 'Manager');
    menuService['_sidebarTree'].set(MANAGER_TREE);
    menuService['_treeLoaded'].set(true);

    // Dashboard is permitted
    await router.navigateByUrl('/dashboard');
    expect(router.url).toBe('/dashboard');

    // Role View is NOT in MANAGER_TREE -> redirected to /application/unauthorized
    await router.navigateByUrl('/application/role/view');
    expect(router.url).toContain('/application/unauthorized');

    // Welcome is a static page accessible to all authenticated roles
    await router.navigateByUrl('/application/welcome');
    expect(router.url).toBe('/application/welcome');

    // Sidebar renders static Welcome at top above dynamic menus and resolves Role Management link
    const sidebarFixture = TestBed.createComponent(Sidebar);
    sidebarFixture.detectChanges();
    const sidebarEl = sidebarFixture.nativeElement as HTMLElement;
    expect(sidebarEl.textContent).toContain('Manager');
    const topNavLinks = Array.from(sidebarEl.querySelectorAll('ul.nav > li.nav-item > a.nav-link'));
    expect(topNavLinks[1]?.textContent).toContain('Welcome');
    expect(topNavLinks[1]?.getAttribute('href')).toBe('/application/welcome');
    const roleMgmtLink = Array.from(sidebarEl.querySelectorAll('a.nav-link')).find((a) =>
      a.textContent?.includes('Role Management'),
    ) as HTMLAnchorElement;
    expect(roleMgmtLink.getAttribute('href')).toBe('/application/role/add');

    // If user only has /application/role/view (and NOT /application/role/add), Add Role button is hidden
    menuService['_sidebarTree'].set([
      {
        id: 2,
        menuType: 1,
        parentId: null,
        menuName: 'Role Management',
        menuRouting: '/application/role',
        menuIcon: 'mdi mdi-shield-account',
        menuOrder: 2,
        status: 1,
        subMenus: [],
        tabs: [
          {
            id: 3,
            menuType: 3,
            parentId: 2,
            menuName: 'View Roles',
            menuRouting: '/application/role/view',
            menuIcon: 'mdi mdi-view-list',
            menuOrder: 1,
            status: 1,
            subMenus: [],
            tabs: [],
            takeActions: [],
          },
        ],
        takeActions: [],
      },
    ]);

    const roleViewFixture = TestBed.createComponent(RoleView);
    roleViewFixture.detectChanges();
    httpTesting.expectOne('http://localhost:8080/role/list').flush({
      status: 'success',
      data: SAMPLE_ROLES,
    });
    await roleViewFixture.whenStable();
    roleViewFixture.detectChanges();

    const rvEl = roleViewFixture.nativeElement as HTMLElement;
    expect(rvEl.querySelector('a[href="/application/role/add"]')).toBeNull();
    expect(permissionService).toBeTruthy();
  });

  it('should store login menus in localStorage and avoid /menu/tree calls on page loads', async () => {
    const store = new Map<string, string>();
    const originalDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value),
        removeItem: (key: string) => store.delete(key),
      },
    });

    try {
      authService.login({ username: 'manager', password: 'secret' }).subscribe();
      const loginReq = httpTesting.expectOne('http://localhost:8080/auth/login');
      loginReq.flush({
        status: 'success',
        message: 'Login successful',
        token: 'jwt-test-token',
        data: {
          id: 'enc-2',
          name: 'Manager User',
          email: 'manager@example.com',
          role: 2,
          roleName: 'Manager',
        },
        menus: MANAGER_TREE,
      });

      expect(menuService.treeLoaded()).toBe(true);
      expect(menuService.sidebarTree().length).toBe(2);
      expect(store.get('auth_menus')).toBe(JSON.stringify(MANAGER_TREE));

      // Navigating across guarded routes and rendering Sidebar fires ZERO /menu/tree calls
      await router.navigateByUrl('/dashboard');
      expect(router.url).toBe('/dashboard');

      const sidebarFixture = TestBed.createComponent(Sidebar);
      sidebarFixture.detectChanges();
      await sidebarFixture.whenStable();
      httpTesting.expectNone('http://localhost:8080/menu/tree');
      expect((sidebarFixture.nativeElement as HTMLElement).textContent).toContain('Dashboard');

      authService.logout();
      const logoutReq = httpTesting.expectOne('http://localhost:8080/auth/logout');
      expect(logoutReq.request.method).toBe('POST');
      expect(logoutReq.request.headers.get('Authorization')).toBe('Bearer jwt-test-token');
      logoutReq.flush({ status: 'success', message: 'Logout successful' });
      expect(store.has('auth_menus')).toBe(false);
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(globalThis, 'localStorage', originalDescriptor);
      }
    }
  });

  it('should deduplicate concurrent fallback /menu/tree requests if menus were not cached', async () => {
    signIn(2, 'Manager');
    expect(menuService.treeLoaded()).toBe(false);

    // Concurrent ensureLoaded + loadMenuTree calls emit only ONE HTTP GET /menu/tree
    menuService.ensureLoaded();
    menuService.loadMenuTree().subscribe();

    const treeReq = httpTesting.expectOne('http://localhost:8080/menu/tree');
    treeReq.flush({ status: 'success', data: MANAGER_TREE });

    expect(menuService.treeLoaded()).toBe(true);
    expect(authService.menus()).toEqual(MANAGER_TREE);
    authService.logout();
    const logoutReq = httpTesting.expectOne('http://localhost:8080/auth/logout');
    expect(logoutReq.request.method).toBe('POST');
    logoutReq.flush({ status: 'success', message: 'Logout successful' });
  });
});
