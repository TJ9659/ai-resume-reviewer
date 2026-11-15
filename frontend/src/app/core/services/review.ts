import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { API_URL } from '../config/api';
import { ApiResponse } from '../models/api';
import { map, Observable } from 'rxjs';

export interface SampleFix {
  title: string;
  hint: string;
}

export interface SampleResult {
  score: number;
  label: string;
  categories: Record<string, number>;
  fixes: SampleFix[];
  fixCount: number;
}

export interface SelectOption {
  value: string;
  label: string;
}

export interface ReviewOptions {
  jobTypes: SelectOption[];
  experienceLevels: SelectOption[];
  categoryWeights: Record<string, number>;
}

export interface ReviewTarget {
  jobType: string;
  experienceLevel: string;
  jobDescription?: string;
}

export interface CreatedReview {
  resumeId: string;
  reviewId: string;
}

export type FixStatus = 'open' | 'applied' | 'dismissed';

export type EditKind = 'bullet' | 'field' | 'heading' | 'name' | 'contact' | 'entry' | 'section';
export type EntryField = 'title' | 'subtitle' | 'location' | 'dates' | 'link';

export interface EditTarget {
  kind: EditKind;
  bulletId?: string;
  entryId?: string;
  sectionId?: string;
  field?: EntryField;
  index?: number;
}

export interface FixEdit {
  target: EditTarget;
  action: 'rewrite' | 'remove' | 'add';
  original: string;
  suggestion?: string;
  choices?: string[];
  applied: boolean;
  appliedText?: string;
}

export interface ReviewFix {
  id: string;
  title: string;
  hint: string;
  edits: FixEdit[];
  status: FixStatus;
}

export type FixAction = 'apply' | 'dismiss' | 'done' | 'reopen';

export interface FixUpdate {
  fix: ReviewFix;
  contentChanged: boolean;
}

export interface CategoryFeedback {
  score: number;
  comment: string;
}

export interface Review {
  _id: string;
  resumeId: { _id: string; title: string };
  target: ReviewTarget;
  score: number;
  label: string;
  categories: Record<string, CategoryFeedback>;
  fixes: ReviewFix[];
  createdAt: string;
}

@Injectable({
  providedIn: 'root',
})
export class ReviewService {
  private readonly http = inject(HttpClient);
  private readonly reviewUrl = `${API_URL}/reviews`;
  private readonly resumeUrl = `${API_URL}/resumes`;

  analyzeSample(file: File): Observable<SampleResult> {
    const form = new FormData();
    form.append('resume', file);

    return this.http
      .post<ApiResponse<SampleResult>>(`${this.reviewUrl}/sample`, form)
      .pipe(map((response) => response.data));
  }

  getOptions(): Observable<ReviewOptions> {
    return this.http
      .get<ApiResponse<ReviewOptions>>(`${this.reviewUrl}/options`)
      .pipe(map((response) => response.data));
  }

  getReview(id: string): Observable<Review> {
    return this.http
      .get<ApiResponse<Review>>(`${this.reviewUrl}/${id}`)
      .pipe(map((response) => response.data));
  }

  updateFix(
    reviewId: string,
    fixId: string,
    action: FixAction,
    changes?: { selected: number[]; texts: string[] },
  ): Observable<FixUpdate> {
    return this.http
      .patch<ApiResponse<FixUpdate>>(`${this.reviewUrl}/${reviewId}/fixes/${fixId}`, { action, ...changes })
      .pipe(map((response) => response.data));
  }

  reviewUpload(file: File, target: ReviewTarget): Observable<CreatedReview> {
    const form = new FormData();
    form.append('resume', file);
    form.append('jobType', target.jobType);
    form.append('experienceLevel', target.experienceLevel);
    if (target.jobDescription) form.append('jobDescription', target.jobDescription);

    return this.http
      .post<ApiResponse<CreatedReview>>(this.reviewUrl, form)
      .pipe(map((response) => response.data));
  }

  reviewExisting(resumeId: string, target: ReviewTarget): Observable<CreatedReview> {
    return this.http
      .post<ApiResponse<CreatedReview>>(`${this.resumeUrl}/${resumeId}/reviews`, target)
      .pipe(map((response) => response.data));
  }
}
