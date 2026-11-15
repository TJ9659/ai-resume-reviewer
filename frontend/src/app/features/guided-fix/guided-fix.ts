import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { LucideCheck } from '@lucide/angular';
import { getErrorMessage } from '../../core/services/auth';
import { findTarget } from '../../core/resume/edit-targets';
import { FixAction, FixEdit, Review, ReviewFix, ReviewService } from '../../core/services/review';
import { ResumeDetail, ResumeService } from '../../core/services/resume';
import { ResumePreview } from '../../shared/components/resume-preview/resume-preview';

const PLACEHOLDER = /\[[^\]]+\]/;

interface EditRow {
  edit: FixEdit;
  label: string;
  now: string;
  missing: boolean;
  changed: boolean;
  hasPlaceholder: boolean;
  highlightId?: string;
  step?: string;
}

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
  readonly drafts = signal<string[]>([]);
  readonly selected = signal<boolean[]>([]);
  readonly saving = signal(false);
  readonly actionError = signal('');
  readonly reReviewing = signal(false);
  readonly resumeError = signal(false);
  private latestResumeRequest = 0;

  readonly fixes = computed(() => this.review()?.fixes ?? []);
  readonly current = computed<ReviewFix | undefined>(() => this.fixes()[this.index()]);
  readonly isOpen = computed(() => this.current()?.status === 'open');

  readonly rows = computed<EditRow[]>(() => {
    const fix = this.current();
    const resume = this.resume();
    if (!fix) return [];

    const rows: EditRow[] = [];
    fix.edits.forEach((edit, index) => {
      const expected = edit.applied ? edit.appliedText : edit.original;
      const found = resume ? findTarget(resume.content, edit.target, expected) : null;
      const personal = edit.target.kind === 'name' || edit.target.kind === 'contact';
      const missing = resume !== null && found === null && !edit.applied;
      const now = found ? found.text : edit.original;
      rows.push({
        edit,
        label: found?.label ?? 'Part of your resume',
        now,
        missing,
        changed: fix.status === 'open' && found !== null && found.text !== edit.original,
        hasPlaceholder: edit.action !== 'remove' && PLACEHOLDER.test(this.drafts()[index] ?? ''),
        highlightId: found?.highlightId,
        step: personal ? 'personal' : found?.sectionId,
      });
    });
    return rows;
  });

  readonly highlightIds = computed(() => {
    const ids: string[] = [];
    for (const row of this.rows()) {
      if (row.highlightId) ids.push(row.highlightId);
    }
    return ids;
  });

  readonly builderStep = computed(() => {
    for (const row of this.rows()) {
      if (row.step) return row.step;
    }
    return null;
  });

  readonly chosen = computed(() => {
    const chosen: number[] = [];
    this.rows().forEach((row, index) => {
      if (this.selected()[index] && !row.missing) chosen.push(index);
    });
    return chosen;
  });

  readonly canApply = computed(() => {
    const chosen = this.chosen();
    if (!chosen.length) return false;
    for (const index of chosen) {
      const row = this.rows()[index];
      if (row.edit.action !== 'remove' && !this.drafts()[index]?.trim()) return false;
      if (row.hasPlaceholder) return false;
    }
    return true;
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

    const drafts: string[] = [];
    const selected: boolean[] = [];
    for (const edit of fix.edits) {
      drafts.push(edit.appliedText ?? edit.suggestion ?? '');
      selected.push(fix.status === 'open' ? true : edit.applied);
    }
    this.drafts.set(drafts);
    this.selected.set(selected);
    this.actionError.set('');
  }

  chooseOption(index: number, text: string) {
    const drafts = [...this.drafts()];
    drafts[index] = text;
    this.drafts.set(drafts);
  }

  choiceEnding(original: string, choice: string) {
    const start = original.replace(/[\s.;,]+$/, '');
    if (choice.startsWith(start) && choice.length > start.length) return `…${choice.slice(start.length)}`;
    return choice;
  }

  onDraftInput(index: number, event: Event) {
    const drafts = [...this.drafts()];
    drafts[index] = (event.target as HTMLTextAreaElement).value;
    this.drafts.set(drafts);
  }

  toggle(index: number, event: Event) {
    const selected = [...this.selected()];
    selected[index] = (event.target as HTMLInputElement).checked;
    this.selected.set(selected);
  }

  apply() {
    if (!this.canApply()) return;
    this.run('apply', { selected: this.chosen(), texts: this.drafts() });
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

  private run(action: FixAction, changes?: { selected: number[]; texts: string[] }, advance = true) {
    const review = this.review();
    const fix = this.current();
    if (!review || !fix) return;

    this.saving.set(true);
    this.actionError.set('');

    this.reviewService.updateFix(review._id, fix.id, action, changes).subscribe({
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
