import { describe, expect, it } from "vitest";
import { cleanReviewFixes } from "./review-output.service";
import { cleanResume, contentIds, removeBullets } from "./resume-copy.service";
import { IResumeContent } from "../models/resume.model";
import { ExperienceLevel } from "../constants/targets";

const geminiResume = {
  name: "Daniel Wong",
  contact: ["", "daniel@mail.com", "Kuala Lumpur"],
  sections: [
    {
      id: "s1",
      heading: "Experiance",
      entries: [
        {
          id: "e1",
          title: "Sofware Engineer",
          bullets: [
            { id: "b1", text: "" },
            { id: "b2", text: "Worked on login" },
            { id: "b3", text: "Led a team of 10" },
          ],
        },
      ],
    },
  ],
};

describe("cleanResume links", () => {
  it("keeps the address from a link, and drops a label saved as a link", () => {
    const { resume } = cleanResume({
      name: "Daniel Wong",
      contact: [],
      sections: [
        {
          heading: "Projects",
          entries: [
            { title: "Lost and Found System", link: "https://github.com/danielwong/lost-and-found", bullets: [] },
            { title: "Stock Market Application", link: "[GitHub Link]", bullets: [] },
            { title: "Digital Wallet", link: "GitHub Link", bullets: [] },
            { title: "Lost and Found", link: "[GitHub Link] https://github.com/danielwong/found", bullets: [] },
            { title: "Unrestored", link: "[GitHub Link] [LINK_4 github.com]", bullets: [] },
          ],
        },
      ],
    });

    expect(resume.sections[0].entries.map((entry) => entry.link)).toEqual([
      "https://github.com/danielwong/lost-and-found",
      undefined,
      undefined,
      "https://github.com/danielwong/found",
      undefined,
    ]);
  });
});

describe("cleanResume ids", () => {
  it("maps Gemini's ids and contact positions to ours", () => {
    const { resume, ids } = cleanResume(geminiResume);

    expect(ids.sections.get("s1")).toBe("s1");
    expect(ids.entries.get("e1")).toBe("s1e1");
    expect(ids.bullets.get("b2")?.id).toBe("b1");
    expect(ids.contacts.get(2)).toBe(1);
    expect(resume.contact).toEqual(["daniel@mail.com", "Kuala Lumpur"]);
  });
});

describe("cleanResume puts the role or degree in the title", () => {
  const entriesOf = (heading: string, entries: Record<string, unknown>[]) =>
    cleanResume({ name: "Daniel Wong", contact: [], sections: [{ id: "s1", heading, entries: entries.map((entry, index) => ({ id: `e${index + 1}`, bullets: [], ...entry })) }] })
      .resume.sections[0].entries.map((entry) => [entry.title, entry.subtitle]);

  it("swaps a school or organisation written before the degree or role", () => {
    expect(entriesOf("Education", [{ title: "Royal Holloway London", subtitle: "Computer Science and Management" }])).toEqual([
      ["Computer Science and Management", "Royal Holloway London"],
    ]);
    expect(
      entriesOf("Employment", [
        { title: "London Disabled Pupils Forum", subtitle: "Web-master" },
        { title: "Royal Holloway union bar" },
        { title: "Software Engineer", subtitle: "Grab" },
      ]),
    ).toEqual([
      ["Web-master", "London Disabled Pupils Forum"],
      [undefined, "Royal Holloway union bar"],
      ["Software Engineer", "Grab"],
    ]);
  });

  it("leaves projects and skills alone", () => {
    expect(entriesOf("Projects", [{ title: "Student Union App", subtitle: "Angular, Express" }])).toEqual([
      ["Student Union App", "Angular, Express"],
    ]);
  });
});

describe("cleanReviewFixes", () => {
  const setup = () => {
    const parsed = cleanResume(geminiResume);
    const made = parsed.resume.sections[0].entries[0].bullets.filter((bullet) => bullet.text.startsWith("Led"));
    return removeBullets(parsed.resume, parsed.ids, made);
  };

  it("keeps valid edits and reads the original from our content", () => {
    const { content, ids } = setup();

    const fixes = cleanReviewFixes(
      [
        {
          title: "Fix spelling",
          hint: "Two typos.",
          edits: [
            { kind: "heading", action: "rewrite", sectionId: "s1", text: "Experience" },
            { kind: "field", action: "rewrite", entryId: "e1", field: "title", text: "Software Engineer" },
            { kind: "contact", action: "remove", contactIndex: 2 },
          ],
        },
      ],
      ids,
      content,
    );

    expect(fixes[0].edits.map((edit) => [edit.target, edit.original])).toEqual([
      [{ kind: "heading", sectionId: "s1" }, "Experiance"],
      [{ kind: "field", entryId: "s1e1", field: "title" }, "Sofware Engineer"],
      [{ kind: "contact", index: 1 }, "Kuala Lumpur"],
    ]);
  });

  it("drops a fix whose only edit points at a removed bullet", () => {
    const { content, ids } = setup();

    const fixes = cleanReviewFixes(
      [
        { title: "Team size", hint: "Say how big.", edits: [{ kind: "bullet", action: "rewrite", bulletId: "b3", text: "Led 10" }] },
        { title: "Add a summary", hint: "Helps recruiters.", edits: [] },
      ],
      ids,
      content,
    );

    expect(fixes.map((fix) => fix.title)).toEqual(["Add a summary"]);
    expect(fixes[0].id).toBe("f1");
  });

  it("drops unchanged rewrites, wrong actions and targets used by an earlier fix", () => {
    const { content, ids } = setup();

    const fixes = cleanReviewFixes(
      [
        { title: "Verb", hint: "Weak.", edits: [{ kind: "bullet", action: "rewrite", bulletId: "b2", text: "Built login" }] },
        {
          title: "Again",
          hint: "Same bullet.",
          edits: [
            { kind: "bullet", action: "rewrite", bulletId: "b2", text: "Rebuilt login" },
            { kind: "heading", action: "remove", sectionId: "s1" },
            { kind: "name", action: "rewrite", text: "Daniel Wong" },
          ],
        },
      ],
      ids,
      content,
    );

    expect(fixes).toHaveLength(1);
    expect(fixes[0].edits[0].suggestion).toBe("Built login");
  });

  it("never lets Gemini edit an email or phone, or remove a whole Education section", () => {
    const content: IResumeContent = {
      name: "Daniel Wong",
      contact: ["daniel.wong@mail.com", "012-345 6789", "Age: 22"],
      sections: [
        { id: "s1", heading: "Education", entries: [{ id: "s1e1", title: "BSc Computer Science", subtitle: "Universiti Malaya", dates: "2019 – 2023", bullets: [] }] },
        { id: "s2", heading: "Hobbies", entries: [{ id: "s2e1", bullets: [{ id: "b1", text: "Badminton" }] }] },
      ],
    };

    const fixes = cleanReviewFixes(
      [
        {
          title: "Tidy contact",
          hint: "Remove extras.",
          edits: [
            { kind: "contact", action: "remove", contactIndex: 0 },
            { kind: "contact", action: "rewrite", contactIndex: 1, text: "0123456789" },
            { kind: "contact", action: "remove", contactIndex: 2 },
          ],
        },
        { title: "Drop school", hint: "Not needed.", edits: [{ kind: "section", action: "remove", sectionId: "s1" }] },
        { title: "Drop hobbies", hint: "Not needed.", edits: [{ kind: "section", action: "remove", sectionId: "s2" }] },
      ],
      contentIds(content),
      content,
    );

    expect(fixes.map((fix) => [fix.title, fix.edits.map((edit) => edit.original)])).toEqual([
      ["Tidy contact", ["Age: 22"]],
      ["Drop hobbies", ["Hobbies"]],
    ]);
  });

  it("adds a fix for a repeated phone number", () => {
    const content: IResumeContent = {
      name: "Daniel Wong",
      contact: ["daniel.wong@mail.com", "012-345 6789", "Kuala Lumpur", "0123456789"],
      sections: [],
    };

    const fixes = cleanReviewFixes([], contentIds(content), content);

    expect(fixes).toHaveLength(1);
    expect(fixes[0].hint).toBe("Your phone number is listed twice.");
    expect(fixes[0].edits.map((edit) => edit.target)).toEqual([{ kind: "contact", index: 3 }]);
  });

  it("keeps one number when two phones share one contact item", () => {
    const content: IResumeContent = {
      name: "Daniel Wong",
      contact: ["daniel.wong@mail.com", "Tel (h) 0208 258 3652 (m): 07899 670567"],
      sections: [],
    };

    const [fix] = cleanReviewFixes([], contentIds(content), content);

    expect(fix.title).toBe("List one phone number");
    expect(fix.edits.map((edit) => [edit.action, edit.suggestion])).toEqual([["rewrite", "0208 258 3652"]]);
  });

  it("keeps the degree CGPA for students and juniors, but lets it go at mid level", () => {
    const content: IResumeContent = {
      name: "Daniel Wong",
      contact: [],
      sections: [
        {
          id: "s1",
          heading: "Education",
          entries: [
            { id: "s1e1", title: "B.Sc. Software Engineering", subtitle: "UTAR", bullets: [{ id: "b1", text: "CGPA: 3.29" }] },
          ],
        },
      ],
    };
    const gemini = [
      { title: "Remove GPA from education", hint: "Usually omitted after graduation.", edits: [{ kind: "bullet", action: "remove", bulletId: "b1" }] },
      { title: "Drop your GPA", hint: "Not needed once you graduate.", edits: [] },
    ];

    const titlesFor = (level: "junior" | "mid") =>
      cleanReviewFixes(gemini, contentIds(content), content, level).map((fix) => fix.title);

    expect(titlesFor("junior")).not.toContain("Remove GPA from education");
    expect(titlesFor("junior")).not.toContain("Drop your GPA");
    expect(titlesFor("mid")).toContain("Remove GPA from education");
  });

  it("removes labels such as Email and Tel from contact items", () => {
    const content: IResumeContent = {
      name: "Daniel Wong",
      contact: ["e’mail daniel.wong@mail.com", "Tel: 012-345 6789", "daniel.wong@mail.com", "Kuala Lumpur"],
      sections: [],
    };

    const fix = cleanReviewFixes([], contentIds(content), content).find((one) => one.title === "Remove contact labels");

    expect(fix?.edits.map((edit) => [edit.target.index, edit.suggestion])).toEqual([
      [0, "daniel.wong@mail.com"],
      [1, "012-345 6789"],
    ]);
  });

  it("never rewrites a contact item in a way that loses another detail", () => {
    const content: IResumeContent = {
      name: "Daniel Wong",
      contact: ["daniel.wong@mail.com | 012-345 6789", "github.com/danielwong 013-456 7890", "Available from June 2025"],
      sections: [],
    };

    const titles = cleanReviewFixes([], contentIds(content), content).map((fix) => fix.title);

    expect(titles).not.toContain("Remove contact labels");
    expect(titles).not.toContain("Show only your city");
  });

  it("does not mistake Personal Projects or Job Preferences for filler or referees", () => {
    const content: IResumeContent = {
      name: "Daniel Wong",
      contact: [],
      sections: [
        { id: "s1", heading: "Personal Projects", entries: [{ id: "s1e1", title: "Gitlytics", bullets: [] }] },
        { id: "s2", heading: "Job Preferences", entries: [{ id: "s2e1", bullets: [{ id: "b1", text: "Remote, available June" }] }] },
      ],
    };

    const fixes = cleanReviewFixes(
      [{ title: "Cut projects", hint: "Too long.", edits: [{ kind: "section", action: "remove", sectionId: "s1" }] }],
      contentIds(content),
      content,
    );

    expect(fixes).toEqual([]);
  });

  it("rewrites an address to just the city, in any country", () => {
    const cityFix = (item: string) => {
      const content: IResumeContent = { name: "Daniel Wong", contact: [item], sections: [] };
      const fix = cleanReviewFixes([], contentIds(content), content).find((one) => one.title === "Show only your city");
      return fix?.edits.map((edit) => edit.suggestion ?? "(removed)")[0];
    };

    expect(cityFix("London, N8 9NS")).toBe("London");
    expect(cityFix("44 Fenton Road, London, NW1")).toBe("London");
    expect(cityFix("44 Fentan Road")).toBe("(removed)");
    expect(cityFix("50450 Kuala Lumpur")).toBe("Kuala Lumpur");
    expect(cityFix("12 Jalan Ampang, 50450 Kuala Lumpur")).toBe("Kuala Lumpur");
    expect(cityFix("Singapore 123456")).toBe("Singapore");
    expect(cityFix("Kuala Lumpur")).toBeUndefined();
    expect(cityFix("Age: 22")).toBeUndefined();
  });

  it("drops Gemini's own address edits and advice once our code handles them", () => {
    const content: IResumeContent = {
      name: "Daniel Wong",
      contact: ["daniel.wong@mail.com", "London, N8 9NS", "Age: 22"],
      sections: [],
    };

    const fixes = cleanReviewFixes(
      [
        { title: "Remove full street address", hint: "City is enough.", edits: [{ kind: "contact", action: "remove", contactIndex: 1 }] },
        { title: "Shorten your address", hint: "City is enough.", edits: [] },
        { title: "Remove your age", hint: "Not needed.", edits: [{ kind: "contact", action: "remove", contactIndex: 2 }] },
      ],
      contentIds(content),
      content,
    );

    expect(fixes.map((fix) => [fix.id, fix.title])).toEqual([
      ["f1", "Remove your age"],
      ["f2", "Show only your city"],
    ]);
  });

  it("flags an email that is not based on the name or has a joke word", () => {
    const emailFixes = (email: string, name: string) => {
      const content: IResumeContent = { name, contact: [email], sections: [] };
      return cleanReviewFixes([], contentIds(content), content).map((fix) => fix.title);
    };

    expect(emailFixes("thehotbishop@hotmail.com", "Daniel Wong")).toEqual(["Use a professional email address"]);
    expect(emailFixes("danielhot@gmail.com", "Daniel Wong")).toEqual(["Use a professional email address"]);
    expect(emailFixes("daniel.wong@mail.com", "Daniel Wong")).toEqual([]);
    expect(emailFixes("leocheng@gmail.com", "Cheng Zheng Hao")).toEqual([]);
    expect(emailFixes("angela.tan1990@gmail.com", "Angela Tan")).toEqual([]);
  });

  it("accepts added bullets on an entry, up to 2 per entry", () => {
    const { content, ids } = setup();
    const add = (text: string) => ({ kind: "bullet", action: "add", entryId: "e1", text });

    const fixes = cleanReviewFixes(
      [
        { title: "Show results", hint: "Add outcomes.", edits: [add("Cut load time by [X]%"), add("Shipped [feature]"), add("Third one")] },
        { title: "Wrong kind", hint: "Bad.", edits: [{ kind: "section", action: "add", sectionId: "s1", text: "New" }] },
      ],
      ids,
      content,
    );

    expect(fixes).toHaveLength(1);
    expect(fixes[0].edits.map((edit) => [edit.action, edit.target, edit.suggestion])).toEqual([
      ["add", { kind: "bullet", entryId: "s1e1" }, "Cut load time by [X]%"],
      ["add", { kind: "bullet", entryId: "s1e1" }, "Shipped [feature]"],
    ]);
  });

  it("brackets tools in an added bullet that the resume never mentions", () => {
    const content: IResumeContent = {
      name: "Daniel Wong",
      contact: [],
      sections: [
        {
          id: "s1",
          heading: "Experience",
          entries: [{ id: "s1e1", title: "Software Engineer", subtitle: "Grab", bullets: [{ id: "b1", text: "Built dashboards with React." }] }],
        },
      ],
    };
    const text = "Designed REST APIs using Node.js and PostgreSQL for the React dashboard at Grab, cutting load time by [X]%.";

    const [fix] = cleanReviewFixes(
      [{ title: "Show backend work", hint: "The job asks for APIs.", edits: [{ kind: "bullet", action: "add", entryId: "s1e1", text }] }],
      contentIds(content),
      content,
    );

    expect(fix.edits[0].suggestion).toBe(
      "Designed [REST] [APIs] using [Node.js] and [PostgreSQL] for the React dashboard at Grab, cutting load time by [X]%.",
    );
  });

  describe("keeping fixes honest over several rounds", () => {
    const bullets = (count: number) => Array.from({ length: count }, (_, index) => ({ id: `b${index + 1}`, text: `Sold item ${index + 1}` }));
    const resume = (): IResumeContent => ({
      name: "Daniel Wong",
      contact: [],
      sections: [
        { id: "s1", heading: "Experience", entries: [{ id: "s1e1", title: "Sofware Engineer", subtitle: "Grab", location: "Kuala Lumpur", dates: "2021 – 2023", bullets: bullets(10) }] },
        {
          id: "s2",
          heading: "Leisure Activities and positions of responsibility",
          entries: [{ id: "s2e1", bullets: [{ id: "b11", text: "School prefect" }] }],
        },
      ],
    });
    const run = (content: IResumeContent, edits: unknown[], locked = new Set<string>()) =>
      cleanReviewFixes([{ title: "Fix it", hint: "Better.", edits }], contentIds(content), content, "student", locked).filter(
        (fix) => fix.title !== "Rename this section" && fix.title !== "Remove hobbies, keep your achievements",
      );

    it("never changes a bullet the candidate already accepted", () => {
      const fixes = run(resume(), [
        { kind: "bullet", action: "rewrite", bulletId: "b1", text: "Sold 10 items" },
        { kind: "bullet", action: "remove", bulletId: "b2" },
        { kind: "entry", action: "remove", entryId: "s1e1" },
      ], new Set(["b1", "b2"]));
      expect(fixes).toEqual([]);
    });

    it("brackets new numbers and tools in a rewrite, but not fixed typos", () => {
      const [fix] = run(resume(), [
        { kind: "bullet", action: "rewrite", bulletId: "b1", text: "Sold 100+ items as a Sofware Engineer using Docker at Grab" },
        { kind: "bullet", action: "rewrite", bulletId: "b2", text: "Sold item 2 as a Software Engineer" },
      ]);
      expect(fix.edits.map((edit) => edit.suggestion)).toEqual([
        "Sold [100+] items as a Sofware Engineer using [Docker] at Grab",
        "Sold item 2 as a Software Engineer",
      ]);
    });

    it("drops a rewrite that swaps the claim for a different one", () => {
      const content = resume();
      content.sections[1].entries[0].bullets[0].text = "reading crime novels and cooking";
      const fixes = run(content, [
        { kind: "bullet", action: "rewrite", bulletId: "b11", text: "Played the guitar and participated in sports." },
      ]);
      expect(fixes).toEqual([]);
    });

    it("offers a hobby line in a mixed leisure section for removal, but never the whole section", () => {
      const content = resume();
      content.sections[1].entries[0].bullets[0].text = "playing squash and tennis at a local club";
      const fixes = cleanReviewFixes(
        [{ title: "Cut leisure", hint: "Not needed.", edits: [{ kind: "section", action: "remove", sectionId: "s2" }] }],
        contentIds(content),
        content,
        "student",
      );
      const removed = fixes.flatMap((fix) => fix.edits.filter((edit) => edit.action === "remove").map((edit) => edit.target));
      expect(removed).toEqual([{ kind: "bullet", bulletId: "b11" }]);
    });

    it("never removes an experience entry or a full experience bullet, only short fragments", () => {
      const content = resume();
      content.sections[0].entries[0].bullets[0].text = "I have gained:";
      content.sections[0].entries[0].bullets[1].text = "Developed advanced programming capability in BASIC, C++ and Java";
      const [fix] = run(content, [
        { kind: "entry", action: "remove", entryId: "s1e1" },
        { kind: "bullet", action: "remove", bulletId: "b1" },
        { kind: "bullet", action: "remove", bulletId: "b2" },
      ]);
      expect(fix.edits.map((edit) => edit.original)).toEqual(["I have gained:"]);
    });

    it("keeps a positions-of-responsibility section and limits removals per review", () => {
      expect(run(resume(), [{ kind: "section", action: "remove", sectionId: "s2" }])).toEqual([]);

      const removeAll = Array.from({ length: 6 }, (_, index) => ({ kind: "bullet", action: "remove", bulletId: `b${index + 1}` }));
      const [fix] = run(resume(), removeAll);
      expect(fix.edits).toHaveLength(3);
    });
  });

  it("brackets a skill added from the job description even when it is the only word", () => {
    const content: IResumeContent = {
      name: "Daniel Wong",
      contact: [],
      sections: [{ id: "s1", heading: "Skills", entries: [{ id: "s1e1", title: "Databases", bullets: [{ id: "b1", text: "MySQL" }] }] }],
    };
    const [fix] = cleanReviewFixes(
      [{ title: "Add Informix", hint: "The job asks for it.", edits: [{ kind: "bullet", action: "add", entryId: "s1e1", text: "Informix" }] }],
      contentIds(content),
      content,
    );
    expect(fix.edits[0].suggestion).toBe("[Informix]");
  });

  describe("school grades and hobbies", () => {
    const cv = (): IResumeContent => ({
      name: "Daniel Wong",
      contact: [],
      sections: [
        {
          id: "s1",
          heading: "Education",
          entries: [
            { id: "s1e1", title: "Computer Science and Management", subtitle: "Royal Holloway London", dates: "2002-2005", bullets: [] },
            {
              id: "s1e2",
              title: "A-levels GCSE’s",
              subtitle: "Purley High School for Boys",
              dates: "1997-2001",
              bullets: [
                { id: "b1", text: "Maths (B) Maths(A) ICT (B)" },
                { id: "b2", text: "English (B) English(A) Spanish (B)" },
                { id: "b3", text: "Geography (B) Chemistry (B)Geography (A)" },
                { id: "b4", text: "French (B) Physics(B)." },
                { id: "b5", text: "Awarded John Smith’s prize" },
              ],
            },
          ],
        },
        {
          id: "s2",
          heading: "Leisure Activities and positions of responsibility",
          entries: [
            {
              id: "s2e1",
              bullets: [
                { id: "b6", text: "playing squash and tennis at a local club" },
                { id: "b7", text: "school prefect" },
                { id: "b8", text: "playing the guitar" },
                { id: "b9", text: "reading crime novels and cooking" },
                { id: "b10", text: "I enjoy the cinema and socialising with friends" },
                { id: "b11", text: "independent travel around South America for 3 months" },
                { id: "b12", text: "watching football at weekends with friends" },
              ],
            },
          ],
        },
      ],
    });
    const titles = (fixes: { title: string }[]) => fixes.map((fix) => fix.title);

    it("shortens school grades to counts for a student, keeping the award", () => {
      const content = cv();
      const fix = cleanReviewFixes([], contentIds(content), content, "student").find((one) => one.title === "Shorten your school grades");
      expect(fix?.edits.map((edit) => [edit.action, edit.target.bulletId, edit.suggestion])).toEqual([
        ["rewrite", "b1", "Grades: 3A, 8B"],
        ["remove", "b2", undefined],
        ["remove", "b3", undefined],
        ["remove", "b4", undefined],
      ]);
    });

    it("removes the school entry at mid level, and does nothing without a degree", () => {
      const content = cv();
      expect(titles(cleanReviewFixes([], contentIds(content), content, "mid"))).toContain("Remove high school details");

      content.sections[0].entries.shift();
      expect(titles(cleanReviewFixes([], contentIds(content), content, "mid"))).not.toContain("Remove high school details");
    });

    it("drops Gemini's own school fixes so code is the only source", () => {
      const content = cv();
      const fixes = cleanReviewFixes(
        [
          { title: "Remove high school details", hint: "Not needed.", edits: [{ kind: "entry", action: "remove", entryId: "s1e2" }] },
          { title: "Trim your A-levels", hint: "Too long.", edits: [] },
        ],
        contentIds(content),
        content,
        "student",
      );
      expect(titles(fixes).filter((title) => /school|a-level/i.test(title))).toEqual(["Shorten your school grades"]);
    });

    it("removes every hobby line in one go, keeps the prefect, and suggests a clearer heading", () => {
      const content = cv();
      const fixes = cleanReviewFixes([], contentIds(content), content, "student");

      const hobbies = fixes.find((fix) => fix.title === "Remove hobbies, keep your achievements");
      expect(hobbies?.edits.map((edit) => edit.target.bulletId)).toEqual(["b6", "b8", "b9", "b10", "b11", "b12"]);
      expect(fixes.find((fix) => fix.title === "Rename this section")?.edits[0].suggestion).toBe("Positions of Responsibility");
    });

    it("keeps Gemini from repeating a line code already removes", () => {
      const content = cv();
      const fixes = cleanReviewFixes(
        [{ title: "Cut the guitar", hint: "Not relevant.", edits: [{ kind: "bullet", action: "remove", bulletId: "b8" }] }],
        contentIds(content),
        content,
        "student",
      );
      expect(titles(fixes)).not.toContain("Cut the guitar");
    });
  });

  describe("referees", () => {
    const withReferees = (bullets: string[][]): IResumeContent => ({
      name: "Daniel Wong",
      contact: ["daniel.wong@mail.com"],
      sections: [
        {
          id: "s1",
          heading: "Referees",
          entries: bullets.map((lines, index) => ({
            id: `s1e${index + 1}`,
            title: lines[0],
            bullets: lines.slice(1).map((text, line) => ({ id: `b${index}${line}`, text })),
          })),
        },
      ],
    });
    const referee = (name: string) => [name, "Lecturer, Universiti Malaya", `${name.toLowerCase().replace(/\W/g, "")}@um.edu.my`];
    const fixesFor = (content: IResumeContent, level: ExperienceLevel, gemini: unknown[] = []) =>
      cleanReviewFixes(gemini, contentIds(content), content, level);

    it("removes 'references available on request' at any level", () => {
      const content = withReferees([["Available upon request"]]);
      for (const level of ["student", "senior"] as ExperienceLevel[]) {
        const [fix] = fixesFor(content, level);
        expect(fix.title).toBe('Remove "references on request"');
        expect(fix.edits[0].target).toEqual({ kind: "section", sectionId: "s1" });
      }
    });

    it("keeps two referees with contact details for a student, and trims a long list", () => {
      expect(fixesFor(withReferees([referee("Dr Tan"), referee("Ms Lim")]), "student")).toEqual([]);

      const five = withReferees(["Dr Tan", "Ms Lim", "Mr Ong", "Dr Raj", "Ms Wee"].map(referee));
      const [fix] = fixesFor(five, "student");
      expect(fix.title).toBe("Keep two or three referees");
      expect(fix.edits.map((edit) => edit.target.entryId)).toEqual(["s1e4", "s1e5"]);
    });

    it("asks a student for referee contact details, and removes the section at mid level", () => {
      const noContact = withReferees([["Dr Tan"], ["Ms Lim"]]);
      expect(fixesFor(noContact, "junior").map((fix) => fix.title)).toEqual(["Add contact details for referees"]);
      expect(fixesFor(withReferees([referee("Dr Tan")]), "mid").map((fix) => fix.title)).toEqual(["Remove the referees section"]);
    });

    it("drops Gemini's own referee fixes", () => {
      const content = withReferees([referee("Dr Tan"), referee("Ms Lim")]);
      const gemini = [
        { title: "Remove references", hint: "Not needed.", edits: [{ kind: "section", action: "remove", sectionId: "s1" }] },
        { title: "Trim referees", hint: "Too many.", edits: [] },
      ];
      expect(fixesFor(content, "student", gemini)).toEqual([]);
    });
  });

  describe("add results", () => {
    const resume = (): IResumeContent => ({
      name: "Daniel Wong",
      contact: [],
      sections: [
        {
          id: "s1",
          heading: "Experience",
          entries: [
            {
              id: "s1e1",
              title: "Software Engineer",
              subtitle: "Grab",
              location: "Kuala Lumpur",
              dates: "2021 – 2023",
              bullets: [
                { id: "b1", text: "Developed a REST API using FastAPI and PostgreSQL" },
                { id: "b2", text: "Built the login page" },
                { id: "b3", text: "Cut load time by 30%" },
                { id: "b4", text: "Wrote unit tests for the payments service" },
              ],
            },
          ],
        },
      ],
    });

    it("asks for a result on each bullet that has none, as rows you can fill in", () => {
      const content = resume();
      const [fix] = cleanReviewFixes([], contentIds(content), content);

      expect(fix.title).toBe("Add results to your bullets");
      expect(fix.edits.map((edit) => [edit.target.bulletId, edit.suggestion])).toEqual([
        ["b1", "Developed a REST API using FastAPI and PostgreSQL, [add a result: how many people used it, or time or money saved]"],
        ["b2", "Built the login page, [add a result: how many people used it, or time or money saved]"],
        ["b4", "Wrote unit tests for the payments service, [add a result: how many people used it, or time or money saved]"],
      ]);
    });

    it("folds Gemini's own results fix into one list, with code hints for the bullets it missed", () => {
      const content = resume();
      const fixes = cleanReviewFixes(
        [
          {
            title: "Add results to your bullets",
            hint: "Most bullets show no outcome.",
            edits: [
              { kind: "bullet", action: "rewrite", bulletId: "b1", text: "Developed a REST API using FastAPI and PostgreSQL, serving [number] users" },
              { kind: "bullet", action: "rewrite", bulletId: "b2", text: "Built the login page used by [number] students" },
            ],
          },
        ],
        contentIds(content),
        content,
      );

      expect(fixes.map((fix) => [fix.title, fix.edits.map((edit) => [edit.target.bulletId, edit.suggestion])])).toEqual([
        [
          "Add results to your bullets",
          [
            ["b1", "Developed a REST API using FastAPI and PostgreSQL, serving [number] users"],
            ["b2", "Built the login page used by [number] students"],
            ["b4", "Wrote unit tests for the payments service, [add a result: how many people used it, or time or money saved]"],
          ],
        ],
      ]);
    });
  });

  describe("result choices", () => {
    const dashboard: IResumeContent = {
      name: "Daniel Wong",
      contact: [],
      sections: [
        {
          id: "s1",
          heading: "Projects",
          entries: [
            {
              id: "s1e1",
              title: "Stock dashboard",
              bullets: [
                { id: "b1", text: "Built a stock market dashboard with Spring Security and JWT" },
                { id: "b2", text: "Added personalised watchlists" },
                { id: "b3", text: "Cut API calls by 40% with caching" },
                { id: "b4", text: "Wrote integration tests for the watchlist API" },
              ],
            },
          ],
        },
      ],
    };
    const resultsFor = (options: string[]) =>
      cleanReviewFixes([], contentIds(dashboard), dashboard, "mid", new Set(), [{ bulletId: "b1", options }])[0].edits[0];
    const bullet = "Built a stock market dashboard with Spring Security and JWT";

    it("turns Gemini's result options into choices, bracketing unknown tools and dropping bad ones", () => {
      const edit = resultsFor([
        `${bullet}, tracking [number] stocks`,
        `${bullet}, loading quotes in [number] ms`,
        `${bullet}, deployed on Vercel for [number] users`,
        `${bullet}, tracking [number] stocks`,
        "Shipped a trading bot",
        `${bullet}, cutting load time by [X]%.${"0".repeat(40)}`,
      ]);
      expect(edit.suggestion).toBe(`${bullet}, tracking [number] stocks`);
      expect(edit.choices).toEqual([
        `${bullet}, tracking [number] stocks`,
        `${bullet}, loading quotes in [number] ms`,
        `${bullet}, deployed on [Vercel] for [number] users`,
      ]);
    });

    it("uses the one good option when the others fail", () => {
      const edit = resultsFor(["Shipped a trading bot", `${bullet}, tracking [number] stocks`]);
      expect(edit.suggestion).toBe(`${bullet}, tracking [number] stocks`);
      expect(edit.choices).toBeUndefined();
    });

    it("ignores options for a bullet that already shows a result", () => {
      const fixes = cleanReviewFixes([], contentIds(dashboard), dashboard, "mid", new Set(), [
        { bulletId: "b3", options: ["Cut API calls by 40% with caching, saving [number] calls a day"] },
      ]);
      expect(fixes[0].edits.map((edit) => edit.target.bulletId)).toEqual(["b1", "b4"]);
    });

    it("gives project bullets a project hint when code fills in the result", () => {
      const [fix] = cleanReviewFixes([], contentIds(dashboard), dashboard);
      expect(fix.edits[0].suggestion).toBe(
        "Built a stock market dashboard with Spring Security and JWT, [add a result: how many it handles, how fast it is, or test coverage]",
      );
    });
  });

  it("asks for a missing job title, location or dates as rows to fill in", () => {
    const content: IResumeContent = {
      name: "Daniel Wong",
      contact: [],
      sections: [
        { id: "s1", heading: "Employment", entries: [{ id: "s1e1", subtitle: "Royal Holloway union bar", dates: "2003 – Present", bullets: [] }] },
        { id: "s2", heading: "Education", entries: [{ id: "s2e1", title: "BSc Computer Science", subtitle: "Royal Holloway", bullets: [] }] },
        {
          id: "s3",
          heading: "Experience",
          entries: [{ id: "s3e1", title: "Software Engineer", subtitle: "Grab", location: "Kuala Lumpur", dates: "2021 – 2023", bullets: [] }],
        },
      ],
    };

    const [fix] = cleanReviewFixes([], contentIds(content), content);

    expect(fix.title).toBe("Complete your entry details");
    expect(fix.edits.map((edit) => [edit.target.entryId, edit.target.field, edit.suggestion])).toEqual([
      ["s1e1", "title", "[your job title, e.g. Bartender]"],
      ["s1e1", "location", "[city, e.g. London]"],
      ["s2e1", "dates", "[start – end, e.g. Sep 2021 – Jun 2025]"],
    ]);
  });

  it("keeps a reformatted date but drops one that changes the year", () => {
    const content: IResumeContent = {
      name: "Daniel Wong",
      contact: [],
      sections: [{ id: "s1", heading: "Experience", entries: [{ id: "s1e1", title: "Intern", subtitle: "Grab", location: "Kuala Lumpur", dates: "07/2024 - 10/2024", bullets: [] }] }],
    };
    const dates = (text: string) =>
      cleanReviewFixes(
        [{ title: "Dates", hint: "Make them match.", edits: [{ kind: "field", action: "rewrite", entryId: "s1e1", field: "dates", text }] }],
        contentIds(content),
        content,
      ).length;

    expect(dates("Jul. 2024 – Oct. 2024")).toBe(1);
    expect(dates("Jul. 2023 – Oct. 2024")).toBe(0);
  });

  it("keeps every fix Gemini gives, up to 20", () => {
    const { content, ids } = setup();
    const advice = (count: number) =>
      Array.from({ length: count }, (_, index) => ({ title: `Fix ${index + 1}`, hint: "Add more detail.", edits: [] }));

    expect(cleanReviewFixes(advice(12), ids, content)).toHaveLength(12);
    expect(cleanReviewFixes(advice(25), ids, content)).toHaveLength(20);
  });
});
