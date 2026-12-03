import { Component, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { MenuService, MenuTreeNode } from '../../services/menu.service';

@Component({
  selector: 'app-menu-tabs-bar',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './menu-tabs-bar.html',
})
export class MenuTabsBar {
  protected readonly menuService = inject(MenuService);
  private readonly router = inject(Router);

  readonly routeHint = input<string | null>(null);

  readonly tabSelected = output<MenuTreeNode>();

  protected readonly localSelectedTabId = signal<number | null>(null);

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  protected readonly context = computed(() => {
    const targetRoute = this.routeHint() || this.currentUrl();
    return this.menuService.resolveRouteContext(targetRoute);
  });

  protected readonly hasTabs = computed(() => this.context().tabs.length > 0);

  protected isTabActive(tab: MenuTreeNode): boolean {
    if (this.menuService.isNavigableRoute(tab.menuRouting)) {
      const current = this.menuService.normalizeRoutePath(this.routeHint() || this.currentUrl());
      return this.menuService.normalizeRoutePath(tab.menuRouting) === current;
    }
    const localId = this.localSelectedTabId();
    if (localId !== null) {
      return localId === tab.id;
    }
    return this.context().activeTab?.id === tab.id;
  }

  protected onTabClick(tab: MenuTreeNode): void {
    if (!this.menuService.isNavigableRoute(tab.menuRouting)) {
      this.localSelectedTabId.set(tab.id);
    }
    this.tabSelected.emit(tab);
  }

  protected iconClass(icon?: string | null, fallback = 'mdi mdi-circle-small'): string {
    return this.menuService.normalizeIconClass(icon, fallback);
  }
}
