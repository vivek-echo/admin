import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { routes } from '../../app.routes';
import { authInterceptor } from '../../interceptors/auth.interceptor';
import { Sidebar } from '../../layout/sidebar/sidebar';
import { AuthService } from '../../services/auth.service';
import { MenuItem, MenuService, MenuTreeNode } from '../../services/menu.service';
import { MenuAdd } from './menu-add/menu-add';
import { MenuView } from './menu-view/menu-view';
import { DynamicMenuPage } from './dynamic-menu-page/dynamic-menu-page';

const SAMPLE_MENUS: MenuItem[] = [
  {
    id: 1,
    menuType: 1,
    parentId: null,
    menuName: 'Dashboard',
    menuRouting: '/dashboard',
    menuIcon: 'mdi mdi-home',
    menuOrder: 1,
    status: 1,
  },
  {
    id: 2,
    menuType: 1,
    parentId: null,
    menuName: 'Menu Management',
    menuRouting: '/application/menu',
    menuIcon: 'mdi mdi-menu',
    menuOrder: 2,
    status: 1,
  },
  {
    id: 3,
    menuType: 2,
    parentId: 2,
    menuName: 'Add Menu',
    menuRouting: '/application/menu/add',
    menuIcon: 'mdi mdi-plus-circle-outline',
    menuOrder: 1,
    status: 1,
    parent: { id: 2, menuName: 'Menu Management', menuType: 1, menuRouting: '/application/menu' },
  },
  {
    id: 4,
    menuType: 3,
    parentId: 2,
    menuName: 'View Menus',
    menuRouting: '/application/menu/view',
    menuIcon: 'mdi mdi-view-list',
    menuOrder: 2,
    status: 1,
    parent: { id: 2, menuName: 'Menu Management', menuType: 1, menuRouting: '/application/menu' },
  },
  {
    id: 5,
    menuType: 4,
    parentId: 3,
    menuName: 'Save',
    menuRouting: 'save',
    menuIcon: 'mdi mdi-content-save',
    menuOrder: 1,
    status: 1,
    parent: { id: 3, menuName: 'Add Menu', menuType: 2, menuRouting: '/application/menu/add' },
  },
];

const SAMPLE_TREE: MenuTreeNode[] = [
  {
    ...SAMPLE_MENUS[0],
    subMenus: [],
    tabs: [],
    takeActions: [],
  },
  {
    ...SAMPLE_MENUS[1],
    subMenus: [
      {
        ...SAMPLE_MENUS[2],
        subMenus: [],
        tabs: [],
        takeActions: [
          {
            ...SAMPLE_MENUS[4],
            subMenus: [],
            tabs: [],
            takeActions: [],
          },
        ],
      },
    ],
    tabs: [
      {
        ...SAMPLE_MENUS[3],
        subMenus: [],
        tabs: [],
        takeActions: [],
      },
    ],
    takeActions: [],
  },
];

describe('Dynamic Menu & Tabs Feature', () => {
  let httpTesting: HttpTestingController;
  let authService: AuthService;
  let menuService: MenuService;
  let router: Router;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MenuAdd, MenuView, Sidebar, DynamicMenuPage],
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
    menuService = TestBed.inject(MenuService);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function signIn(): void {
    authService.login({ username: 'admin', password: 'secret' }).subscribe();
    const loginReq = httpTesting.expectOne('http://localhost:8080/auth/login');
    loginReq.flush({
      status: 'success',
      message: 'Login successful',
      token: 'jwt-test-token',
      data: { id: 'enc-1', name: 'Admin', email: 'admin@example.com' },
    });
  }

  it('should render MenuAdd with all 4 menu types and dynamically show parent selector for non-main menus', async () => {
    signIn();
    const fixture = TestBed.createComponent(MenuAdd);
    fixture.detectChanges();

    const listReq = httpTesting.expectOne('http://localhost:8080/menu/list');
    expect(listReq.request.headers.get('Authorization')).toBe('Bearer jwt-test-token');
    listReq.flush({ status: 'success', data: SAMPLE_MENUS });

    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const typeSelect = el.querySelector('#menuType') as HTMLSelectElement;
    const optionTexts = Array.from(typeSelect.options).map((o) => o.textContent?.trim());
    expect(optionTexts).toEqual([
      '1 -> Main Menu',
      '2 -> Sub-Menu',
      '3 -> Tabs',
      '4 -> Take-Action',
    ]);

    expect(el.querySelector('#parentId')).toBeNull();

    typeSelect.value = '1: 2';
    // Trigger component handler via selecting Sub-Menu button
    const subMenuBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('2 -> Sub-Menu'),
    ) as HTMLButtonElement;
    subMenuBtn.click();
    fixture.detectChanges();

    const parentSelect = el.querySelector('#parentId') as HTMLSelectElement;
    expect(parentSelect).toBeTruthy();

    const parentOptions = Array.from(parentSelect.options).map((o) => o.textContent?.trim());
    expect(parentOptions.some((t) => t?.includes('[Main Menu] Dashboard'))).toBe(true);
    expect(parentOptions.some((t) => t?.includes('[Main Menu] Menu Management'))).toBe(true);
    expect(parentOptions.some((t) => t?.includes('Add Menu'))).toBe(false);
  });

  it('should submit new menu item in MenuAdd and refresh menu tree', async () => {
    signIn();
    const navigateSpy = (router.navigate = (() => Promise.resolve(true)) as typeof router.navigate);
    expect(navigateSpy).toBeDefined();

    const fixture = TestBed.createComponent(MenuAdd);
    fixture.detectChanges();

    httpTesting
      .expectOne('http://localhost:8080/menu/list')
      .flush({ status: 'success', data: SAMPLE_MENUS });

    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const nameInput = el.querySelector('#menuName') as HTMLInputElement;
    const routingInput = el.querySelector('#menuRouting') as HTMLInputElement;
    const iconInput = el.querySelector('#menuIcon') as HTMLInputElement;
    const orderInput = el.querySelector('#menuOrder') as HTMLInputElement;
    const form = el.querySelector('form') as HTMLFormElement;

    nameInput.value = 'Inventory';
    nameInput.dispatchEvent(new Event('input'));
    routingInput.value = '/application/inventory';
    routingInput.dispatchEvent(new Event('input'));
    iconInput.value = 'mdi-package-variant';
    iconInput.dispatchEvent(new Event('input'));
    orderInput.value = '4';
    orderInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    form.dispatchEvent(new Event('submit'));

    const createReq = httpTesting.expectOne('http://localhost:8080/menu/create');
    expect(createReq.request.method).toBe('POST');
    expect(createReq.request.body).toEqual({
      menuType: 1,
      parentId: null,
      menuName: 'Inventory',
      menuRouting: '/application/inventory',
      menuIcon: 'mdi-package-variant',
      menuOrder: 4,
      status: 1,
    });
    createReq.flush({
      status: 'success',
      message: 'Main Menu created successfully',
      data: {
        id: 10,
        menuType: 1,
        parentId: null,
        menuName: 'Inventory',
        menuRouting: '/application/inventory',
        menuIcon: 'mdi mdi-package-variant',
        menuOrder: 4,
        status: 1,
      },
    });

    const treeReq = httpTesting.expectOne('http://localhost:8080/menu/tree');
    treeReq.flush({ status: 'success', data: SAMPLE_TREE });
  });

  it('should display, filter, toggle status, and delete items in MenuView', async () => {
    signIn();
    const fixture = TestBed.createComponent(MenuView);
    fixture.detectChanges();

    httpTesting
      .expectOne('http://localhost:8080/menu/list')
      .flush({ status: 'success', data: SAMPLE_MENUS });

    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('tbody tr').length).toBe(5);

    const searchInput = el.querySelector(
      'input[placeholder="Search name, route, icon..."]',
    ) as HTMLInputElement;
    searchInput.value = 'Dashboard';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(el.querySelectorAll('tbody tr').length).toBe(1);
    expect(el.querySelector('tbody')?.textContent).toContain('Dashboard');

    // Clear search
    searchInput.value = '';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    // Toggle status of first row
    const statusBadgeBtn = el.querySelector(
      'tbody tr button[title="Click to toggle status"]',
    ) as HTMLButtonElement;
    statusBadgeBtn.click();

    const statusReq = httpTesting.expectOne('http://localhost:8080/menu/status/1');
    expect(statusReq.request.method).toBe('PATCH');
    statusReq.flush({
      status: 'success',
      message: 'Menu marked as Inactive',
      data: { ...SAMPLE_MENUS[0], status: 0 },
    });
    httpTesting.expectOne('http://localhost:8080/menu/tree').flush({ status: 'success', data: SAMPLE_TREE });

    fixture.detectChanges();

    // Delete first row via modal confirmation
    const deleteBtn = el.querySelector('tbody tr button[title="Delete"]') as HTMLButtonElement;
    deleteBtn.click();
    fixture.detectChanges();

    const confirmBtn = Array.from(el.querySelectorAll('.modal button')).find((b) =>
      b.textContent?.trim() === 'Delete',
    ) as HTMLButtonElement;
    confirmBtn.click();

    const deleteReq = httpTesting.expectOne('http://localhost:8080/menu/delete/1');
    expect(deleteReq.request.method).toBe('DELETE');
    deleteReq.flush({
      status: 'success',
      message: 'Menu deleted successfully',
      data: { deletedIds: [1] },
    });
    httpTesting.expectOne('http://localhost:8080/menu/tree').flush({ status: 'success', data: SAMPLE_TREE });
  });

  it('should render dynamic sidebar menus and expandable sub-menus from MenuService', async () => {
    signIn();
    const fixture = TestBed.createComponent(Sidebar);
    fixture.detectChanges();

    const treeReq = httpTesting.expectOne('http://localhost:8080/menu/tree');
    treeReq.flush({ status: 'success', data: SAMPLE_TREE });

    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Dashboard');
    expect(el.textContent).toContain('Menu Management');
    expect(el.textContent).toContain('Add Menu');
  });

  it('should resolve dynamic tabs and take-actions for a custom route', () => {
    menuService['_sidebarTree'].set([
      {
        id: 20,
        menuType: 1,
        parentId: null,
        menuName: 'Products',
        menuRouting: '/application/products',
        menuIcon: 'mdi mdi-package-variant',
        menuOrder: 4,
        status: 1,
        subMenus: [],
        tabs: [
          {
            id: 21,
            menuType: 3,
            parentId: 20,
            menuName: 'Catalog',
            menuRouting: 'catalog',
            menuIcon: 'mdi mdi-view-list',
            menuOrder: 1,
            status: 1,
            subMenus: [],
            tabs: [],
            takeActions: [],
          },
        ],
        takeActions: [
          {
            id: 22,
            menuType: 4,
            parentId: 20,
            menuName: 'Export CSV',
            menuRouting: 'export',
            menuIcon: 'mdi mdi-export',
            menuOrder: 1,
            status: 1,
            subMenus: [],
            tabs: [],
            takeActions: [],
          },
        ],
      },
    ]);

    const ctx = menuService.resolveRouteContext('/application/products');
    expect(ctx.matchedNode?.menuName).toBe('Products');
    expect(ctx.tabs.map((t) => t.menuName)).toEqual(['Catalog']);
    expect(ctx.takeActions.map((a) => a.menuName)).toEqual(['Export CSV']);
  });
});
