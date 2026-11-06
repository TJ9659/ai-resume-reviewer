import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { ReviewReport } from './review-report';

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
});
