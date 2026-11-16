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
    'It is sent to Google Gemini for AI analysis, with your contact details swapped for placeholders first.',
    'We do not sell your personal information.',
    'You can delete your account and everything in it yourself, at any time.',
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
      body: 'Your resume text and job description are sent to Google Gemini to produce your review. Before anything is sent, we replace your email addresses, phone numbers, profile links and street address with placeholders such as [EMAIL_1], and put the real details back when the review comes back. We also replace your name when we can find it: always for resumes made in the builder, and for uploaded files when the name is the first line. The rest of your resume, such as your work history, is sent as written. ResuMetric uses Gemini’s free tier, so Google may use this content to improve its products, and people at Google may read it. Please don’t upload anything you wouldn’t want shared this way.',
    },
    {
      title: 'Who we share it with',
      body: 'Only the service providers that run ResuMetric: Google Gemini for AI analysis, Vercel to run the app, MongoDB Atlas to store data, and Google (Gmail) to send account emails.',
    },
    {
      title: 'How long we keep it',
      body: 'We keep your account, resumes and reviews until you delete them. Deleting your account from the dashboard removes all of it straight away. Accounts that are never confirmed are deleted automatically about two days after sign-up. We don’t keep copies of the files you upload; only the text we read from them is saved.',
    },
    {
      title: 'Who we are',
      body: 'ResuMetric is a personal portfolio project by an independent developer in Malaysia. It is not a company. If this policy changes, we will update the date at the top.',
    },
  ];
}
