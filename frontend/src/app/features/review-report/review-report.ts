import { Component, computed, ElementRef, inject, input, OnInit, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { CATEGORY_LABELS, categoryLabel } from '../../core/constants/categories';
import { getErrorMessage } from '../../core/services/auth';
import { Review, ReviewOptions, ReviewService } from '../../core/services/review';
import { ScoreRing } from '../../shared/components/score-ring/score-ring';
import { ResumePreviewDialog } from '../../shared/components/resume-preview-dialog/resume-preview-dialog';

const TOP_FIX_COUNT = 3;
const GOAL_SCORE = 90;

export interface ScoreGap {
  key: string;
  label: string;
  points: number;
  comment: string;
}

@Component({
  selector: 'app-review-report',
  imports: [DatePipe, RouterLink, ScoreRing, ResumePreviewDialog],
  templateUrl: './review-report.html',
  styleUrl: './review-report.css',
})
export class ReviewReport implements OnInit {
  private readonly reviewService = inject(ReviewService);

  readonly id = input.required<string>();

  readonly review = signal<Review | null>(null);
  readonly options = signal<ReviewOptions | null>(null);
  readonly loading = signal(true);
  readonly notFound = signal(false);
  readonly errorMessage = signal('');
  readonly previewOpen = signal(false);

  private readonly feedbackDialog = viewChild<ElementRef<HTMLDialogElement>>('feedbackDialog');

  readonly categories = computed(() => {
    const categories = this.review()?.categories ?? {};
    return Object.keys(CATEGORY_LABELS)
      .filter((key) => categories[key])
      .map((key) => ({ key, label: categoryLabel(key), ...categories[key] }));
  });

  readonly goal = GOAL_SCORE;

  readonly gaps = computed<ScoreGap[]>(() => {
    const review = this.review();
    const weights = this.options()?.categoryWeights;
    if (!review || !weights || review.score >= GOAL_SCORE) return [];

    const gaps: ScoreGap[] = [];
    for (const category of this.categories()) {
      if (category.score >= GOAL_SCORE) continue;
      const points = Math.round(((weights[category.key] ?? 0) * (GOAL_SCORE - category.score)) / 100);
      if (points < 1) continue;
      gaps.push({ key: category.key, label: category.label, points, comment: category.comment });
    }
    return gaps.sort((a, b) => b.points - a.points);
  });

  readonly resolvedCount = computed(
    () => this.review()?.fixes.filter((fix) => fix.status !== 'open').length ?? 0,
  );

  readonly topFixes = computed(() => this.review()?.fixes.slice(0, TOP_FIX_COUNT) ?? []);

  readonly targetChips = computed(() => {
    const review = this.review();
    const options = this.options();
    if (!review || !options) return [];

    const labelOf = (list: { value: string; label: string }[], value: string) =>
      list.find((option) => option.value === value)?.label ?? value;

    const chips = [
      labelOf(options.jobTypes, review.target.jobType),
      labelOf(options.experienceLevels, review.target.experienceLevel),
    ];
    if (review.target.jobDescription) chips.push('Matched to job description');
    return chips;
  });

  ngOnInit(): void {
    this.loadReview();
  }

  loadReview() {
    this.loading.set(true);
    this.notFound.set(false);
    this.errorMessage.set('');

    forkJoin({
      review: this.reviewService.getReview(this.id()),
      options: this.reviewService.getOptions(),
    }).subscribe({
      next: ({ review, options }) => {
        this.review.set(review);
        this.options.set(options);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        if (error.status === 404) {
          this.notFound.set(true);
        } else {
          this.errorMessage.set(getErrorMessage(error));
        }
      },
    });
  }

  openFeedback() {
    this.feedbackDialog()?.nativeElement.showModal();
  }

  closeFeedback() {
    this.feedbackDialog()?.nativeElement.close();
  }

  onDialogClick(event: MouseEvent) {
    if (event.target === this.feedbackDialog()?.nativeElement) this.closeFeedback();
  }
}
