import { describe, expect, it } from "vitest";
import { IResumeContent } from "../models/resume.model";
import { IFixEdit } from "../models/review.model";
import { applyEdits, fixEdits, undoEdits } from "./fix-edits.service";
import { HttpError } from "../utils/http-error";

const sampleContent = (): IResumeContent => ({
  name: "Daniel Wong CV",
  contact: ["daniel@mail.com", "+60 12-345 6789", "12, Jalan Ampang", "Kuala Lumpur"],
  sections: [
    {
      id: "s1",
      heading: "Experiance",
      entries: [
        {
          id: "e1",
          title: "Sofware Engineer",
          subtitle: "Grab",
          bullets: [
            { id: "b1", text: "Built a dashbord" },
            { id: "b2", text: "Worked on login" },
          ],
        },
        { id: "e2", title: "Driving licence", bullets: [] },
      ],
    },
    { id: "s2", heading: "References", entries: [{ id: "e3", bullets: [{ id: "b3", text: "Available on request" }] }] },
  ],
});

const rewrite = (target: IFixEdit["target"], original: string, suggestion: string): IFixEdit => ({
  target, action: "rewrite", original, suggestion, applied: false,
});

const remove = (target: IFixEdit["target"], original: string): IFixEdit => ({
  target, action: "remove", original, applied: false,
});

const every = (edits: IFixEdit[]) => edits.map((_, index) => index);

describe("applyEdits and undoEdits", () => {
  it("rewrites every kind of text and puts it all back", () => {
    const content = sampleContent();
    const edits = [
      rewrite({ kind: "name" }, "Daniel Wong CV", "Daniel Wong"),
      rewrite({ kind: "heading", sectionId: "s1" }, "Experiance", "Experience"),
      rewrite({ kind: "field", entryId: "e1", field: "title" }, "Sofware Engineer", "Software Engineer"),
      rewrite({ kind: "bullet", bulletId: "b1" }, "Built a dashbord", "Built a dashboard"),
      rewrite({ kind: "contact", index: 0 }, "daniel@mail.com", "daniel.wong@mail.com"),
    ];

    const applied = applyEdits(content, edits, every(edits), new Map());

    expect(content.name).toBe("Daniel Wong");
    expect(content.sections[0].heading).toBe("Experience");
    expect(content.sections[0].entries[0].title).toBe("Software Engineer");
    expect(content.sections[0].entries[0].bullets[0].text).toBe("Built a dashboard");
    expect(content.contact[0]).toBe("daniel.wong@mail.com");

    const undone = undoEdits(content, applied);

    expect(undone.changed).toBe(true);
    expect(content).toEqual(sampleContent());
    expect(undone.edits.every((edit) => !edit.applied)).toBe(true);
  });

  it("removes a bullet, an entry, a section and contact items, and restores them in place", () => {
    const content = sampleContent();
    const edits = [
      remove({ kind: "bullet", bulletId: "b2" }, "Worked on login"),
      remove({ kind: "entry", entryId: "e2" }, "Driving licence"),
      remove({ kind: "section", sectionId: "s2" }, "References"),
      remove({ kind: "contact", index: 2 }, "12, Jalan Ampang"),
      remove({ kind: "contact", index: 3 }, "Kuala Lumpur"),
    ];

    const applied = applyEdits(content, edits, every(edits), new Map());

    expect(content.sections).toHaveLength(1);
    expect(content.sections[0].entries.map((entry) => entry.id)).toEqual(["e1"]);
    expect(content.sections[0].entries[0].bullets.map((bullet) => bullet.id)).toEqual(["b1"]);
    expect(content.contact).toEqual(["daniel@mail.com", "+60 12-345 6789"]);

    undoEdits(content, applied);

    expect(content).toEqual(sampleContent());
  });

  it("applies only the selected edits and uses the edited text", () => {
    const content = sampleContent();
    const edits = [
      rewrite({ kind: "bullet", bulletId: "b1" }, "Built a dashbord", "Built a dashboard"),
      rewrite({ kind: "bullet", bulletId: "b2" }, "Worked on login", "Rebuilt the login page"),
    ];

    const applied = applyEdits(content, edits, [1], new Map([[1, "Rebuilt the login flow"]]));

    expect(content.sections[0].entries[0].bullets.map((bullet) => bullet.text)).toEqual([
      "Built a dashbord",
      "Rebuilt the login flow",
    ]);
    expect(applied.map((edit) => edit.applied)).toEqual([false, true]);
    expect(applied[1].appliedText).toBe("Rebuilt the login flow");
  });

  it("refuses when a target is gone", () => {
    const content = sampleContent();
    const edits = [rewrite({ kind: "bullet", bulletId: "b9" }, "Old", "New")];

    expect(() => applyEdits(content, edits, [0], new Map())).toThrow(HttpError);
  });

  it("adds a bullet to the end of an entry, and undo takes it out", () => {
    const content = sampleContent();
    const add: IFixEdit = {
      target: { kind: "bullet", entryId: "e1" },
      action: "add",
      original: "",
      suggestion: "Built [number] REST endpoints",
      applied: false,
    };

    const applied = applyEdits(content, [add], [0], new Map([[0, "Built 12 REST endpoints"]]));
    const bullets = content.sections[0].entries[0].bullets;
    expect(bullets.map((bullet) => bullet.text)).toEqual(["Built a dashbord", "Worked on login", "Built 12 REST endpoints"]);
    expect(applied[0].target.bulletId).toBe(bullets[2].id);
    expect(bullets[2].id).toMatch(/^b-[0-9a-f]{8}$/);

    const undone = undoEdits(content, applied);
    expect(undone.changed).toBe(true);
    expect(content.sections[0].entries[0].bullets).toHaveLength(2);
    expect(undone.edits[0].target).toEqual({ kind: "bullet", entryId: "e1" });
  });

  it("keeps an added bullet on undo if it was edited afterwards, and refuses a missing entry", () => {
    const content = sampleContent();
    const add: IFixEdit = { target: { kind: "bullet", entryId: "e1" }, action: "add", original: "", suggestion: "Led demos", applied: false };
    const applied = applyEdits(content, [add], [0], new Map());
    content.sections[0].entries[0].bullets[2].text = "Led weekly demos";

    expect(undoEdits(content, applied).changed).toBe(false);
    expect(content.sections[0].entries[0].bullets).toHaveLength(3);

    const gone: IFixEdit = { ...add, target: { kind: "bullet", entryId: "e9" } };
    expect(() => applyEdits(sampleContent(), [gone], [0], new Map())).toThrow(HttpError);
  });

  it("fills an empty field, and undo empties it again", () => {
    const content = sampleContent();
    const edits = [rewrite({ kind: "field", entryId: "e1", field: "location" }, "", "[city, e.g. London]")];

    const applied = applyEdits(content, edits, [0], new Map([[0, "Kuala Lumpur"]]));
    expect(content.sections[0].entries[0].location).toBe("Kuala Lumpur");

    expect(undoEdits(content, applied).changed).toBe(true);
    expect(content.sections[0].entries[0].location).toBeUndefined();
  });

  it("finds a contact item by its text after other items were removed", () => {
    const content = sampleContent();
    content.contact = ["London", "e@x.com", "Tel 0208 258 3652 07899 670567"];
    const edits = [rewrite({ kind: "contact", index: 4 }, "Tel 0208 258 3652 07899 670567", "0208 258 3652")];

    const applied = applyEdits(content, edits, [0], new Map());
    expect(content.contact).toEqual(["London", "e@x.com", "0208 258 3652"]);
    expect(applied[0].target.index).toBe(2);

    content.contact.splice(0, 1);
    const undone = undoEdits(content, applied);
    expect(undone.changed).toBe(true);
    expect(content.contact).toEqual(["e@x.com", "Tel 0208 258 3652 07899 670567"]);
  });

  it("refuses a contact item whose text was changed since the review", () => {
    const content = sampleContent();
    const edits = [remove({ kind: "contact", index: 0 }, "old@mail.com")];

    expect(() => applyEdits(content, edits, [0], new Map())).toThrow(HttpError);
    expect(content.contact[0]).toBe("daniel@mail.com");
  });

  it("leaves a field alone on undo if it was edited after applying", () => {
    const content = sampleContent();
    const edits = [rewrite({ kind: "field", entryId: "e1", field: "title" }, "Sofware Engineer", "Software Engineer")];
    const applied = applyEdits(content, edits, [0], new Map());
    content.sections[0].entries[0].title = "Senior Software Engineer";

    const undone = undoEdits(content, applied);

    expect(undone.changed).toBe(false);
    expect(content.sections[0].entries[0].title).toBe("Senior Software Engineer");
  });
});

describe("fixEdits", () => {
  it("turns an old one-bullet fix into one edit", () => {
    const edits = fixEdits({
      id: "f1", title: "Verb", hint: "Weak verb", edits: [], status: "applied",
      bulletId: "b2", original: "Worked on login", suggestion: "Built login", appliedText: "Built login",
    });

    expect(edits).toEqual([
      {
        target: { kind: "bullet", bulletId: "b2" },
        action: "rewrite",
        original: "Worked on login",
        suggestion: "Built login",
        applied: true,
        appliedText: "Built login",
        order: 0,
      },
    ]);
  });
});
