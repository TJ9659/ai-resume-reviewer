import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { ResumeBuilder } from './resume-builder';

describe('ResumeBuilder', () => {
  let component: ResumeBuilder;
  let fixture: ComponentFixture<ResumeBuilder>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ResumeBuilder],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(ResumeBuilder);
    fixture.componentRef.setInput('id', 'abc');
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
