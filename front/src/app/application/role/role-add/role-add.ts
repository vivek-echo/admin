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
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { RoleService, SaveRolePayload } from '../../../services/role.service';
import { MenuTabsBar } from '../../../shared/menu-tabs-bar/menu-tabs-bar';

const nonBlankRequired = (control: AbstractControl<string>): ValidationErrors | null => {
  const val = control.value;
  return typeof val === 'string' && val.trim().length > 0 ? null : { required: true };
};

@Component({
  selector: 'app-role-add',
  imports: [ReactiveFormsModule, RouterLink, MenuTabsBar],
  templateUrl: './role-add.html',
})
export class RoleAdd implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly roleService = inject(RoleService);

  protected readonly editRoleId = signal<number | null>(null);
  protected readonly isEditMode = computed(() => this.editRoleId() !== null);

  protected readonly isSubmitting = signal(false);
  protected readonly isLoadingRecord = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);

  protected readonly previewRoleName = signal('');
  protected readonly previewIsActive = signal(true);

  protected readonly roleForm = this.fb.nonNullable.group({
    roleName: ['', [nonBlankRequired, Validators.maxLength(150)]],
    isActive: [true],
  });

  ngOnInit(): void {
    this.setupFormWatchers();

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const idParam = params.get('id');
      if (idParam) {
        const parsedId = Number(idParam);
        if (Number.isInteger(parsedId) && parsedId > 0) {
          this.editRoleId.set(parsedId);
          this.loadRoleForEdit(parsedId);
          return;
        }
      }
      this.editRoleId.set(null);
    });
  }

  protected onSubmit(addAnother = false): void {
    this.errorMessage.set(null);
    this.successMessage.set(null);

    if (this.roleForm.invalid) {
      this.roleForm.markAllAsTouched();
      return;
    }

    const raw = this.roleForm.getRawValue();
    const payload: SaveRolePayload = {
      roleName: raw.roleName.trim(),
      isActive: Boolean(raw.isActive),
    };

    this.isSubmitting.set(true);
    const editId = this.editRoleId();

    const request$ =
      editId !== null
        ? this.roleService.updateRole(editId, payload)
        : this.roleService.createRole(payload);

    request$.pipe(finalize(() => this.isSubmitting.set(false))).subscribe({
      next: (res) => {
        if (editId !== null || !addAnother) {
          this.router.navigate(['/application/role/view']);
          return;
        }
        this.successMessage.set(res.message || 'Role created successfully.');
        this.resetFormState();
      },
      error: (err: HttpErrorResponse) => {
        const serverMsg =
          typeof err.error === 'object' && err.error !== null && 'message' in err.error
            ? String((err.error as { message: unknown }).message)
            : null;
        this.errorMessage.set(serverMsg || 'Failed to save role. Please try again.');
      },
    });
  }

  protected onReset(): void {
    this.errorMessage.set(null);
    this.successMessage.set(null);

    const editId = this.editRoleId();
    if (editId !== null) {
      this.loadRoleForEdit(editId);
      return;
    }

    this.resetFormState();
  }

  private setupFormWatchers(): void {
    this.roleForm.controls.roleName.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((val) => this.previewRoleName.set(val));

    this.roleForm.controls.isActive.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((val) => this.previewIsActive.set(Boolean(val)));
  }

  private loadRoleForEdit(id: number): void {
    this.isLoadingRecord.set(true);
    this.errorMessage.set(null);
    this.roleService
      .getRoleById(id)
      .pipe(finalize(() => this.isLoadingRecord.set(false)))
      .subscribe({
        next: (res) => {
          const item = res.data;
          if (!item) {
            this.errorMessage.set('Role not found.');
            return;
          }
          this.roleForm.patchValue({
            roleName: item.roleName,
            isActive: Boolean(item.isActive),
          });
          this.previewRoleName.set(item.roleName);
          this.previewIsActive.set(Boolean(item.isActive));
        },
        error: () => {
          this.errorMessage.set('Failed to load role details for editing.');
        },
      });
  }

  private resetFormState(): void {
    this.roleForm.reset({
      roleName: '',
      isActive: true,
    });
    this.previewRoleName.set('');
    this.previewIsActive.set(true);
  }
}
