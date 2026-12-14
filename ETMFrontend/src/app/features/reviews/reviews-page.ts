import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { WorkApiService } from '../../core/work-api.service';
import { ToastService } from '../../core/toast.service';
import { ReviewRecord, ReviewStatus, UserRecord } from '../../core/work.models';

interface MemberChoice {
  id: string;
  fullName: string;
}

@Component({
  selector: 'app-reviews-page',
  imports: [DatePipe, ReactiveFormsModule],
  templateUrl: './reviews-page.html',
})
export class ReviewsPage {
  private readonly api = inject(WorkApiService);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly toasts = inject(ToastService);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly reviews = signal<ReviewRecord[]>([]);
  readonly editingReview = signal<ReviewRecord | null>(null);
  readonly members = signal<MemberChoice[]>([]);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  readonly user = this.auth.currentUser;
  readonly role = this.user()?.role;
  readonly form = this.fb.nonNullable.group({
    employeeId: [''],
    period: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    score: [3, [Validators.required, Validators.min(1), Validators.max(5)]],
    summary: ['', [Validators.required, Validators.maxLength(4000)]],
  });
  readonly reviewStatuses: readonly ReviewStatus[] = ['Draft', 'Submitted', 'Acknowledged'];

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.api.reviews({ limit: 100 }).subscribe({
      next: (result) => {
        this.reviews.set(result.items);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error),
    });
    if (this.role === 'Admin') {
      this.api.users({ limit: 100, status: 'Active' }).subscribe({
        next: (result) => this.members.set(result.items
          .filter((user) => user.roles?.includes('Employee') ?? user.role === 'Employee')
          .map(this.toMemberChoice)),
        error: (error: unknown) => this.fail(error),
      });
    } else if (this.role === 'Manager') {
      this.api.dashboard().subscribe({
        next: (result) => {
          if ('teamPerformance' in result) {
            const managerData = result;
            this.members.set(managerData.teamPerformance.map((member) => ({
              id: member.employeeId,
              fullName: member.fullName,
            })));
          }
        },
        error: (error: unknown) => this.fail(error),
      });
    }
  }

  createReview(): void {
    this.errorMessage.set('');
    this.successMessage.set('');
    if (this.form.invalid || (this.role !== 'Employee' && !this.form.controls.employeeId.value)) {
      this.form.markAllAsTouched();
      return;
    }
    const form = this.form.getRawValue();
    this.saving.set(true);
    const input = {
      period: form.period.trim(),
      score: Number(form.score),
      summary: form.summary.trim(),
    };
    const editingReview = this.editingReview();
    const request = editingReview
      ? this.api.update<ReviewRecord>(`/reviews/${encodeURIComponent(editingReview._id)}`, {
          score: input.score,
          summary: input.summary,
        })
      : this.api.create<ReviewRecord>('/reviews', {
          ...(this.role === 'Employee' ? {} : { employeeId: form.employeeId }),
          ...input,
        });
    request.subscribe({
      next: () => {
        this.toasts.success(editingReview ? 'Review updated.' : this.role === 'Employee' ? 'Self-review saved as a draft.' : 'Review created.');
        this.editingReview.set(null);
        this.form.reset({ employeeId: '', period: '', score: 3, summary: '' });
        this.saving.set(false);
        this.load();
      },
      error: (error: unknown) => this.fail(error, true),
    });
  }

  editReview(review: ReviewRecord): void {
    this.editingReview.set(review);
    this.form.setValue({
      employeeId: review.employeeId,
      period: review.period,
      score: review.score,
      summary: review.summary,
    });
  }

  cancelEdit(): void {
    this.editingReview.set(null);
    this.form.reset({ employeeId: '', period: '', score: 3, summary: '' });
  }

  updateStatus(review: ReviewRecord, event: Event): void {
    const status = (event.target as HTMLSelectElement).value as ReviewStatus;
    this.saveStatus(review, status);
  }

  submitSelfReview(review: ReviewRecord): void {
    this.saveStatus(review, 'Submitted');
  }

  canEditReview(review: ReviewRecord): boolean {
    if (this.role === 'Admin') return true;
    return review.reviewerId === this.user()?.id &&
      (this.role !== 'Employee' || review.status === 'Draft');
  }

  private saveStatus(review: ReviewRecord, status: ReviewStatus): void {
    this.api.update<ReviewRecord>(`/reviews/${encodeURIComponent(review._id)}`, { status }).subscribe({
      next: () => {
        this.toasts.success(`Review marked ${status.toLowerCase()}.`);
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  employeeName(id: string): string {
    if (id === this.user()?.id) return this.user()?.fullName ?? 'You';
    return this.members().find((member) => member.id === id)?.fullName ?? 'Team member';
  }

  private readonly toMemberChoice = (user: UserRecord): MemberChoice => ({ id: user._id, fullName: user.fullName });

  private fail(error: unknown, isSaving = false): void {
    if (error instanceof HttpErrorResponse) {
      const message = error.error?.message;
      this.toasts.error(Array.isArray(message) ? message.join(' ') : typeof message === 'string' ? message : 'The review request failed.');
    } else {
      this.toasts.error('The review request failed.');
    }
    this.loading.set(false);
    if (isSaving) this.saving.set(false);
  }
}
