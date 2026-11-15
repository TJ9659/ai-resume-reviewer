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

    const loadedAt = created.body.data.contentUpdatedAt;
    const saved = await agent.patch(`/api/resumes/${id}`).send({ content: CONTENT, contentUpdatedAt: loadedAt });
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

    const saved = await agent
      .patch(`/api/resumes/${id}`)
      .send({ content: withLink, contentUpdatedAt: created.body.data.contentUpdatedAt });
    const first = await ResumeModel.findById(id);
    await agent.patch(`/api/resumes/${id}`).send({ content: withLink, contentUpdatedAt: saved.body.data.contentUpdatedAt });
    const second = await ResumeModel.findById(id);

    expect(first?.content.sections[0].entries[0].link).toBe("github.com/li/tool");
    expect(second?.contentUpdatedAt.getTime()).toBe(first?.contentUpdatedAt.getTime());
  });

  it("refuses an autosave made from an older copy, and keeps the newer content", async () => {
    const agent = await signedInAgent("daniel@test.com");
    const created = await agent.post("/api/resumes").send({ title: "Daniel Wong" });
    const id = created.body.data._id;
    const loadedAt = created.body.data.contentUpdatedAt;

    const first = await agent.patch(`/api/resumes/${id}`).send({ content: CONTENT, contentUpdatedAt: loadedAt });
    expect(first.status).toBe(200);
    expect(new Date(first.body.data.contentUpdatedAt).getTime()).toBeGreaterThan(new Date(loadedAt).getTime());

    const stale = structuredClone(CONTENT);
    stale.name = "Daniel Wong";
    const second = await agent.patch(`/api/resumes/${id}`).send({ content: stale, contentUpdatedAt: loadedAt });
    expect(second.status).toBe(409);
    expect((await ResumeModel.findById(id))?.content.name).toBe("Li Wei");

    const fresh = await agent
      .patch(`/api/resumes/${id}`)
      .send({ content: stale, contentUpdatedAt: first.body.data.contentUpdatedAt });
    expect(fresh.status).toBe(200);
    expect((await ResumeModel.findById(id))?.content.name).toBe("Daniel Wong");
  });

  it("needs the loaded time to save content, but not to rename", async () => {
    const agent = await signedInAgent("daniel@test.com");
    const created = await agent.post("/api/resumes").send({ title: "Daniel Wong" });
    const id = created.body.data._id;

    const noTime = await agent.patch(`/api/resumes/${id}`).send({ content: CONTENT });
    const renamed = await agent.patch(`/api/resumes/${id}`).send({ title: "Daniel Wong CV" });

    expect(noTime.status).toBe(400);
    expect(renamed.status).toBe(200);
    expect(renamed.body.data.title).toBe("Daniel Wong CV");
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
    expect(res.body.data.contentUpdatedAt).toBe((await ResumeModel.findById(created.body.data._id))?.contentUpdatedAt.toISOString());
  });

  it("reads the address behind a link in a Word file, and hides it from Gemini", async () => {
    vi.mocked(generateJson).mockResolvedValue({ resume: fakeReviewReply().resume });
    const agent = await signedInAgent("a@test.com");
    const created = await agent.post("/api/resumes").send({ title: "Import" });
    const lines = [
      ...RESUME_LINES,
      "PROJECTS",
      { text: "Lost and Found System | Laravel ", label: "GitHub Link", url: "https://github.com/danielwong/lost-and-found" },
    ];

    await agent.post(`/api/resumes/${created.body.data._id}/import`).attach("resume", await makeDocx(lines), "resume.docx");

    const prompt = vi.mocked(generateJson).mock.calls[0][0];
    expect(prompt).toMatch(/Lost and Found System \| Laravel GitHub Link \[LINK_\d+ github\.com\]/);
    expect(prompt).not.toContain("danielwong/lost-and-found");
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
