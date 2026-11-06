import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ScoreRing } from '../../shared/components/score-ring/score-ring';

@Component({
  selector: 'app-home',
  imports: [RouterLink, ScoreRing],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  protected readonly scoreItems = [
    { title: 'Impact', description: 'Results, not duties' },
    { title: 'Keywords', description: 'Fit with the job' },
    { title: 'Clarity', description: 'Plain, direct writing' },
    { title: 'Structure', description: 'Easy to scan' },
  ];

  protected readonly steps = [
    {
      number: 1,
      title: 'Upload',
      description: 'Add your resume, and the job description if you have one.',
    },
    {
      number: 2,
      title: 'Review',
      description: 'AI reads every line and scores what a hiring team looks for.',
    },
    {
      number: 3,
      title: 'Improve',
      description: 'Get specific rewrites, ordered by what matters most.',
    },
  ];
}
