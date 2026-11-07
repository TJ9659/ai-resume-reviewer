import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ResumePreview } from './resume-preview';

describe('ResumePreview', () => {
  let component: ResumePreview;
  let fixture: ComponentFixture<ResumePreview>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ResumePreview],
    }).compileComponents();

    fixture = TestBed.createComponent(ResumePreview);
    fixture.componentRef.setInput('content', { name: 'Alex Tan', contact: [], sections: [] });
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
