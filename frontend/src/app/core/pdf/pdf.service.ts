import { Injectable } from '@angular/core';
import type { ResumeContent, TemplateId } from '../services/resume';
import { buildResume, TemplateOptions } from './resume-template';
import { TEMPLATE_THEMES } from './templates';
import { printableContent } from './unsupported-scripts';

type PdfMake = typeof import('pdfmake/build/pdfmake');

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
    const theme = TEMPLATE_THEMES[templateId] ?? TEMPLATE_THEMES.classic;
    return buildResume(theme, printableContent(content), options);
  }

  private load() {
    this.pdfMake ??= Promise.all([
      import('pdfmake/build/pdfmake'),
      import('pdfmake/build/standard-fonts/Times'),
      import('pdfmake/build/standard-fonts/Helvetica'),
    ]).then(([pdfMakeModule, timesModule, helveticaModule]) => {
      const pdfMake = unwrap<PdfMake>(pdfMakeModule);
      pdfMake.addFontContainer(unwrap(timesModule));
      pdfMake.addFontContainer(unwrap(helveticaModule));
      return pdfMake;
    });
    return this.pdfMake;
  }
}
