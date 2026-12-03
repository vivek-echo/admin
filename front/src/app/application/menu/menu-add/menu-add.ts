import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import {
  COMMON_MDI_ICONS,
  MENU_TYPE_OPTIONS,
  MenuItem,
  MenuService,
  MenuType,
  SaveMenuPayload,
} from '../../../services/menu.service';
import { MenuTabsBar } from '../../../shared/menu-tabs-bar/menu-tabs-bar';

@Component({
  selector: 'app-menu-add',
  imports: [ReactiveFormsModule, RouterLink, MenuTabsBar],
  templateUrl: './menu-add.html',
})
export class MenuAdd implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly menuService = inject(MenuService);

  protected readonly menuTypeOptions = MENU_TYPE_OPTIONS;
  protected readonly commonIcons = COMMON_MDI_ICONS;

  protected readonly editMenuId = signal<number | null>(null);
  protected readonly isEditMode = computed(() => this.editMenuId() !== null);

  protected readonly isSubmitting = signal(false);
  protected readonly isLoadingRecord = signal(false);
  protected readonly showIconPicker = signal(false);
  protected readonly iconSearch = signal('');
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);

  protected readonly selectedMenuType = signal<MenuType>(1);
  protected readonly selectedParentId = signal<number | null>(null);
  protected readonly previewName = signal('');
  protected readonly previewRouting = signal('');
  protected readonly previewIcon = signal('mdi mdi-circle-outline');
  protected readonly previewOrder = signal(1);
  protected readonly previewStatus = signal<0 | 1>(1);

  private orderTouchedByUser = false;

  protected readonly menuForm = this.fb.nonNullable.group({
    menuType: [1 as MenuType, [Validators.required]],
    parentId: [null as number | null],
    menuName: ['', [Validators.required, Validators.maxLength(150)]],
    menuRouting: ['', [Validators.maxLength(255)]],
    menuIcon: ['', [Validators.maxLength(100)]],
    menuOrder: [1, [Validators.required, Validators.min(0)]],
    status: [true],
  });

  protected readonly requiresParent = computed(() => this.selectedMenuType() !== 1);

  protected readonly requiresRouting = computed(() => {
    const type = this.selectedMenuType();
    return type === 2 || type === 3;
  });

  protected readonly parentOptions = computed(() =>
    this.menuService.getParentOptions(this.selectedMenuType(), this.editMenuId()),
  );

  protected readonly selectedTypeInfo = computed(() =>
    this.menuService.getTypeOption(this.selectedMenuType()),
  );

  protected readonly filteredIcons = computed(() => {
    const term = this.iconSearch().trim().toLowerCase();
    if (!term) {
      return this.commonIcons;
    }
    return this.commonIcons.filter(
      (item) =>
        item.label.toLowerCase().includes(term) ||
        item.iconClass.toLowerCase().includes(term),
    );
  });

  protected readonly routingPlaceholder = computed(() => {
    switch (this.selectedMenuType()) {
      case 1:
        return '/application/products (optional if parent group)';
      case 2:
        return '/application/products/list';
      case 3:
        return '/application/products/overview or tab-key';
      case 4:
        return 'export, delete, or /application/products/add';
    }
  });

  protected readonly routingHint = computed(() => {
    switch (this.selectedMenuType()) {
      case 1:
        return 'Optional for Main Menu containers that expand Sub-Menus; enter a route path for direct links.';
      case 2:
        return 'Required route path navigated when this Sub-Menu is clicked in the sidebar.';
      case 3:
        return 'Required route path (starts with /) or tab identifier key within the parent menu.';
      case 4:
        return 'Optional action route (starts with /) or action identifier key (e.g. create, edit, delete, export).';
    }
  });

  protected readonly parentFieldLabel = computed(() => {
    switch (this.selectedMenuType()) {
      case 2:
        return 'Parent Main Menu';
      case 3:
        return 'Parent Menu / Sub-Menu';
      case 4:
        return 'Parent Menu / Sub-Menu / Tab';
      default:
        return 'Parent Menu';
    }
  });

  protected readonly previewIconClass = computed(() => {
    const defaultByType: Record<MenuType, string> = {
      1: 'mdi mdi-menu',
      2: 'mdi mdi-chevron-right',
      3: 'mdi mdi-tab',
      4: 'mdi mdi-flash',
    };
    return this.menuService.normalizeIconClass(
      this.previewIcon(),
      defaultByType[this.selectedMenuType()],
    );
  });

  protected readonly selectedParentLabel = computed(() => {
    const parentId = this.selectedParentId();
    if (!parentId) {
      return 'Top Level';
    }
    const parent = this.menuService.menus().find((m) => m.id === parentId);
    if (!parent) {
      return 'Selected Parent';
    }
    const path = this.menuService.getHierarchyLabel(parent);
    return path ? `${path} > ${parent.menuName}` : parent.menuName;
  });

  ngOnInit(): void {
    this.setupFormWatchers();

    this.menuService.loadMenus().subscribe({
      next: () => {
        if (!this.isEditMode() && !this.orderTouchedByUser) {
          this.suggestNextOrder();
        }
      },
      error: () => {},
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const idParam = params.get('id');
      if (idParam) {
        const parsedId = Number(idParam);
        if (Number.isInteger(parsedId) && parsedId > 0) {
          this.editMenuId.set(parsedId);
          this.loadMenuForEdit(parsedId);
          return;
        }
      }
      this.editMenuId.set(null);
      this.applyQueryPrefill();
    });
  }

  protected onMenuTypeChange(rawValue: string | number): void {
    const parsedType = Number(rawValue) as MenuType;
    this.menuForm.controls.menuType.setValue(parsedType);
    this.applyTypeRules(parsedType);
  }

  protected onOrderInput(): void {
    this.orderTouchedByUser = true;
  }

  protected toggleIconPicker(): void {
    this.showIconPicker.update((open) => !open);
  }

  protected selectIcon(iconClass: string): void {
    this.menuForm.controls.menuIcon.setValue(iconClass);
    this.showIconPicker.set(false);
  }

  protected formatParentOption(option: MenuItem): string {
    const typeLabel = this.menuService.getTypeOption(option.menuType).shortLabel;
    const hierarchy = this.menuService.getHierarchyLabel(option);
    const fullPath = hierarchy ? `${hierarchy} > ${option.menuName}` : option.menuName;
    return `[${typeLabel}] ${fullPath}`;
  }

  protected onSubmit(addAnother = false): void {
    this.errorMessage.set(null);
    this.successMessage.set(null);

    if (this.menuForm.invalid) {
      this.menuForm.markAllAsTouched();
      return;
    }

    const raw = this.menuForm.getRawValue();
    const menuType = Number(raw.menuType) as MenuType;
    const payload: SaveMenuPayload = {
      menuType,
      parentId: menuType === 1 ? null : raw.parentId ? Number(raw.parentId) : null,
      menuName: raw.menuName.trim(),
      menuRouting: raw.menuRouting.trim() ? raw.menuRouting.trim() : null,
      menuIcon: raw.menuIcon.trim() ? raw.menuIcon.trim() : null,
      menuOrder: Number(raw.menuOrder),
      status: raw.status ? 1 : 0,
    };

    this.isSubmitting.set(true);
    const editId = this.editMenuId();

    const request$ =
      editId !== null
        ? this.menuService.updateMenu(editId, payload)
        : this.menuService.createMenu(payload);

    request$.pipe(finalize(() => this.isSubmitting.set(false))).subscribe({
      next: (res) => {
        if (editId !== null) {
          this.router.navigate(['/application/menu/view']);
          return;
        }
        if (addAnother) {
          this.successMessage.set(res.message || 'Menu created successfully.');
          this.resetForNextEntry(menuType, payload.parentId);
          return;
        }
        this.router.navigate(['/application/menu/view']);
      },
      error: (err: HttpErrorResponse) => {
        const serverMsg =
          typeof err.error === 'object' && err.error !== null && 'message' in err.error
            ? String((err.error as { message: unknown }).message)
            : null;
        this.errorMessage.set(serverMsg || 'Failed to save menu item. Please try again.');
      },
    });
  }

  protected onReset(): void {
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.orderTouchedByUser = false;

    const editId = this.editMenuId();
    if (editId !== null) {
      this.loadMenuForEdit(editId);
      return;
    }

    this.menuForm.reset({
      menuType: 1,
      parentId: null,
      menuName: '',
      menuRouting: '',
      menuIcon: '',
      menuOrder: this.menuService.getNextOrder(1, null),
      status: true,
    });
    this.applyTypeRules(1);
  }

  private setupFormWatchers(): void {
    this.menuForm.controls.menuType.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((type) => {
        const parsed = Number(type) as MenuType;
        this.selectedMenuType.set(parsed);
        this.applyTypeRules(parsed);
      });

    this.menuForm.controls.parentId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((parentId) => {
        const parsed = parentId ? Number(parentId) : null;
        this.selectedParentId.set(parsed);
        if (!this.isEditMode() && !this.orderTouchedByUser) {
          this.suggestNextOrder();
        }
      });

    this.menuForm.controls.menuName.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((val) => this.previewName.set(val));

    this.menuForm.controls.menuRouting.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((val) => this.previewRouting.set(val));

    this.menuForm.controls.menuIcon.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((val) => this.previewIcon.set(val));

    this.menuForm.controls.menuOrder.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((val) => this.previewOrder.set(Number(val) || 0));

    this.menuForm.controls.status.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((val) => this.previewStatus.set(val ? 1 : 0));
  }

  private applyTypeRules(menuType: MenuType): void {
    this.selectedMenuType.set(menuType);

    const parentControl = this.menuForm.controls.parentId;
    const routingControl = this.menuForm.controls.menuRouting;

    if (menuType === 1) {
      parentControl.clearValidators();
      parentControl.setValue(null, { emitEvent: false });
      this.selectedParentId.set(null);
    } else {
      parentControl.setValidators([Validators.required]);
      const currentParent = parentControl.value ? Number(parentControl.value) : null;
      const eligible = this.menuService.getParentOptions(menuType, this.editMenuId());
      if (currentParent && !eligible.some((p) => p.id === currentParent)) {
        parentControl.setValue(null, { emitEvent: false });
        this.selectedParentId.set(null);
      }
    }
    parentControl.updateValueAndValidity({ emitEvent: false });

    if (menuType === 2 || menuType === 3) {
      routingControl.setValidators([Validators.required, Validators.maxLength(255)]);
    } else {
      routingControl.setValidators([Validators.maxLength(255)]);
    }
    routingControl.updateValueAndValidity({ emitEvent: false });

    if (!this.isEditMode() && !this.orderTouchedByUser) {
      this.suggestNextOrder();
    }
  }

  private suggestNextOrder(): void {
    const type = Number(this.menuForm.controls.menuType.value) as MenuType;
    const rawParent = this.menuForm.controls.parentId.value;
    const parentId = type === 1 ? null : rawParent ? Number(rawParent) : null;
    const nextOrder = this.menuService.getNextOrder(type, parentId);
    this.menuForm.controls.menuOrder.setValue(nextOrder, { emitEvent: false });
    this.previewOrder.set(nextOrder);
  }

  private applyQueryPrefill(): void {
    const qp = this.route.snapshot.queryParamMap;
    const rawType = Number(qp.get('menuType'));
    const rawParentId = Number(qp.get('parentId'));
    const routing = qp.get('routing');

    const initialType: MenuType = [1, 2, 3, 4].includes(rawType) ? (rawType as MenuType) : 1;
    const initialParentId =
      initialType !== 1 && Number.isInteger(rawParentId) && rawParentId > 0 ? rawParentId : null;

    this.menuForm.patchValue({
      menuType: initialType,
      parentId: initialParentId,
      menuRouting: routing ?? '',
    });
    this.selectedParentId.set(initialParentId);
    this.applyTypeRules(initialType);
    this.suggestNextOrder();
  }

  private loadMenuForEdit(id: number): void {
    this.isLoadingRecord.set(true);
    this.errorMessage.set(null);
    this.menuService
      .getMenuById(id)
      .pipe(finalize(() => this.isLoadingRecord.set(false)))
      .subscribe({
        next: (res) => {
          const item = res.data;
          if (!item) {
            this.errorMessage.set('Menu item not found.');
            return;
          }
          this.orderTouchedByUser = true;
          this.menuForm.patchValue({
            menuType: item.menuType,
            parentId: item.parentId ?? null,
            menuName: item.menuName,
            menuRouting: item.menuRouting ?? '',
            menuIcon: item.menuIcon ?? '',
            menuOrder: item.menuOrder,
            status: item.status === 1,
          });
          this.selectedParentId.set(item.parentId ?? null);
          this.previewName.set(item.menuName);
          this.previewRouting.set(item.menuRouting ?? '');
          this.previewIcon.set(item.menuIcon ?? '');
          this.previewOrder.set(item.menuOrder);
          this.previewStatus.set(item.status === 1 ? 1 : 0);
          this.applyTypeRules(item.menuType);
        },
        error: () => {
          this.errorMessage.set('Failed to load menu details for editing.');
        },
      });
  }

  private resetForNextEntry(keepType: MenuType, keepParentId: number | null): void {
    this.orderTouchedByUser = false;
    this.menuForm.reset({
      menuType: keepType,
      parentId: keepType === 1 ? null : keepParentId,
      menuName: '',
      menuRouting: '',
      menuIcon: '',
      menuOrder: this.menuService.getNextOrder(keepType, keepType === 1 ? null : keepParentId),
      status: true,
    });
    this.selectedParentId.set(keepType === 1 ? null : keepParentId);
    this.previewName.set('');
    this.previewRouting.set('');
    this.previewIcon.set('');
    this.previewStatus.set(1);
    this.applyTypeRules(keepType);
  }
}
