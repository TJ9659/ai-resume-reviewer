import { describe, expect, it } from "vitest";
import { linkText } from "./resume-text.service";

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
