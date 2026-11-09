import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { LucideCheck } from '@lucide/angular';
import { getErrorMessage } from '../../core/services/auth';
import { FixAction, Review, ReviewFix, ReviewService } from '../../core/services/review';
import { ResumeDetail, ResumeService } from '../../core/services/resume';
import { ResumePreview } from '../../shared/components/resume-preview/resume-preview';

const PLACEHOLDER = /\[[^\]]+\]/;

@Component({
  selector: 'app-guided-fix',
  imports: [RouterLink, LucideCheck, ResumePreview],
  templateUrl: './guided-fix.html',
  styleUrl: './guided-fix.css',
})
export class GuidedFix implements OnInit {
  private readonly reviewService = inject(ReviewService);
  private readonly resumeService = inject(ResumeService);
  private readonly router = inject(Router);

  readonly id = input.required<string>();

  readonly review = signal<Review | null>(null);
  readonly resume = signal<ResumeDetail | null>(null);
  readonly loading = signal(true);
  readonly notFound = signal(false);
  readonly loadError = signal('');

  readonly index = signal(0);
  readonly draft = signal('');
  readonly saving = signal(false);
  readonly actionError = signal('');
  readonly reReviewing = signal(false);
  readonly resumeError = signal(false);
  private latestResumeRequest = 0;

  readonly fixes = computed(() => this.review()?.fixes ?? []);
  readonly current = computed<ReviewFix | undefined>(() => this.fixes()[this.index()]);
  readonly isBulletFix = computed(() => Boolean(this.current()?.bulletId && this.current()?.original));
  readonly hasPlaceholder = computed(() => PLACEHOLDER.test(this.draft()));

  readonly currentBullet = computed(() => {
    const bulletId = this.current()?.bulletId;
    const resume = this.resume();
    if (!bulletId || !resume) return null;

    for (const section of resume.content.sections) {
      for (const entry of section.entries) {
        for (const bullet of entry.bullets) {
          if (bullet.id === bulletId) return { sectionId: section.id, text: bullet.text };
        }
      }
    }
    return null;
  });

  readonly bulletMissing = computed(
    () => this.isBulletFix() && this.resume() !== null && this.currentBullet() === null,
  );

  readonly bulletEdited = computed(() => {
    const fix = this.current();
    const bullet = this.currentBullet();
    return fix?.status === 'open' && bullet !== null && bullet.text !== fix.original;
  });

  readonly backToFixes = computed(() => `/reviews/${this.id()}/fix`);

  readonly counts = computed(() => {
    const fixes = this.fixes();
    return {
      applied: fixes.filter((fix) => fix.status === 'applied').length,
      dismissed: fixes.filter((fix) => fix.status === 'dismissed').length,
      open: fixes.filter((fix) => fix.status === 'open').length,
    };
  });
  readonly allResolved = computed(() => this.fixes().length > 0 && this.counts().open === 0);

  ngOnInit(): void {
    this.loadReview();
  }

  loadReview() {
    this.loading.set(true);
    this.notFound.set(false);
    this.loadError.set('');

    this.reviewService.getReview(this.id()).subscribe({
      next: (review) => {
        this.review.set(review);
        this.loadResume(review.resumeId._id);
        const firstOpen = review.fixes.findIndex((fix) => fix.status === 'open');
        this.goTo(firstOpen === -1 ? 0 : firstOpen);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        if (error.status === 404) this.notFound.set(true);
        else this.loadError.set(getErrorMessage(error));
      },
    });
  }

  private loadResume(resumeId: string) {
    const request = ++this.latestResumeRequest;
    this.resumeError.set(false);

    this.resumeService.getResume(resumeId).subscribe({
      next: (resume) => {
        if (request === this.latestResumeRequest) this.resume.set(resume);
      },
      error: () => {
        if (request === this.latestResumeRequest) this.resumeError.set(true);
      },
    });
  }

  retryResume() {
    const review = this.review();
    if (review) this.loadResume(review.resumeId._id);
  }

  goTo(index: number) {
    const fix = this.fixes()[index];
    if (!fix) return;
    this.index.set(index);
    this.draft.set(fix.appliedText ?? fix.suggestion ?? '');
    this.actionError.set('');
  }

  onDraftInput(event: Event) {
    this.draft.set((event.target as HTMLTextAreaElement).value);
  }

  apply() {
    this.run('apply', this.draft());
  }

  skip() {
    this.run('dismiss');
  }

  markDone() {
    this.run('done');
  }

  undo() {
    this.run('reopen', undefined, false);
  }

  private run(action: FixAction, text?: string, advance = true) {
    const review = this.review();
    const fix = this.current();
    if (!review || !fix) return;

    this.saving.set(true);
    this.actionError.set('');

    this.reviewService.updateFix(review._id, fix.id, action, text).subscribe({
      next: ({ fix: updated, contentChanged }) => {
        if (contentChanged) this.loadResume(review.resumeId._id);
        this.review.set({
          ...review,
          fixes: review.fixes.map((item) => (item.id === updated.id ? updated : item)),
        });
        this.saving.set(false);
        if (advance) this.goToNextOpen();
        else this.goTo(this.index());
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.actionError.set(getErrorMessage(error));
      },
    });
  }

  private goToNextOpen() {
    const fixes = this.fixes();
    const start = this.index();
    for (let step = 1; step <= fixes.length; step++) {
      const next = (start + step) % fixes.length;
      if (fixes[next].status === 'open') {
        this.goTo(next);
        return;
      }
    }
    this.goTo(start);
  }

  reReview() {
    const review = this.review();
    if (!review) return;

    this.reReviewing.set(true);
    this.actionError.set('');

    this.reviewService.reviewExisting(review.resumeId._id, review.target).subscribe({
      next: ({ reviewId }) => this.router.navigate(['/reviews', reviewId]),
      error: (error: HttpErrorResponse) => {
        this.reReviewing.set(false);
        this.actionError.set(getErrorMessage(error));
      },
    });
  }
}
