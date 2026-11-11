import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ResumePreview } from './resume-preview';
import { PdfService } from '../../../core/pdf/pdf.service';
import { PdfRendererService } from '../../../core/pdf/pdf-renderer.service';

describe('ResumePreview', () => {
  let component: ResumePreview;
  let fixture: ComponentFixture<ResumePreview>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ResumePreview],
      providers: [
        { provide: PdfService, useValue: { getBlob: async () => new Blob() } },
        { provide: PdfRendererService, useValue: { renderPages: async () => [] } },
      ],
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
