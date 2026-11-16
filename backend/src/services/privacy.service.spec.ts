import { describe, expect, it } from "vitest";
import { hideDetails, restoreDetails } from "./privacy.service";

const RESUME = `Daniel Wong
daniel.wong@gmail.com | +60 12-345 6789 | linkedin.com/in/daniel-wong | Kuala Lumpur
12, Jalan Bukit Bintang

EXPERIENCE
Software Engineer, Acme | Jan 2021 - 2023
Built a dashboard in Node.js/Express and ASP.NET used by 2,000 people.
Daniel Wong Award for best intern, 2020 - 2021.`;

describe("hideDetails", () => {
  it("removes the name, email, phone, link and street address", () => {
    const { text } = hideDetails(RESUME);

    expect(text).not.toContain("Daniel");
    expect(text).not.toContain("daniel.wong@gmail.com");
    expect(text).not.toContain("345 6789");
    expect(text).not.toContain("daniel-wong");
    expect(text).not.toContain("Bukit Bintang");
    expect(text).toContain("[NAME_1]");
    expect(text).toContain("[EMAIL_1]");
    expect(text).toContain("[PHONE_1]");
    expect(text).toContain("[LINK_1 linkedin.com]");
    expect(text).toContain("[STREET_ADDRESS_1]");
  });

  it("keeps dates, numbers and tech names", () => {
    const { text } = hideDetails(RESUME);

    expect(text).toContain("Jan 2021 - 2023");
    expect(text).toContain("2020 - 2021");
    expect(text).toContain("2,000 people");
    expect(text).toContain("Node.js/Express");
    expect(text).toContain("ASP.NET");
    expect(text).toContain("Kuala Lumpur");
  });

  it("uses the known name when there is one", () => {
    const { text } = hideDetails("Name: Li Wei\nLed a team. Li Wei award. Linux.", "Li Wei");

    expect(text).toBe("Name: [NAME_1]\nLed a team. [NAME_1] award. Linux.");
  });

  it("does not treat a title line as a name", () => {
    const { text } = hideDetails("Curriculum Vitae\nSomeone");

    expect(text).toBe("Curriculum Vitae\nSomeone");
  });

  it("gives the same detail the same placeholder", () => {
    const { text } = hideDetails("a@b.com and again a@b.com, also c@d.com");

    expect(text).toBe("[EMAIL_1] and again [EMAIL_1], also [EMAIL_2]");
  });
});

describe("restoreDetails", () => {
  it("puts every detail back, even deep inside objects", () => {
    const { text, restore } = hideDetails(RESUME);
    const aiOutput = {
      resume: { name: "[NAME_1]", contact: ["[EMAIL_1]", "[PHONE_1]", "[LINK_1 linkedin.com]"] },
      fixes: [{ hint: "Move [STREET_ADDRESS_1] out." }],
      score: 70,
    };

    expect(restoreDetails(text, restore)).toBe(RESUME);
    expect(restoreDetails(aiOutput, restore)).toEqual({
      resume: {
        name: "Daniel Wong",
        contact: ["daniel.wong@gmail.com", "+60 12-345 6789", "linkedin.com/in/daniel-wong"],
      },
      fixes: [{ hint: "Move 12, Jalan Bukit Bintang out." }],
      score: 70,
    });
  });

  it("restores a link placeholder that lost its site label", () => {
    const { restore } = hideDetails("github.com/daniel");

    expect(restoreDetails("[LINK_1]", restore)).toBe("github.com/daniel");
  });
  it("hides a phone written with the country code in brackets, leaving nothing behind", () => {
    const { text } = hideDetails("daniel.wong@gmail.com | +(60) 12-345 6789 | Kuala Lumpur", "Daniel Wong");

    expect(text).toBe("[EMAIL_1] | [PHONE_1] | Kuala Lumpur");
  });
});
