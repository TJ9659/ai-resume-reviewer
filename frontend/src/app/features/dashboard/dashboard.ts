import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { LucideFileText } from '@lucide/angular';
import { ReviewService, ReviewSummary } from '../../core/services/review';
import { getErrorMessage } from '../../core/services/auth';

@Component({
  selector: 'app-dashboard',
  imports: [DatePipe, RouterLink, LucideFileText],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard implements OnInit {
  private readonly review = inject(ReviewService);

  readonly reviews = signal<ReviewSummary[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal('');

  ngOnInit(): void {
    this.loadReviews();
  }

  loadReviews() {
    this.loading.set(true);
    this.errorMessage.set('');

    this.review.listReviews().subscribe({
      next: (data) => {
        this.reviews.set(data);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.errorMessage.set(getErrorMessage(error));
      },
    });
  }
}
