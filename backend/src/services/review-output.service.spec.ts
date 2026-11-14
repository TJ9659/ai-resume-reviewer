import { describe, expect, it } from "vitest";
import { cleanResume, cleanReviewFixes, removeBullets } from "./review-output.service";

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

  it("keeps every fix Gemini gives, up to 20", () => {
    const { content, ids } = setup();
    const advice = (count: number) =>
      Array.from({ length: count }, (_, index) => ({ title: `Fix ${index + 1}`, hint: "Add more detail.", edits: [] }));

    expect(cleanReviewFixes(advice(12), ids, content)).toHaveLength(12);
    expect(cleanReviewFixes(advice(25), ids, content)).toHaveLength(20);
  });
});
