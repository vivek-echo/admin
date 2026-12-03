import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { routes } from '../app.routes';
import { AuthService } from '../services/auth.service';
import { Application } from './application';
import { Welcome } from './welcome/welcome';

describe('Application & Welcome', () => {
  let httpTesting: HttpTestingController;
  let router: Router;
  let authService: AuthService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Application, Welcome],
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    authService = TestBed.inject(AuthService);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function authenticateUser(): void {
    authService.login({ username: 'vijay', password: 'secret' }).subscribe();
    const req = httpTesting.expectOne('http://localhost:8080/auth/login');
    req.flush({
      status: 'success',
      message: 'Login successful',
      token: 'jwt-token-abc',
      data: {
        id: 'enc-1',
        name: 'Vijay Admin',
        code: 'VE-001',
        email: 'vijay@example.com',
        phone: '9876543210',
      },
    });
  }

  it('should create Application component with a router-outlet', async () => {
    const fixture = TestBed.createComponent(Application);
    await fixture.whenStable();
    expect(fixture.componentInstance).toBeTruthy();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('router-outlet')).toBeTruthy();
  });

  it('should render Welcome page with signed-in user details', async () => {
    authenticateUser();
    const fixture = TestBed.createComponent(Welcome);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Welcome back, Vijay Admin!');
    expect(el.textContent).toContain('VE-001');
    expect(el.textContent).toContain('vijay@example.com');
    expect(el.textContent).toContain('9876543210');
    expect(el.querySelector('a[href="/dashboard"]')).toBeTruthy();
  });

  it('should redirect /application to /application/welcome when authenticated', async () => {
    authenticateUser();
    await router.navigateByUrl('/application');
    expect(router.url).toBe('/application/welcome');
  });

  it('should redirect /login to /application/welcome when already authenticated', async () => {
    authenticateUser();
    await router.navigateByUrl('/login');
    expect(router.url).toBe('/application/welcome');
  });

  it('should redirect unauthenticated users from /application/welcome to /login', async () => {
    await router.navigateByUrl('/application/welcome');
    expect(router.url).toBe('/login');
  });
});
