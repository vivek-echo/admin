import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class LayoutService {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);

  readonly mobileSidebarOpen = signal(false);

  toggleDesktopSidebar(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const { body } = this.document;
    if (
      body.classList.contains('sidebar-toggle-display') ||
      body.classList.contains('sidebar-absolute')
    ) {
      body.classList.toggle('sidebar-hidden');
    } else {
      body.classList.toggle('sidebar-icon-only');
    }
  }

  toggleMobileSidebar(): void {
    this.mobileSidebarOpen.update((open) => !open);
  }

  closeMobileSidebar(): void {
    this.mobileSidebarOpen.set(false);
  }
}
