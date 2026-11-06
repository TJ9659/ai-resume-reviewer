import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { API_URL } from '../config/api';
import { ApiResponse } from '../models/api';

export interface LatestReview {
  reviewId: string;
  score: number;
  label: string;
  reviewedAt: string;
}

export type TemplateId = 'classic' | 'modern' | 'traditional';
export type ResumeStatus = 'Draft' | 'Reviewed' | 'Changed since review';

export interface ResumeSummary {
  _id: string;
  title: string;
  templateId: TemplateId;
  contentUpdatedAt: string;
  latestReview?: LatestReview;
}

export interface ResumeStats {
  totalResumes: number;
  averageScore: number | null;
  reviewsCompleted: number;
  lastUpdated: string | null;
}

export const resumeStatus =(resume: ResumeSummary): ResumeStatus => {
  if (!resume.latestReview) return 'Draft';
  return new Date(resume.contentUpdatedAt) > new Date(resume.latestReview.reviewedAt)
    ? 'Changed since review'
    : 'Reviewed';
};

@Injectable({
  providedIn: 'root',
})
export class ResumeService {
  private readonly http = inject(HttpClient);
  private readonly resumeUrl = `${API_URL}/resumes`;

  listResumes(): Observable<ResumeSummary[]> {
    return this.http
      .get<ApiResponse<ResumeSummary[]>>(this.resumeUrl)
      .pipe(map((response) => response.data));
  }

  getStats(): Observable<ResumeStats> {
    return this.http
      .get<ApiResponse<ResumeStats>>(`${this.resumeUrl}/stats`)
      .pipe(map((response) => response.data));
  }

  deleteResume(id: string): Observable<void> {
    return this.http.delete(`${this.resumeUrl}/${id}`).pipe(map(() => undefined));
  }
}
