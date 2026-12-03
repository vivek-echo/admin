import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark';

const THEME_KEY = 'app_theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);

  private readonly _theme = signal<ThemeMode>('light');

  readonly theme = this._theme.asReadonly();
  readonly isDark = computed(() => this._theme() === 'dark');
  readonly logoSrc = computed(() =>
    this.isDark() ? 'assets/images/logo_dark.png' : 'assets/images/logo.png',
  );

  constructor() {
    this.restoreTheme();
  }

  toggleTheme(): void {
    this.setTheme(this.isDark() ? 'light' : 'dark');
  }

  setTheme(mode: ThemeMode): void {
    this._theme.set(mode);
    this.applyTheme(mode);
    if (isPlatformBrowser(this.platformId)) {
      this.getStorage()?.setItem(THEME_KEY, mode);
    }
  }

  private restoreTheme(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const saved = this.getStorage()?.getItem(THEME_KEY);
    const mode: ThemeMode = saved === 'dark' ? 'dark' : 'light';
    this._theme.set(mode);
    this.applyTheme(mode);
  }

  private applyTheme(mode: ThemeMode): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const dark = mode === 'dark';
    this.document.documentElement.setAttribute('data-bs-theme', mode);
    this.document.body.classList.toggle('dark-theme', dark);
    this.document.body.classList.toggle('sidebar-dark', dark);
  }

  private getStorage(): Storage | null {
    try {
      return typeof globalThis.localStorage?.getItem === 'function'
        ? globalThis.localStorage
        : null;
    } catch {
      return null;
    }
  }
}
