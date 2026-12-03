import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Component, PLATFORM_ID, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LayoutService } from '../layout.service';
import { AuthService } from '../../services/auth.service';
import { ThemeService } from '../../services/theme.service';

@Component({
  selector: 'nav[app-navbar]',
  imports: [RouterLink],
  templateUrl: './navbar.html',
})
export class Navbar {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  protected readonly layoutService = inject(LayoutService);
  protected readonly authService = inject(AuthService);
  protected readonly themeService = inject(ThemeService);

  protected readonly displayName = computed(
    () => this.authService.user()?.name || this.authService.user()?.email || 'User',
  );

  toggleSidebar(): void {
    this.layoutService.toggleDesktopSidebar();
  }

  toggleMobileSidebar(): void {
    this.layoutService.toggleMobileSidebar();
  }

  toggleTheme(): void {
    this.themeService.toggleTheme();
  }

  toggleFullscreen(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    if (!this.document.fullscreenElement) {
      this.document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      this.document.exitFullscreen?.().catch(() => {});
    }
  }

  logout(): void {
    this.authService.logout();
  }
}
