import { describe, expect, it } from "vitest";
import { cleanContent, CONTENT_LIMITS, hasBullets, sameContent } from "./resume-content.service";

const entry = (bullets: { id?: string; text: string }[], extra: Record<string, unknown> = {}) => ({
  id: "s1e1",
  title: "Software Engineer",
  bullets,
  ...extra,
});

describe("cleanContent", () => {
  it("keeps valid ids so guided fixes still find their bullets", () => {
    const content = cleanContent({
      name: "Alex",
      contact: [],
      sections: [{ id: "s1", heading: "Experience", entries: [entry([{ id: "b3", text: "Built things" }])] }],
    });

    expect(content.sections[0].entries[0].bullets[0]).toEqual({ id: "b3", text: "Built things" });
  });

  it("gives new ids to missing, invalid or repeated ids", () => {
    const content = cleanContent({
      sections: [
        {
          id: "s1",
          heading: "Experience",
          entries: [entry([{ text: "One" }, { id: "b1", text: "Two" }, { id: "b1", text: "Three" }, { id: "$bad", text: "Four" }])],
        },
      ],
    });

    const ids = content.sections[0].entries[0].bullets.map((bullet) => bullet.id);
    expect(ids[1]).toBe("b1");
    expect(new Set(ids).size).toBe(4);
    expect(ids[0]).toMatch(/^b-/);
    expect(ids[3]).toMatch(/^b-/);
  });

  it("trims text and drops blank bullets and contact lines", () => {
    const content = cleanContent({
      name: "  Alex Tan  ",
      contact: ["  a@b.com ", "   "],
      sections: [{ id: "s1", heading: " Skills ", entries: [entry([{ id: "b1", text: "  " }], { title: "  " })] }],
    });

    expect(content.name).toBe("Alex Tan");
    expect(content.contact).toEqual(["a@b.com"]);
    expect(content.sections[0].heading).toBe("Skills");
    expect(content.sections[0].entries[0].bullets).toEqual([]);
    expect(content.sections[0].entries[0].title).toBeUndefined();
  });

  it("keeps a project link and drops a blank one", () => {
    const content = cleanContent({
      sections: [
        {
          id: "s1",
          heading: "Projects",
          entries: [
            entry([], { id: "s1e1", link: "  github.com/alex/kopi  ", linkLabel: " Source " }),
            entry([], { id: "s1e2", link: "   ", linkLabel: "Orphan label" }),
          ],
        },
      ],
    });

    expect(content.sections[0].entries[0].link).toBe("github.com/alex/kopi");
    expect(content.sections[0].entries[0].linkLabel).toBe("Source");
    expect(content.sections[0].entries[1].link).toBeUndefined();
    expect(content.sections[0].entries[1].linkLabel).toBeUndefined();
  });

  it("names a section with a blank heading", () => {
    const content = cleanContent({ sections: [{ id: "s1", heading: "", entries: [] }] });
    expect(content.sections[0].heading).toBe("Untitled section");
  });

  it("ignores values of the wrong type", () => {
    const content = cleanContent({ name: 42, contact: "a@b.com", sections: { heading: "x" } });
    expect(content).toEqual({ name: "", contact: [], sections: [] });
  });

  it("rejects text that is too long", () => {
    const text = "x".repeat(CONTENT_LIMITS.bulletLength + 1);
    expect(() =>
      cleanContent({ sections: [{ id: "s1", heading: "Experience", entries: [entry([{ id: "b1", text }])] }] }),
    ).toThrow("A bullet is too long.");
  });

  it("rejects too many sections", () => {
    const sections = Array.from({ length: CONTENT_LIMITS.sections + 1 }, (_, index) => ({
      id: `s${index}`,
      heading: "Section",
      entries: [],
    }));
    expect(() => cleanContent({ sections })).toThrow("at most");
  });
});

describe("hasBullets", () => {
  it("is false for a blank resume and true once a bullet exists", () => {
    const blank = cleanContent({ sections: [{ id: "s1", heading: "Experience", entries: [] }] });
    const filled = cleanContent({
      sections: [{ id: "s1", heading: "Experience", entries: [entry([{ id: "b1", text: "Built things" }])] }],
    });

    expect(hasBullets(blank)).toBe(false);
    expect(hasBullets(filled)).toBe(true);
  });
});

describe("sameContent", () => {
  it("treats a cleaned copy of the same content as unchanged", () => {
    const content = cleanContent({
      name: "Alex",
      contact: ["a@b.com"],
      sections: [{ id: "s1", heading: "Experience", entries: [entry([{ id: "b1", text: "Built things" }])] }],
    });

    expect(sameContent(content, cleanContent(JSON.parse(JSON.stringify(content))))).toBe(true);
  });
});
