import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ResumeDropzone } from './resume-dropzone';

describe('ResumeDropzone', () => {
  let component: ResumeDropzone;
  let fixture: ComponentFixture<ResumeDropzone>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ResumeDropzone],
    }).compileComponents();

    fixture = TestBed.createComponent(ResumeDropzone);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
