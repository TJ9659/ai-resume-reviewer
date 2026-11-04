import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-privacy',
  imports: [RouterLink],
  templateUrl: './privacy.html',
})
export class Privacy {
  protected readonly summary = [
    'Your resume is used to give you your review.',
    'It is sent to Google Gemini for AI analysis.',
    'We do not sell your personal information.',
    'You can ask us to delete your data at any time.',
  ];

  protected readonly sections = [
    {
      title: 'What we collect',
      body: 'The resume you upload, any job description you add, and the changes you make. If you create an account, we also keep your email address and a securely scrambled version of your password. Resumes often include your name, contact details and work history.',
    },
    {
      title: 'How we use it',
      body: 'We use your information to review your resume, suggest fixes, run your account, send you account emails such as confirmation links, and answer you when you get in touch.',
    },
    {
      title: 'AI processing',
      body: 'Your resume text and job description are sent to Google Gemini to produce your review. ResuMetric uses Gemini’s free tier, so Google may use this content to improve its products, and people at Google may read it. Please don’t upload anything you wouldn’t want shared this way.',
    },
    {
      title: 'Who we share it with',
      body: 'Only the service providers that run ResuMetric: Google Gemini for AI analysis, Vercel to run the app, MongoDB Atlas to store data, and Resend to send account emails.',
    },
    {
      title: 'How long we keep it',
      body: 'We keep your account and resumes until you ask us to delete them.',
    },
    {
      title: 'Who we are',
      body: 'ResuMetric is a personal portfolio project by an independent developer in Malaysia. It is not a company. If this policy changes, we will update the date at the top.',
    },
  ];
}
