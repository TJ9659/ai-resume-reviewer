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

export interface ResumeBullet {
  id: string;
  text: string;
}

export interface ResumeEntry {
  id: string;
  title?: string;
  subtitle?: string;
  location?: string;
  dates?: string;
  link?: string;
  linkLabel?: string;
  bullets: ResumeBullet[];
}

export interface ResumeSection {
  id: string;
  heading: string;
  entries: ResumeEntry[];
}

export interface ResumeContent {
  name: string;
  contact: string[];
  sections: ResumeSection[];
}

export interface ResumeDetail extends ResumeSummary {
  content: ResumeContent;
}

export interface ResumeChanges {
  templateId?: TemplateId;
  title?: string;
  content?: ResumeContent;
  contentUpdatedAt?: string;
}

export interface ImportedResume {
  content: ResumeContent;
  contentUpdatedAt: string;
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

  getResume(id: string): Observable<ResumeDetail> {
    return this.http
      .get<ApiResponse<ResumeDetail>>(`${this.resumeUrl}/${id}`)
      .pipe(map((response) => response.data));
  }

  createResume(title: string, templateId: TemplateId): Observable<ResumeSummary> {
    return this.http
      .post<ApiResponse<ResumeSummary>>(this.resumeUrl, { title, templateId })
      .pipe(map((response) => response.data));
  }

  updateResume(id: string, changes: ResumeChanges): Observable<ResumeSummary> {
    return this.http
      .patch<ApiResponse<ResumeSummary>>(`${this.resumeUrl}/${id}`, changes)
      .pipe(map((response) => response.data));
  }

  importResume(id: string, file: File): Observable<ImportedResume> {
    const formData = new FormData();
    formData.append('resume', file);
    return this.http
      .post<ApiResponse<ImportedResume>>(`${this.resumeUrl}/${id}/import`, formData)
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
