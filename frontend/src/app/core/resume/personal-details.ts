import type { ResumeContent } from '../services/resume';

export interface PersonalDetails {
  firstName: string;
  lastName: string;
  location: string;
  email: string;
  phone: string;
  linkedin: string;
  website: string;
  other: string[];
}

const EMAIL = /@/;
const PHONE = /^\+?[\d\s\-().]{7,}$/;
const LINKEDIN = /linkedin\./i;
export const WEBSITE = /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i;

export const readPersonalDetails = (content: ResumeContent): PersonalDetails => {
  const details: PersonalDetails = {
    firstName: '',
    lastName: '',
    location: '',
    email: '',
    phone: '',
    linkedin: '',
    website: '',
    other: [],
  };

  const words = content.name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    details.firstName = words[0];
  } else if (words.length > 1) {
    details.lastName = words[words.length - 1];
    details.firstName = words.slice(0, -1).join(' ');
  }

  for (const item of content.contact) {
    if (!details.email && EMAIL.test(item)) {
      details.email = item;
    } else if (!details.phone && PHONE.test(item)) {
      details.phone = item;
    } else if (!details.linkedin && LINKEDIN.test(item)) {
      details.linkedin = item;
    } else if (!details.website && WEBSITE.test(item)) {
      details.website = item;
    } else if (!details.location && !EMAIL.test(item) && !WEBSITE.test(item)) {
      details.location = item;
    } else {
      details.other.push(item);
    }
  }

  return details;
};

export const writePersonalDetails = (content: ResumeContent, details: PersonalDetails) => {
  content.name = `${details.firstName.trim()} ${details.lastName.trim()}`.trim();

  const contact = [
    details.location,
    details.email,
    details.phone,
    details.linkedin,
    details.website,
    ...details.other,
  ];

  content.contact = [];
  for (const item of contact) {
    if (item.trim()) content.contact.push(item.trim());
  }
};
