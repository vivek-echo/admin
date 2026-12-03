import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { authInterceptor } from '../../interceptors/auth.interceptor';
import { AuthService } from '../../services/auth.service';
import { MenuService } from '../../services/menu.service';
import { RoleItem, RoleService } from '../../services/role.service';
import { RoleAdd } from './role-add/role-add';
import { RoleView } from './role-view/role-view';

const SAMPLE_ROLES: RoleItem[] = [
  {
    id: 1,
    roleName: 'Admin',
    isActive: true,
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 2,
    roleName: 'Manager',
    isActive: false,
    created_at: '2026-01-02T00:00:00.000Z',
  },
];

describe('Role Management Feature', () => {
  let httpTesting: HttpTestingController;
  let authService: AuthService;
  let roleService: RoleService;
  let router: Router;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RoleAdd, RoleView],
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
    roleService = TestBed.inject(RoleService);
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

  it('should render RoleAdd with Role Name and Is Active fields and submit new role', async () => {
    signIn();
    let navigatedTo: unknown[] | undefined;
    router.navigate = (commands: unknown[]) => {
      navigatedTo = commands;
      return Promise.resolve(true);
    };

    const fixture = TestBed.createComponent(RoleAdd);
    fixture.detectChanges();
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    const roleNameInput = el.querySelector('#roleName') as HTMLInputElement;
    const isActiveSwitch = el.querySelector('#isActive') as HTMLInputElement;
    const form = el.querySelector('form') as HTMLFormElement;

    expect(roleNameInput).toBeTruthy();
    expect(isActiveSwitch).toBeTruthy();
    expect(isActiveSwitch.checked).toBe(true);

    roleNameInput.value = 'Supervisor';
    roleNameInput.dispatchEvent(new Event('input'));
    isActiveSwitch.click();
    fixture.detectChanges();

    expect(isActiveSwitch.checked).toBe(false);

    form.dispatchEvent(new Event('submit'));

    const createReq = httpTesting.expectOne('http://localhost:8080/role/create');
    expect(createReq.request.method).toBe('POST');
    expect(createReq.request.headers.get('Authorization')).toBe('Bearer jwt-test-token');
    expect(createReq.request.body).toEqual({
      roleName: 'Supervisor',
      isActive: false,
    });

    createReq.flush({
      status: 'success',
      message: 'Role created successfully',
      data: { id: 3, roleName: 'Supervisor', isActive: false },
    });

    expect(roleService.roles().some((r) => r.roleName === 'Supervisor')).toBe(true);
    expect(navigatedTo).toEqual(['/application/role/view']);
  });

  it('should block whitespace-only Role Name in RoleAdd', async () => {
    signIn();
    const fixture = TestBed.createComponent(RoleAdd);
    fixture.detectChanges();
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    const roleNameInput = el.querySelector('#roleName') as HTMLInputElement;
    const form = el.querySelector('form') as HTMLFormElement;

    roleNameInput.value = '   ';
    roleNameInput.dispatchEvent(new Event('input'));
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    httpTesting.expectNone('http://localhost:8080/role/create');
    expect(el.textContent).toContain('Role Name is required.');
  });

  it('should display, filter, toggle status, and delete roles in RoleView', async () => {
    signIn();
    const fixture = TestBed.createComponent(RoleView);
    fixture.detectChanges();

    const listReq = httpTesting.expectOne('http://localhost:8080/role/list');
    expect(listReq.request.headers.get('Authorization')).toBe('Bearer jwt-test-token');
    listReq.flush({ status: 'success', data: SAMPLE_ROLES });

    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('tbody tr').length).toBe(2);

    const searchInput = el.querySelector(
      'input[placeholder="Search role name..."]',
    ) as HTMLInputElement;
    searchInput.value = 'Admin';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(el.querySelectorAll('tbody tr').length).toBe(1);
    expect(el.querySelector('tbody')?.textContent).toContain('Admin');

    searchInput.value = '';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    // Toggle status of first row
    const statusBadgeBtn = el.querySelector(
      'tbody tr button[title="Click to toggle status"]',
    ) as HTMLButtonElement;
    statusBadgeBtn.click();

    const statusReq = httpTesting.expectOne('http://localhost:8080/role/status/1');
    expect(statusReq.request.method).toBe('PATCH');
    expect(statusReq.request.body).toEqual({ isActive: false });
    statusReq.flush({
      status: 'success',
      message: 'Role marked as Inactive',
      data: { ...SAMPLE_ROLES[0], isActive: false },
    });

    fixture.detectChanges();
    expect(el.querySelector('tbody tr td:nth-child(3)')?.textContent?.trim()).toBe('INACTIVE');

    // Delete first row via confirmation modal
    const deleteBtn = el.querySelector('tbody tr button[title="Delete"]') as HTMLButtonElement;
    deleteBtn.click();
    fixture.detectChanges();

    const confirmBtn = Array.from(el.querySelectorAll('.modal button')).find(
      (b) => b.textContent?.trim() === 'Delete',
    ) as HTMLButtonElement;
    confirmBtn.click();

    const deleteReq = httpTesting.expectOne('http://localhost:8080/role/delete/1');
    expect(deleteReq.request.method).toBe('DELETE');
    deleteReq.flush({
      status: 'success',
      message: 'Role deleted successfully',
      data: { deletedId: 1 },
    });

    fixture.detectChanges();
    expect(el.querySelectorAll('tbody tr').length).toBe(1);
  });

  it('should support navigating to /application/role/add and /application/role/view when authenticated', async () => {
    signIn();
    await router.navigateByUrl('/application/role');
    expect(router.url).toBe('/application/role/view');

    await router.navigateByUrl('/application/role/add');
    expect(router.url).toBe('/application/role/add');
  });

  it('should load existing role and submit updates in RoleAdd edit mode', async () => {
    signIn();
    const menuService = TestBed.inject(MenuService);
    menuService['_treeLoaded'].set(true);

    let navigatedTo: unknown[] | undefined;
    router.navigate = (commands: unknown[]) => {
      navigatedTo = commands;
      return Promise.resolve(true);
    };

    const harness = await RouterTestingHarness.create('/application/role/edit/2');

    const getReq = httpTesting.expectOne('http://localhost:8080/role/2');
    expect(getReq.request.method).toBe('GET');
    getReq.flush({ status: 'success', data: SAMPLE_ROLES[1] });

    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();

    const el = harness.routeNativeElement as HTMLElement;
    const roleNameInput = el.querySelector('app-role-add #roleName') as HTMLInputElement;
    const isActiveSwitch = el.querySelector('app-role-add #isActive') as HTMLInputElement;
    const form = el.querySelector('app-role-add form') as HTMLFormElement;

    expect(roleNameInput.value).toBe('Manager');
    expect(isActiveSwitch.checked).toBe(false);

    roleNameInput.value = 'Senior Manager';
    roleNameInput.dispatchEvent(new Event('input'));
    isActiveSwitch.click();
    harness.detectChanges();

    form.dispatchEvent(new Event('submit'));

    const updateReq = httpTesting.expectOne('http://localhost:8080/role/update/2');
    expect(updateReq.request.method).toBe('PUT');
    expect(updateReq.request.body).toEqual({
      roleName: 'Senior Manager',
      isActive: true,
    });
    updateReq.flush({
      status: 'success',
      message: 'Role updated successfully',
      data: { id: 2, roleName: 'Senior Manager', isActive: true },
    });

    expect(navigatedTo).toEqual(['/application/role/view']);
  });
});
