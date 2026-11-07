import { Injectable } from '@angular/core';
import type { TDocumentDefinitions } from 'pdfmake/interfaces';
import type { ResumeContent, TemplateId } from '../services/resume';
import { classicTemplate, TemplateOptions } from './classic-template';

type PdfMake = typeof import('pdfmake/build/pdfmake');
type Template = (content: ResumeContent, options?: TemplateOptions) => TDocumentDefinitions;

const TEMPLATES: Partial<Record<TemplateId, Template>> = {
  classic: classicTemplate,
};

const unwrap = <T>(module: T | { default: T }): T =>
  (module as { default?: T }).default ?? (module as T);

@Injectable({ providedIn: 'root' })
export class PdfService {
  private pdfMake?: Promise<PdfMake>;

  async getBlob(content: ResumeContent, templateId: TemplateId, options?: TemplateOptions) {
    const pdfMake = await this.load();
    return pdfMake.createPdf(this.document(content, templateId, options)).getBlob();
  }

  async download(content: ResumeContent, templateId: TemplateId, fileName: string) {
    const pdfMake = await this.load();
    await pdfMake.createPdf(this.document(content, templateId)).download(`${fileName}.pdf`);
  }

  private document(content: ResumeContent, templateId: TemplateId, options?: TemplateOptions) {
    const template = TEMPLATES[templateId] ?? classicTemplate;
    return template(content, options);
  }

  private load() {
    this.pdfMake ??= Promise.all([
      import('pdfmake/build/pdfmake'),
      import('pdfmake/build/standard-fonts/Times'),
    ]).then(([pdfMakeModule, timesModule]) => {
      const pdfMake = unwrap<PdfMake>(pdfMakeModule);
      pdfMake.addFontContainer(unwrap(timesModule));
      return pdfMake;
    });
    return this.pdfMake;
  }
}
