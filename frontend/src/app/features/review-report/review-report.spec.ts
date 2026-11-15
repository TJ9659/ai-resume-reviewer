import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { ReviewReport } from './review-report';
import type { Review, ReviewOptions } from '../../core/services/review';

describe('ReviewReport', () => {
  let component: ReviewReport;
  let fixture: ComponentFixture<ReviewReport>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReviewReport],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(ReviewReport);
    fixture.componentRef.setInput('id', 'abc');
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  const weights = { impact: 20, relevance: 20, actionVerbs: 15, structure: 15, brevity: 10, language: 10, contact: 10 };
  const reviewWith = (score: number, categories: Record<string, number>) =>
    ({
      score,
      fixes: [],
      categories: Object.fromEntries(Object.entries(categories).map(([key, value]) => [key, { score: value, comment: `${key} note` }])),
    }) as unknown as Review;

  it('lists what stands between the score and 90, biggest gain first', () => {
    component.options.set({ jobTypes: [], experienceLevels: [], categoryWeights: weights } as ReviewOptions);
    component.review.set(reviewWith(78, { impact: 65, relevance: 75, actionVerbs: 70, structure: 85, brevity: 90, contact: 88 }));

    expect(component.gaps().map((gap) => [gap.key, gap.points])).toEqual([
      ['impact', 5],
      ['relevance', 3],
      ['actionVerbs', 3],
      ['structure', 1],
    ]);
  });

  it('shows nothing left once the score is 90 or more', () => {
    component.options.set({ jobTypes: [], experienceLevels: [], categoryWeights: weights } as ReviewOptions);
    component.review.set(reviewWith(91, { impact: 85 }));

    expect(component.gaps()).toEqual([]);
  });
});
