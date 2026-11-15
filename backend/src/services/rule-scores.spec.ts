import { describe, expect, it } from "vitest";
import { applyRuleCap, ruleCaps, workBulletItems } from "./rule-scores";

const resumeWith = (contact: string[]) => ({
  name: "Muhammad",
  contact,
  sections: [],
});

const resumeWithBullets = (bullets: string[], heading = "Experience") => ({
  name: "Alex",
  contact: ["alex@mail.com", "012-345 6789", "github.com/alex"],
  sections: [
    {
      id: "s1",
      heading,
      entries: [{ id: "s1e1", bullets: bullets.map((text, i) => ({ id: `b${i + 1}`, text })) }],
    },
  ],
});

describe("contact rule", () => {
  it("treats a LinkedIn label without a URL as a small problem", () => {
    const caps = ruleCaps(resumeWith(["muhammad@gmail.com", "012-345 6789", "LinkedIn"]), "student");

    expect(caps.contact?.score).toBe(90);
    expect(caps.contact?.reason).toContain("linkedin.com/in/yourname");
  });

  it("gives no cap when email, phone and a link are all present", () => {
    const caps = ruleCaps(resumeWith(["alex@mail.com", "012-345 6789", "linkedin.com/in/alex"]), "student");

    expect(caps.contact).toBeUndefined();
  });

  it("does not count the domain in an email address as a website link", () => {
    const caps = ruleCaps(resumeWith(["muhammad@gmail.com", "012-345 6789"]), "student");

    expect(caps.contact?.score).toBe(85);
    expect(caps.contact?.reason).toContain("Add a LinkedIn, GitHub or portfolio link");
  });

  it("flags a full street address", () => {
    const caps = ruleCaps(
      resumeWith(["alex@mail.com", "012-345 6789", "github.com/alex", "44 Fenton Road, London"]),
      "student",
    );

    expect(caps.contact?.score).toBe(85);
    expect(caps.contact?.reason).toContain("street address");
  });

  it("accepts a city on its own", () => {
    const caps = ruleCaps(
      resumeWith(["alex@mail.com", "012-345 6789", "github.com/alex", "Kuala Lumpur"]),
      "student",
    );

    expect(caps.contact).toBeUndefined();
  });

  it("counts a personal domain as a link", () => {
    const caps = ruleCaps(resumeWith(["alex@mail.com", "012-345 6789", "alextan.dev"]), "student");

    expect(caps.contact).toBeUndefined();
  });
});

describe("action verbs rule", () => {
  it("caps the score by the share of weak openers", () => {
    const caps = ruleCaps(resumeWithBullets(["Helped fix bugs", "Built a dashboard"]), "student");

    expect(caps.actionVerbs?.score).toBe(40);
    expect(caps.actionVerbs?.reason).toContain("1 of 2 bullets");
  });

  it("treats a soft-skill label as a weak opener", () => {
    const caps = ruleCaps(
      resumeWithBullets(["Teamwork: worked with 3 friends", "Built a dashboard"]),
      "student",
    );

    expect(caps.actionVerbs?.score).toBe(40);
  });

  it("gives no cap when every bullet starts with a strong verb", () => {
    const caps = ruleCaps(resumeWithBullets(["Built a dashboard", "Led a team of 4"]), "student");

    expect(caps.actionVerbs).toBeUndefined();
  });

  it("only matches whole words, so 'Helpdesk' is not 'Helped'", () => {
    const caps = ruleCaps(resumeWithBullets(["Helpdesk ticket triage for 200 staff"]), "student");

    expect(caps.actionVerbs).toBeUndefined();
  });

  it("ignores bullets in a skills section", () => {
    const caps = ruleCaps(resumeWithBullets(["Helped with Java"], "Technical Skills"), "student");

    expect(caps.actionVerbs).toBeUndefined();
  });
});

describe("language rule", () => {
  it("takes 8 points off for each personal pronoun", () => {
    const caps = ruleCaps(resumeWithBullets(["I built my first app"]), "student");

    expect(caps.language?.score).toBe(84);
    expect(caps.language?.reason).toContain("2 times");
  });

  it("uses the singular for a single pronoun", () => {
    const caps = ruleCaps(resumeWithBullets(["Grew revenue in my team"]), "student");

    expect(caps.language?.score).toBe(92);
    expect(caps.language?.reason).toContain("1 time.");
  });

  it("does not match pronouns inside other words", () => {
    const caps = ruleCaps(resumeWithBullets(["Improved the economy model"]), "student");

    expect(caps.language).toBeUndefined();
  });

  it("never goes below 40", () => {
    const caps = ruleCaps(resumeWithBullets([Array(10).fill("I").join(" ")]), "student");

    expect(caps.language?.score).toBe(40);
  });
});

describe("brevity rule", () => {
  it("takes 5 points off for each bullet over 35 words", () => {
    const caps = ruleCaps(resumeWithBullets([Array(36).fill("word").join(" ")]), "student");

    expect(caps.brevity?.score).toBe(95);
    expect(caps.brevity?.reason).toContain("1 bullet over 35 words");
  });

  it("gives no cap to a short resume", () => {
    const caps = ruleCaps(resumeWithBullets(["Built a dashboard"]), "student");

    expect(caps.brevity).toBeUndefined();
  });

  it("uses a higher word limit for more experienced candidates", () => {
    const longResume = resumeWithBullets(Array(30).fill(Array(25).fill("word").join(" ")));

    expect(ruleCaps(longResume, "student").brevity?.score).toBe(90);
    expect(ruleCaps(longResume, "senior").brevity).toBeUndefined();
  });
});

describe("applyRuleCap", () => {
  const aiFeedback = { score: 85, comment: "AI comment" };

  it("uses the cap's score and reason when the cap is lower", () => {
    const result = applyRuleCap("language", aiFeedback, {
      language: { score: 70, reason: "Rule reason" },
    });

    expect(result).toEqual({ score: 70, comment: "Rule reason" });
  });

  it("keeps the AI's feedback when the cap is higher", () => {
    const result = applyRuleCap("language", aiFeedback, {
      language: { score: 90, reason: "Rule reason" },
    });

    expect(result).toEqual(aiFeedback);
  });

  it("returns the AI's feedback unchanged when there is no cap", () => {
    const result = applyRuleCap("impact", aiFeedback, {});

    expect(result).toBe(aiFeedback);
  });
});

describe("impact rule", () => {
  const withResults = (total: number, results: number) =>
    resumeWithBullets(
      Array.from({ length: total }, (_, index) => (index < results ? `Cut load time by ${index + 10}%` : "Built the login page")),
    );

  it("gives no cap with fewer than 4 work bullets", () => {
    expect(ruleCaps(withResults(3, 0), "mid").impact).toBeUndefined();
  });

  it("caps impact by the share of bullets that show a result", () => {
    expect(ruleCaps(withResults(16, 0), "mid").impact?.score).toBe(45);
    expect(ruleCaps(withResults(16, 6), "mid").impact).toEqual({
      score: 66,
      reason: "6 of 16 bullets show a number or result. Add one to each (users, %, time saved, team size) to raise this.",
    });
    expect(ruleCaps(withResults(16, 15), "mid").impact?.score).toBe(97);
  });

  it("counts words like doubled as a result", () => {
    const content = resumeWithBullets(["Doubled sign-ups", "Halved costs", "Built the API", "Led the team"]);
    expect(ruleCaps(content, "mid").impact?.score).toBe(73);
  });
});

describe("which bullets count as work", () => {
  it("leaves education and leisure lines out of the impact cap", () => {
    const content = {
      ...resumeWithBullets(["Built the API", "Led the team", "Ran the tests", "Cut costs by 20%"]),
    };
    content.sections.push(
      { id: "s2", heading: "Education", entries: [{ id: "s2e1", bullets: [{ id: "b9", text: "Maths (B) ICT (A)" }] }] },
      { id: "s3", heading: "Leisure Activities", entries: [{ id: "s3e1", bullets: [{ id: "b10", text: "playing the guitar" }] }] },
    );
    expect(ruleCaps(content, "mid").impact?.reason).toMatch(/^1 of 4 bullets/);
  });
});

describe("section names", () => {
  it("counts Personal Projects and Other Experience as work, but not a plain Other section", () => {
    const section = (heading: string) => ({ id: heading, heading, entries: [{ id: `${heading}-e`, bullets: [{ id: heading, text: "Built an app" }] }] });
    const content = {
      name: "Daniel Wong",
      contact: [],
      sections: ["Personal Projects", "Other Experience", "Other", "Hobbies", "Personal Details"].map(section),
    };
    expect(workBulletItems(content).map((bullet) => bullet.id)).toEqual(["Personal Projects", "Other Experience"]);
  });
});
