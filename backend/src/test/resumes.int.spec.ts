import { describe, expect, it, vi } from "vitest";
import { generateJson } from "../services/gemini.service";
import { ResumeModel } from "../models/resume.model";
import { ReviewModel } from "../models/review.model";
import { UserModel } from "../models/auth.model";
import { fakeReviewReply, makeDocx, RESUME_LINES, signedInAgent } from "./helpers";

const CONTENT = {
  name: "Li Wei",
  contact: ["li@test.com"],
  sections: [
    {
      id: "s1",
      heading: "Experience",
      entries: [{ id: "s1e1", title: "Intern", bullets: [{ id: "b1", text: "Built a tool" }] }],
    },
  ],
};

describe("resumes", () => {
  it("creates a resume, saves content, and reads it back", async () => {
    const agent = await signedInAgent("a@test.com");

    const created = await agent.post("/api/resumes").send({ title: "My resume" });
    expect(created.status).toBe(201);
    const id = created.body.data._id;

    const saved = await agent.patch(`/api/resumes/${id}`).send({ content: CONTENT });
    expect(saved.status).toBe(200);

    const read = await agent.get(`/api/resumes/${id}`);
    expect(read.status).toBe(200);
    expect(read.body.data.content.name).toBe("Li Wei");
    expect(read.body.data.content.sections[0].entries[0].bullets[0].text).toBe("Built a tool");
  });

  it("saves a project link and doesn't count an identical save as a change", async () => {
    const agent = await signedInAgent("a@test.com");
    const created = await agent.post("/api/resumes").send({ title: "Links" });
    const id = created.body.data._id;
    const withLink = structuredClone(CONTENT);
    withLink.sections[0].entries[0] = { ...withLink.sections[0].entries[0], dates: "2024", link: "github.com/li/tool", linkLabel: "Code" } as never;

    await agent.patch(`/api/resumes/${id}`).send({ content: withLink });
    const first = await ResumeModel.findById(id);
    await agent.patch(`/api/resumes/${id}`).send({ content: withLink });
    const second = await ResumeModel.findById(id);

    expect(first?.content.sections[0].entries[0].link).toBe("github.com/li/tool");
    expect(second?.contentUpdatedAt.getTime()).toBe(first?.contentUpdatedAt.getTime());
  });

  it("hides one user's resume from another user", async () => {
    const owner = await signedInAgent("owner@test.com");
    const stranger = await signedInAgent("stranger@test.com");
    const created = await owner.post("/api/resumes").send({ title: "Private" });
    const id = created.body.data._id;

    const read = await stranger.get(`/api/resumes/${id}`);
    const edit = await stranger.patch(`/api/resumes/${id}`).send({ title: "Hacked" });
    const remove = await stranger.delete(`/api/resumes/${id}`);
    const list = await stranger.get("/api/resumes");

    expect(read.status).toBe(404);
    expect(edit.status).toBe(404);
    expect(remove.status).toBe(404);
    expect(list.body.data).toEqual([]);
    expect((await ResumeModel.findById(id))?.title).toBe("Private");
  });

  it("needs a session", async () => {
    const agent = await signedInAgent("a@test.com");
    await agent.post("/api/auth/logout");

    const res = await agent.get("/api/resumes");

    expect(res.status).toBe(401);
  });

  it("rejects a file that only pretends to be a PDF", async () => {
    const agent = await signedInAgent("a@test.com");
    const created = await agent.post("/api/resumes").send({ title: "Import" });

    const res = await agent
      .post(`/api/resumes/${created.body.data._id}/import`)
      .attach("resume", Buffer.from("just some text"), "resume.pdf");

    expect(res.status).toBe(400);
    expect(generateJson).not.toHaveBeenCalled();
  });

  it("imports a Word file and keeps the real contact details", async () => {
    vi.mocked(generateJson).mockResolvedValue({ resume: fakeReviewReply().resume });
    const agent = await signedInAgent("a@test.com");
    const created = await agent.post("/api/resumes").send({ title: "Import" });

    const res = await agent
      .post(`/api/resumes/${created.body.data._id}/import`)
      .attach("resume", await makeDocx(RESUME_LINES), "resume.docx");

    expect(res.status).toBe(200);
    expect(res.body.data.content.name).toBe("Daniel Wong");
    expect(res.body.data.content.contact).toContain("daniel.wong@gmail.com");
  });

  it("deletes the account with all its resumes and reviews", async () => {
    vi.mocked(generateJson).mockResolvedValue(fakeReviewReply());
    const agent = await signedInAgent("leaving@test.com");
    await agent
      .post("/api/reviews")
      .field("jobType", "fullstack")
      .field("experienceLevel", "junior")
      .attach("resume", await makeDocx(RESUME_LINES), "resume.docx");
    expect(await ResumeModel.countDocuments()).toBe(1);
    expect(await ReviewModel.countDocuments()).toBe(1);

    const res = await agent.delete("/api/auth/me");

    expect(res.status).toBe(200);
    expect(await UserModel.countDocuments()).toBe(0);
    expect(await ResumeModel.countDocuments()).toBe(0);
    expect(await ReviewModel.countDocuments()).toBe(0);
    expect((await agent.get("/api/auth/me")).status).toBe(401);
  });
});
