import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { MenuService, MenuTreeNode } from '../../services/menu.service';
import { LayoutService } from '../layout.service';

@Component({
  selector: 'nav[app-sidebar]',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './sidebar.html',
})
export class Sidebar implements OnInit {
  protected readonly layoutService = inject(LayoutService);
  protected readonly authService = inject(AuthService);
  protected readonly menuService = inject(MenuService);
  private readonly router = inject(Router);

  protected readonly toggledMenuState = signal<{ id: number; open: boolean } | null>(null);
  protected readonly hoveredMenuId = signal<number | null>(null);

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  protected readonly displayName = computed(
    () => this.authService.user()?.name || this.authService.user()?.email || 'User',
  );
  protected readonly displaySubtitle = computed(
    () =>
      this.authService.user()?.roleName ||
      this.authService.user()?.email ||
      this.authService.user()?.code ||
      'Member',
  );
  protected readonly dynamicMenus = computed(() =>
    this.menuService
      .sidebarTree()
      .filter((menu) => this.menuService.normalizeRoutePath(menu.menuRouting) !== '/application/welcome'),
  );

  ngOnInit(): void {
    this.menuService.ensureLoaded();
  }

  toggleMenu(menuId: number): void {
    const current = this.toggledMenuState();
    const currentlyExpanded = this.isExpandedById(menuId);
    if (current && current.id === menuId) {
      this.toggledMenuState.set({ id: menuId, open: !current.open });
      return;
    }
    this.toggledMenuState.set({ id: menuId, open: !currentlyExpanded });
  }

  setHoveredMenu(menuId: number | null): void {
    this.hoveredMenuId.set(menuId);
  }

  isExpanded(menu: MenuTreeNode): boolean {
    const toggled = this.toggledMenuState();
    if (toggled && toggled.id === menu.id) {
      return toggled.open;
    }
    return this.isMenuActive(menu);
  }

  isMenuActive(menu: MenuTreeNode): boolean {
    const activePath = this.menuService.normalizeRoutePath(this.currentUrl());
    if (!activePath) {
      return false;
    }
    const menuPath = this.menuService.normalizeRoutePath(menu.menuRouting);
    if (menuPath && (activePath === menuPath || activePath.startsWith(`${menuPath}/`))) {
      return true;
    }
    if (
      menu.subMenus.some(
        (sub) =>
          this.menuService.normalizeRoutePath(sub.menuRouting) === activePath ||
          sub.tabs.some((tab) => this.menuService.normalizeRoutePath(tab.menuRouting) === activePath),
      )
    ) {
      return true;
    }
    return menu.tabs.some((tab) => this.menuService.normalizeRoutePath(tab.menuRouting) === activePath);
  }

  iconClass(icon?: string | null, fallback = 'mdi mdi-circle-outline'): string {
    return this.menuService.normalizeIconClass(icon, fallback);
  }

  resolveMenuLink(menu: MenuTreeNode): string {
    const baseRoute = this.menuService.normalizeRoutePath(menu.menuRouting);
    if (menu.tabs.length > 0) {
      const navigableTabs = menu.tabs.filter((t) =>
        this.menuService.isNavigableRoute(t.menuRouting),
      );
      if (navigableTabs.length > 0) {
        if (baseRoute) {
          const defaultViewTab = navigableTabs.find(
            (t) =>
              this.menuService.normalizeRoutePath(t.menuRouting) === `${baseRoute}/view` ||
              this.menuService.normalizeRoutePath(t.menuRouting) === baseRoute,
          );
          if (defaultViewTab) {
            return this.menuService.normalizeRoutePath(defaultViewTab.menuRouting);
          }
        }
        return this.menuService.normalizeRoutePath(navigableTabs[0].menuRouting);
      }
    }
    return menu.menuRouting || '/application/welcome';
  }

  onNavigate(): void {
    this.layoutService.closeMobileSidebar();
  }

  private isExpandedById(menuId: number): boolean {
    const menu = this.menuService.sidebarTree().find((m) => m.id === menuId);
    return menu ? this.isExpanded(menu) : false;
  }
}
