import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { ngxSpinnerInterceptor, NgxSpinnerService, provideSpinnerConfig } from 'ngx-spinner';
import { App } from './app';
import { authInterceptor } from './interceptors/auth.interceptor';
import { AdminLayout } from './layout/admin-layout/admin-layout';
import { Dashboard } from './pages/dashboard/dashboard';
import { Login } from './pages/login/login';
import { AuthService } from './services/auth.service';
import { ThemeService } from './services/theme.service';

describe('App', () => {
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App, AdminLayout, Dashboard, Login],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor, ngxSpinnerInterceptor])),
        provideHttpClientTesting(),
        provideSpinnerConfig({ type: 'ball-scale-multiple' }),
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    TestBed.inject(ThemeService).setTheme('light');
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('should create the app with global ngx-spinner', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect(fixture.componentInstance).toBeTruthy();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('ngx-spinner')).toBeTruthy();
  });

  it('should render Purple Admin layout and dashboard', async () => {
    const layoutFixture = TestBed.createComponent(AdminLayout);
    await layoutFixture.whenStable();
    const layoutEl = layoutFixture.nativeElement as HTMLElement;
    expect(layoutEl.querySelector('nav.navbar.fixed-top + .page-body-wrapper')).toBeTruthy();
    expect(layoutEl.querySelector('.page-body-wrapper > nav.sidebar')).toBeTruthy();
    expect(layoutEl.querySelector('footer.footer')).toBeTruthy();

    const dashFixture = TestBed.createComponent(Dashboard);
    await dashFixture.whenStable();
    const dashEl = dashFixture.nativeElement as HTMLElement;
    expect(dashEl.querySelector('.page-title')?.textContent).toContain('Dashboard');
  });

  it('should toggle between light and dark themes and switch logo asset', async () => {
    const layoutFixture = TestBed.createComponent(AdminLayout);
    await layoutFixture.whenStable();
    const layoutEl = layoutFixture.nativeElement as HTMLElement;
    const themeService = TestBed.inject(ThemeService);

    const logoImg = layoutEl.querySelector('.brand-logo img') as HTMLImageElement;
    const toggleBtn = layoutEl.querySelector('.theme-toggle-btn') as HTMLButtonElement;

    expect(themeService.isDark()).toBe(false);
    expect(logoImg.getAttribute('src')).toBe('assets/images/logo.png');

    toggleBtn.click();
    layoutFixture.detectChanges();

    expect(themeService.isDark()).toBe(true);
    expect(document.body.classList.contains('dark-theme')).toBe(true);
    expect(document.body.classList.contains('sidebar-dark')).toBe(true);
    expect(document.documentElement.getAttribute('data-bs-theme')).toBe('dark');
    expect(logoImg.getAttribute('src')).toBe('assets/images/logo_dark.png');

    toggleBtn.click();
    layoutFixture.detectChanges();

    expect(themeService.isDark()).toBe(false);
    expect(document.body.classList.contains('dark-theme')).toBe(false);
    expect(logoImg.getAttribute('src')).toBe('assets/images/logo.png');
  });

  it('should render login form, show spinner during request, and submit credentials', async () => {
    const router = TestBed.inject(Router);
    let navigatedTo: unknown[] | undefined;
    router.navigate = (commands: unknown[]) => {
      navigatedTo = commands;
      return Promise.resolve(true);
    };

    const spinnerService = TestBed.inject(NgxSpinnerService);
    const states: boolean[] = [];
    const sub = spinnerService.getSpinner('primary').subscribe((s) => {
      if (s) {
        states.push(s.show);
      }
    });

    const loginFixture = TestBed.createComponent(Login);
    await loginFixture.whenStable();
    const el = loginFixture.nativeElement as HTMLElement;

    const usernameInput = el.querySelector('#loginUsername') as HTMLInputElement;
    const passwordInput = el.querySelector('#loginPassword') as HTMLInputElement;
    const form = el.querySelector('form') as HTMLFormElement;

    usernameInput.value = 'test@example.com';
    usernameInput.dispatchEvent(new Event('input'));
    passwordInput.value = 'secret123';
    passwordInput.dispatchEvent(new Event('input'));

    form.dispatchEvent(new Event('submit'));

    const req = httpTesting.expectOne('http://localhost:8080/auth/login');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      username: 'test@example.com',
      password: 'secret123',
    });

    await new Promise((resolve) => setTimeout(resolve, 25));
    expect(states).toContain(true);

    req.flush({
      status: 'success',
      message: 'Login successful',
      token: 'jwt-token-123',
      data: { id: 'enc-1', name: 'Test User', email: 'test@example.com' },
    });

    await new Promise((resolve) => setTimeout(resolve, 25));

    const authService = TestBed.inject(AuthService);
    expect(authService.isAuthenticated()).toBe(true);
    expect(authService.user()?.name).toBe('Test User');
    expect(navigatedTo).toEqual(['/application/welcome']);
    expect(states[states.length - 1]).toBe(false);
    sub.unsubscribe();
  });

  it('should call backend /auth/logout, clear session, and navigate to /login on Sign out', async () => {
    const router = TestBed.inject(Router);
    let navigatedTo: unknown[] | undefined;
    router.navigate = (commands: unknown[]) => {
      navigatedTo = commands;
      return Promise.resolve(true);
    };

    const authService = TestBed.inject(AuthService);
    authService.login({ username: 'test@example.com', password: 'secret123' }).subscribe();
    httpTesting.expectOne('http://localhost:8080/auth/login').flush({
      status: 'success',
      message: 'Login successful',
      token: 'jwt-logout-token',
      data: { id: 'enc-1', name: 'Test User', email: 'test@example.com' },
      menus: [],
    });

    const layoutFixture = TestBed.createComponent(AdminLayout);
    await layoutFixture.whenStable();
    layoutFixture.detectChanges();

    const signoutLink = layoutFixture.nativeElement.querySelector(
      '.nav-logout a.nav-link',
    ) as HTMLAnchorElement;
    signoutLink.click();

    const logoutReq = httpTesting.expectOne('http://localhost:8080/auth/logout');
    expect(logoutReq.request.method).toBe('POST');
    expect(logoutReq.request.headers.get('Authorization')).toBe('Bearer jwt-logout-token');
    logoutReq.flush({ status: 'success', message: 'Logout successful' });

    expect(authService.isAuthenticated()).toBe(false);
    expect(authService.token()).toBeNull();
    expect(authService.user()).toBeNull();
    expect(navigatedTo).toEqual(['/login']);
  });

  it('should clear local session cleanly even if /auth/logout returns 401 and handle 401 in interceptor without recursive logout', async () => {
    const router = TestBed.inject(Router);
    let navigatedTo: unknown[] | undefined;
    router.navigate = (commands: unknown[]) => {
      navigatedTo = commands;
      return Promise.resolve(true);
    };

    const authService = TestBed.inject(AuthService);
    const http = TestBed.inject(HttpClient);

    // Case 1: /auth/logout returns 401 -> no recursive /auth/logout call, session cleared
    authService.login({ username: 'test@example.com', password: 'secret123' }).subscribe();
    httpTesting.expectOne('http://localhost:8080/auth/login').flush({
      status: 'success',
      message: 'Login successful',
      token: 'expired-jwt',
      data: { id: 'enc-1', name: 'Test User', email: 'test@example.com' },
    });

    authService.logout();
    const logoutReq = httpTesting.expectOne('http://localhost:8080/auth/logout');
    logoutReq.flush(
      { status: 'error', message: 'Invalid or expired token.' },
      { status: 401, statusText: 'Unauthorized' },
    );

    expect(authService.isAuthenticated()).toBe(false);
    expect(navigatedTo).toEqual(['/login']);

    // Case 2: 401 on protected endpoint triggers local session clear without calling /auth/logout
    authService.login({ username: 'test@example.com', password: 'secret123' }).subscribe();
    httpTesting.expectOne('http://localhost:8080/auth/login').flush({
      status: 'success',
      message: 'Login successful',
      token: 'revoked-jwt',
      data: { id: 'enc-1', name: 'Test User', email: 'test@example.com' },
    });

    let caughtStatus: number | undefined;
    http.get('http://localhost:8080/menu/tree').subscribe({
      error: (err) => {
        caughtStatus = err.status;
      },
    });

    httpTesting
      .expectOne('http://localhost:8080/menu/tree')
      .flush({ status: 'error', message: 'Token has been invalidated.' }, { status: 401, statusText: 'Unauthorized' });

    httpTesting.expectNone('http://localhost:8080/auth/logout');
    expect(caughtStatus).toBe(401);
    expect(authService.isAuthenticated()).toBe(false);
  });
});
