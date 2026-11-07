import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

import { ResumePreviewDialog } from './resume-preview-dialog';

describe('ResumePreviewDialog', () => {
  let component: ResumePreviewDialog;
  let fixture: ComponentFixture<ResumePreviewDialog>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ResumePreviewDialog],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(ResumePreviewDialog);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
