import { describe, expect, it } from "vitest";
import { addLinks, linkText } from "./resume-text.service";

describe("linkText", () => {
  it("joins a link split into pieces and shows the address once", () => {
    const text =
      "[https://](https://github.com/danielwong)[github.com/](https://github.com/danielwong)[danielwong](https://github.com/danielwong) | " +
      "[https://](https://www.linkedin.com/in/daniel-wong)[www.linkedin.com/](https://www.linkedin.com/in/daniel-wong)[in/daniel-wong](https://www.linkedin.com/in/daniel-wong)";

    expect(linkText(text)).toBe("https://github.com/danielwong | https://www.linkedin.com/in/daniel-wong");
  });

  it("keeps a label and adds the address behind it", () => {
    const text = "Lost and Found System | Laravel [[GitHub Link]](https://github.com/danielwong/lost-and-found)";

    expect(linkText(text)).toBe(
      "Lost and Found System | Laravel [GitHub Link] https://github.com/danielwong/lost-and-found",
    );
  });

  it("drops mailto addresses and links that aren't web addresses", () => {
    expect(linkText("[daniel.wong@gmail.com](mailto:daniel.wong@gmail.com) | KL")).toBe("daniel.wong@gmail.com | KL");
    expect(linkText("Wallet | Vue | [Website](https://[GitHub Link])")).toBe("Wallet | Vue | Website");
  });

  it("leaves text without links alone", () => {
    const text = "Stock Market Application | Spring Boot [GitHub Link]\nBuilt 12 REST endpoints";

    expect(linkText(text)).toBe(text);
  });
});

describe("addLinks", () => {
  const page = [
    "https://github.com/danielwong",
    "Stock Market Application | Spring Boot [GitHub Link]",
    "Digital Wallet | Vue [GitHub Link]",
    "Lost and Found | Laravel [GitHub Link]",
  ].join("\n");

  it("puts each project's address after its own label, in order", () => {
    const links = [
      { text: "https://github.com/danielwong", url: "https://github.com/danielwong" },
      { text: "GitHub Link]", url: "https://github.com/danielwong/stock-market-app" },
      { text: "GitHub Link]", url: "https://github.com/danielwong/wallet" },
      { text: "[GitHub Link]", url: "https://github.com/danielwong/lost-and-found" },
    ];

    expect(addLinks(page, links).split("\n")).toEqual([
      "https://github.com/danielwong",
      "Stock Market Application | Spring Boot [GitHub Link] https://github.com/danielwong/stock-market-app",
      "Digital Wallet | Vue [GitHub Link] https://github.com/danielwong/wallet",
      "Lost and Found | Laravel [GitHub Link] https://github.com/danielwong/lost-and-found",
    ]);
  });

  it("adds nothing when the address is already visible, even if the link is split into pieces", () => {
    const text = "daniel.wong@gmail.com | https://www.linkedin.com/in/daniel-wong";
    const links = [
      { text: "daniel.wong@gmail.com", url: "mailto:daniel.wong@gmail.com" },
      { text: "https://", url: "https://www.linkedin.com/in/daniel-wong" },
      { text: "www.linkedin.com/", url: "https://www.linkedin.com/in/daniel-wong" },
      { text: "in/daniel-wong", url: "https://www.linkedin.com/in/daniel-wong" },
    ];

    expect(addLinks(text, links)).toBe(text);
  });

  it("skips links that aren't web addresses", () => {
    expect(addLinks("Wallet | Website", [{ text: "Website", url: "https://[GitHub Link]" }])).toBe("Wallet | Website");
  });
});
