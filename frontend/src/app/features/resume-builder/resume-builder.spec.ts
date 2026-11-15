import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { ResumeBuilder } from './resume-builder';
import type { ResumeDetail } from '../../core/services/resume';

const resume = (contentUpdatedAt: string, name = 'Daniel Wong'): ResumeDetail => ({
  _id: 'abc',
  title: 'Daniel Wong',
  templateId: 'classic',
  contentUpdatedAt,
  content: {
    name,
    contact: [],
    sections: [{ id: 's1', heading: 'Experience', entries: [] }],
  },
});

describe('ResumeBuilder', () => {
  let component: ResumeBuilder;
  let fixture: ComponentFixture<ResumeBuilder>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ResumeBuilder],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(ResumeBuilder);
    fixture.componentRef.setInput('id', 'abc');
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    await fixture.whenStable();
    http.expectOne('/api/resumes/abc').flush({ success: true, data: resume('2026-11-16T01:00:00.000Z') });
  });

  const edit = (name: string) => {
    component.content.update((content) => (content ? { ...content, name } : content));
    component.markChanged();
    component.save();
  };

  it('sends the time it loaded, then the time each save returned', () => {
    edit('Daniel Wong Jr');
    const first = http.expectOne({ method: 'PATCH', url: '/api/resumes/abc' });
    expect(first.request.body.contentUpdatedAt).toBe('2026-11-16T01:00:00.000Z');
    first.flush({ success: true, data: { ...resume('2026-11-16T01:05:00.000Z'), content: undefined } });

    edit('Daniel Wong');
    const second = http.expectOne({ method: 'PATCH', url: '/api/resumes/abc' });
    expect(second.request.body.contentUpdatedAt).toBe('2026-11-16T01:05:00.000Z');
  });

  it('stops saving when the resume changed somewhere else, and reload starts fresh', async () => {
    edit('Daniel Wong Jr');
    http
      .expectOne({ method: 'PATCH', url: '/api/resumes/abc' })
      .flush({ success: false, message: 'Changed elsewhere' }, { status: 409, statusText: 'Conflict' });

    expect(component.saveState()).toBe('conflict');
    edit('Daniel W.');
    http.expectNone({ method: 'PATCH', url: '/api/resumes/abc' });

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Changed somewhere else');

    component.load();
    http.expectOne('/api/resumes/abc').flush({ success: true, data: resume('2026-11-16T01:10:00.000Z', 'Daniel Wong CV') });
    expect(component.saveState()).toBe('saved');
    expect(component.content()?.name).toBe('Daniel Wong CV');

    edit('Daniel Wong');
    const next = http.expectOne({ method: 'PATCH', url: '/api/resumes/abc' });
    expect(next.request.body.contentUpdatedAt).toBe('2026-11-16T01:10:00.000Z');
  });
});
