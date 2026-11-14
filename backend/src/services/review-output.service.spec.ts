import { describe, expect, it } from "vitest";
import { cleanResume, cleanReviewFixes, contentIds, removeBullets } from "./review-output.service";
import { IResumeContent } from "../models/resume.model";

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
        { id: "s1", heading: "Education", entries: [{ id: "s1e1", title: "Universiti Malaya", bullets: [] }] },
        { id: "s2", heading: "References", entries: [{ id: "s2e1", bullets: [{ id: "b1", text: "On request" }] }] },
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
        { title: "Drop references", hint: "Not needed.", edits: [{ kind: "section", action: "remove", sectionId: "s2" }] },
      ],
      contentIds(content),
      content,
    );

    expect(fixes.map((fix) => [fix.title, fix.edits.map((edit) => edit.original)])).toEqual([
      ["Tidy contact", ["Age: 22"]],
      ["Drop references", ["References"]],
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

  it("keeps every fix Gemini gives, up to 20", () => {
    const { content, ids } = setup();
    const advice = (count: number) =>
      Array.from({ length: count }, (_, index) => ({ title: `Fix ${index + 1}`, hint: "Add more detail.", edits: [] }));

    expect(cleanReviewFixes(advice(12), ids, content)).toHaveLength(12);
    expect(cleanReviewFixes(advice(25), ids, content)).toHaveLength(20);
  });
});
