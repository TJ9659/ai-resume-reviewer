import argon2 from "argon2";
import JSZip from "jszip";
import request from "supertest";
import { app } from "../app";
import { UserModel } from "../models/auth.model";

export const PASSWORD = "correct-horse-battery";

export const signedInAgent = async (email: string) => {
  await UserModel.create({ email, passwordHash: await argon2.hash(PASSWORD), emailVerified: true });

  const agent = request.agent(app);
  const res = await agent.post("/api/auth/login").send({ email, password: PASSWORD });
  if (res.status !== 200) throw new Error(`Test login failed with ${res.status}`);
  return agent;
};

const CONTENT_TYPES = `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
const RELS = `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;

export interface DocxLink {
  text: string;
  label: string;
  url: string;
}

const run = (text: string) => `<w:r><w:t xml:space="preserve">${text}</w:t></w:r>`;

export const makeDocx = async (lines: (string | DocxLink)[]) => {
  let paragraphs = "";
  let rels = "";
  lines.forEach((line, index) => {
    if (typeof line === "string") {
      paragraphs += `<w:p>${run(line)}</w:p>`;
      return;
    }
    const id = `rIdLink${index}`;
    rels += `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${line.url}" TargetMode="External"/>`;
    paragraphs += `<w:p>${run(line.text)}<w:hyperlink r:id="${id}">${run(line.label)}</w:hyperlink></w:p>`;
  });

  const zip = new JSZip();
  zip.file("[Content_Types].xml", CONTENT_TYPES);
  zip.file("_rels/.rels", RELS);
  zip.file(
    "word/_rels/document.xml.rels",
    `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`,
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${paragraphs}</w:body></w:document>`,
  );
  return zip.generateAsync({ type: "nodebuffer" });
};

export const RESUME_LINES = [
  "Daniel Wong",
  "daniel.wong@gmail.com | +60 12-345 6789 | github.com/danielwong | Kuala Lumpur",
  "EXPERIENCE",
  "Software Engineer, Acme | 2021 - 2023",
  "Built a dashboard used by 2,000 people",
  "Worked on the login page",
];

const category = (score: number) => ({ score, comment: "Fine." });

export const fakeReviewReply = () => ({
  resume: {
    name: "[NAME_1]",
    contact: ["[EMAIL_1]", "[PHONE_1]", "[LINK_1 github.com]", "Kuala Lumpur"],
    sections: [
      {
        id: "s1",
        heading: "EXPERIENCE",
        entries: [
          {
            id: "e1",
            title: "Software Engineer",
            subtitle: "Acme",
            dates: "2021 - 2023",
            bullets: [
              { id: "b1", text: "Built a dashboard used by 2,000 people" },
              { id: "b2", text: "Worked on the login page" },
            ],
          },
        ],
      },
    ],
  },
  categories: {
    impact: category(70),
    relevance: category(70),
    actionVerbs: category(60),
    structure: category(80),
    brevity: category(80),
    language: category(80),
    contact: category(90),
  },
  fixes: [
    {
      title: "Start with a strong verb",
      hint: "This bullet opens with a weak phrase.",
      edits: [
        { kind: "bullet", action: "rewrite", bulletId: "b2", text: "Rebuilt the login page, cutting sign-in errors by [X]%" },
      ],
    },
    {
      title: "Tidy the header",
      hint: "The title, heading and contact line need small fixes.",
      edits: [
        { kind: "field", action: "rewrite", entryId: "e1", field: "title", text: "Senior Software Engineer" },
        { kind: "heading", action: "rewrite", sectionId: "s1", text: "Experience" },
        { kind: "contact", action: "remove", contactIndex: 3 },
      ],
    },
    {
      title: "Add a summary",
      hint: "A two-line summary helps recruiters place you.",
      edits: [],
    },
  ],
  results: [] as { bulletId: string; options: string[] }[],
});
