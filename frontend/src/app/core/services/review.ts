import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { API_URL } from '../config/api';
import { ApiResponse } from '../models/api';
import { map, Observable } from 'rxjs';

export interface SampleFix {
  title: string;
  hint: string;
}

export interface SampleResult{
  score: number;
  label: string;
  categories: Record<string, number>
  fixes: SampleFix[];
  fixCount: number;
}

@Injectable({
  providedIn: 'root',
})

export class ReviewService {
  private readonly http = inject(HttpClient);
  private readonly reviewUrl = `${API_URL}/reviews`

  analyzeSample(file : File): Observable<SampleResult>{
    const form = new FormData();
    form.append('resume', file);

    return this.http.post<ApiResponse<SampleResult>>(`${this.reviewUrl}/sample`, form).pipe(map((response) => response.data));
  }

}
