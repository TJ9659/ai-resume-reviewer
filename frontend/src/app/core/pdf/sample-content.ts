import type { ResumeContent } from '../services/resume';

export const SAMPLE_CONTENT: ResumeContent = {
  name: 'Alex Tan',
  contact: ['Kuala Lumpur', 'alex.tan@email.com', '+60 12-345 6789', 'linkedin.com/in/alextan'],
  sections: [
    {
      id: 's1',
      heading: 'Education',
      entries: [
        {
          id: 's1e1',
          title: 'Bachelor of Computer Science',
          subtitle: 'Universiti Malaya',
          location: 'Kuala Lumpur',
          dates: 'Sep 2019 – Jul 2023',
          bullets: [],
        },
      ],
    },
    {
      id: 's2',
      heading: 'Experience',
      entries: [
        {
          id: 's2e1',
          title: 'Software Engineer',
          subtitle: 'Grab',
          location: 'Kuala Lumpur',
          dates: 'Aug 2023 – Present',
          bullets: [
            { id: 'b1', text: 'Built a payments retry service in Go that cut failed checkouts by 18%' },
            { id: 'b2', text: 'Moved 40 cron jobs to a queue, reducing nightly run time from 3 hours to 25 minutes' },
            { id: 'b3', text: 'Mentored 2 interns who both received return offers' },
          ],
        },
        {
          id: 's2e2',
          title: 'Software Engineering Intern',
          subtitle: 'Shopee',
          location: 'Kuala Lumpur',
          dates: 'May 2022 – Aug 2022',
          bullets: [
            { id: 'b4', text: 'Added search filters to the seller dashboard used by 30,000 sellers' },
            { id: 'b5', text: 'Wrote integration tests that raised coverage from 54% to 81%' },
          ],
        },
      ],
    },
    {
      id: 's3',
      heading: 'Projects',
      entries: [
        {
          id: 's3e1',
          title: 'Kopi Finder',
          subtitle: 'Angular, Express, MongoDB',
          dates: '2023',
          link: 'github.com/alextan/kopi-finder',
          bullets: [
            { id: 'b6', text: 'Built a map of 500 local coffee shops with reviews and opening hours' },
            { id: 'b7', text: 'Reached 2,000 monthly users after sharing it on Reddit' },
          ],
        },
      ],
    },
    {
      id: 's4',
      heading: 'Skills',
      entries: [
        { id: 's4e1', title: 'Languages', bullets: [{ id: 'b8', text: 'TypeScript, Go, Python, SQL' }] },
        { id: 's4e2', title: 'Tools', bullets: [{ id: 'b9', text: 'Angular, Node.js, PostgreSQL, Docker, AWS' }] },
      ],
    },
  ],
};
