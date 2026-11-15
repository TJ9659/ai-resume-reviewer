import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { app } from "../app";
import { generateJson } from "../services/gemini.service";
import { ResumeModel } from "../models/resume.model";
import { ReviewModel } from "../models/review.model";
import { fakeReviewReply, makeDocx, RESUME_LINES, signedInAgent } from "./helpers";

type Agent = Awaited<ReturnType<typeof signedInAgent>>;

const uploadReview = async (agent: Agent) =>
  agent
    .post("/api/reviews")
    .field("jobType", "fullstack")
    .field("experienceLevel", "junior")
    .attach("resume", await makeDocx(RESUME_LINES), "Daniel CV.docx");

const sentPrompts = () => {
  const prompts: string[] = [];
  for (const call of vi.mocked(generateJson).mock.calls) prompts.push(call[0]);
  return prompts.join("\n");
};

describe("reviews", () => {
  beforeEach(() => {
    vi.mocked(generateJson).mockResolvedValue(fakeReviewReply());
  });

  it("sends the category weights with the review options", async () => {
    const agent = await signedInAgent("a@test.com");
    const res = await agent.get("/api/reviews/options");

    expect(res.status).toBe(200);
    expect(res.body.data.categoryWeights).toMatchObject({ impact: 20, relevance: 20, contact: 10 });
  });

  it("reviews an upload and saves the resume and the review", async () => {
    const agent = await signedInAgent("a@test.com");

    const res = await uploadReview(agent);

    expect(res.status).toBe(201);
    const resume = await ResumeModel.findById(res.body.data.resumeId);
    const review = await ReviewModel.findById(res.body.data.reviewId);
    expect(resume?.title).toBe("Daniel CV");
    expect(resume?.latestReview?.reviewId.toString()).toBe(review?._id.toString());
    expect(review?.fixes[0].edits[0].target.bulletId).toBe("b2");
    expect(review?.fixes[0].edits[0].original).toBe("Worked on the login page");
    expect(review?.fixes[1].edits.map((edit) => edit.original)).toEqual([
      "Software Engineer",
      "EXPERIENCE",
      "Kuala Lumpur",
    ]);
    expect(review?.fixes[2].edits).toEqual([]);
  });

  it("never sends the name, email, phone or profile link to Gemini", async () => {
    const agent = await signedInAgent("a@test.com");

    const res = await uploadReview(agent);

    const prompts = sentPrompts();
    expect(prompts).not.toContain("Daniel Wong");
    expect(prompts).not.toContain("daniel.wong@gmail.com");
    expect(prompts).not.toContain("345 6789");
    expect(prompts).not.toContain("github.com/danielwong");
    expect(prompts).toContain("[EMAIL_1]");

    const resume = await ResumeModel.findById(res.body.data.resumeId);
    expect(resume?.content.name).toBe("Daniel Wong");
    expect(resume?.content.contact).toEqual([
      "daniel.wong@gmail.com",
      "+60 12-345 6789",
      "github.com/danielwong",
      "Kuala Lumpur",
    ]);
  });

  it("hides details on a re-review of a saved resume too", async () => {
    const agent = await signedInAgent("a@test.com");
    const first = await uploadReview(agent);
    vi.mocked(generateJson).mockClear();

    const res = await agent
      .post(`/api/resumes/${first.body.data.resumeId}/reviews`)
      .send({ jobType: "fullstack", experienceLevel: "junior" });

    expect(res.status).toBe(201);
    const prompts = sentPrompts();
    expect(prompts).not.toContain("Daniel Wong");
    expect(prompts).not.toContain("daniel.wong@gmail.com");
    expect(prompts).toContain("[NAME_1]");
  });

  it("applies a fix to the saved resume", async () => {
    const agent = await signedInAgent("a@test.com");
    const { body } = await uploadReview(agent);

    const res = await agent
      .patch(`/api/reviews/${body.data.reviewId}/fixes/f1`)
      .send({ action: "apply", texts: ["Rebuilt the login page"] });

    expect(res.status).toBe(200);
    expect(res.body.data.contentChanged).toBe(true);
    const resume = await ResumeModel.findById(body.data.resumeId);
    const bullets = resume!.content.sections[0].entries[0].bullets;
    expect(bullets.find((bullet) => bullet.id === "b2")?.text).toBe("Rebuilt the login page");
  });

  it("applies only the ticked changes of a fix, then undoes them", async () => {
    const agent = await signedInAgent("a@test.com");
    const { body } = await uploadReview(agent);
    const fixUrl = `/api/reviews/${body.data.reviewId}/fixes/f2`;

    const apply = await agent.patch(fixUrl).send({ action: "apply", selected: [0, 2] });

    expect(apply.status).toBe(200);
    expect(apply.body.data.fix.edits.map((edit: { applied: boolean }) => edit.applied)).toEqual([true, false, true]);
    let resume = await ResumeModel.findById(body.data.resumeId);
    expect(resume!.content.sections[0].entries[0].title).toBe("Senior Software Engineer");
    expect(resume!.content.sections[0].heading).toBe("EXPERIENCE");
    expect(resume!.content.contact).not.toContain("Kuala Lumpur");

    const undo = await agent.patch(fixUrl).send({ action: "reopen" });

    expect(undo.status).toBe(200);
    expect(undo.body.data.contentChanged).toBe(true);
    resume = await ResumeModel.findById(body.data.resumeId);
    expect(resume!.content.sections[0].entries[0].title).toBe("Software Engineer");
    expect(resume!.content.contact[3]).toBe("Kuala Lumpur");
  });

  it("adds a bullet only once the brackets are filled in, and undo removes it", async () => {
    const reply = fakeReviewReply();
    reply.fixes.push({
      title: "Show your backend work",
      hint: "The role asks for APIs.",
      edits: [{ kind: "bullet", action: "add", entryId: "e1", text: "Built [number] REST endpoints" } as never],
    });
    vi.mocked(generateJson).mockResolvedValue(reply);
    const agent = await signedInAgent("a@test.com");
    const { body } = await uploadReview(agent);
    const fixUrl = `/api/reviews/${body.data.reviewId}/fixes/f4`;

    const unfilled = await agent.patch(fixUrl).send({ action: "apply" });
    expect(unfilled.status).toBe(400);

    const apply = await agent.patch(fixUrl).send({ action: "apply", texts: ["Built 12 REST endpoints"] });
    expect(apply.status).toBe(200);
    let resume = await ResumeModel.findById(body.data.resumeId);
    expect(resume!.content.sections[0].entries[0].bullets.map((bullet) => bullet.text)).toContain("Built 12 REST endpoints");

    const undo = await agent.patch(fixUrl).send({ action: "reopen" });
    expect(undo.body.data.contentChanged).toBe(true);
    resume = await ResumeModel.findById(body.data.resumeId);
    expect(resume!.content.sections[0].entries[0].bullets).toHaveLength(2);
  });

  it("asks for a missing job location, and saves it once filled in", async () => {
    const agent = await signedInAgent("a@test.com");
    const { body } = await uploadReview(agent);
    const review = await ReviewModel.findById(body.data.reviewId);
    const fix = review!.fixes.find((item) => item.title === "Complete your entry details");
    expect(fix!.edits.map((edit) => edit.target.field)).toEqual(["location"]);

    const res = await agent
      .patch(`/api/reviews/${body.data.reviewId}/fixes/${fix!.id}`)
      .send({ action: "apply", texts: ["Petaling Jaya"] });

    expect(res.status).toBe(200);
    const resume = await ResumeModel.findById(body.data.resumeId);
    expect(resume!.content.sections[0].entries[0].location).toBe("Petaling Jaya");
  });

  it("refuses a rewrite that still has [brackets]", async () => {
    const agent = await signedInAgent("a@test.com");
    const { body } = await uploadReview(agent);

    const res = await agent.patch(`/api/reviews/${body.data.reviewId}/fixes/f1`).send({ action: "apply" });

    expect(res.status).toBe(400);
  });

  it("marks a bullet you accepted on the next review, and Gemini can't change it", async () => {
    const agent = await signedInAgent("a@test.com");
    const { body } = await uploadReview(agent);
    await agent.patch(`/api/reviews/${body.data.reviewId}/fixes/f1`).send({ action: "apply", texts: ["Rebuilt the login page"] });
    vi.mocked(generateJson).mockClear();

    const res = await agent
      .post(`/api/resumes/${body.data.resumeId}/reviews`)
      .send({ jobType: "fullstack", experienceLevel: "junior" });

    expect(res.status).toBe(201);
    expect(sentPrompts()).toContain("[b2, accepted, no result] Rebuilt the login page");
    expect(sentPrompts()).toContain("[b1] Built a dashboard used by 2,000 people");
    const review = await ReviewModel.findById(res.body.data.reviewId);
    expect(review!.fixes.some((fix) => fix.edits.some((edit) => edit.target.bulletId === "b2"))).toBe(false);
  });

  it("refuses to apply a change to a bullet that was deleted", async () => {
    const agent = await signedInAgent("a@test.com");
    const { body } = await uploadReview(agent);
    const resume = await ResumeModel.findById(body.data.resumeId);
    const content = resume!.toObject().content;
    content.sections[0].entries[0].bullets = content.sections[0].entries[0].bullets.filter((bullet) => bullet.id !== "b2");
    const saved = await agent
      .patch(`/api/resumes/${body.data.resumeId}`)
      .send({ content, contentUpdatedAt: resume!.contentUpdatedAt.toISOString() });
    expect(saved.status).toBe(200);

    const res = await agent
      .patch(`/api/reviews/${body.data.reviewId}/fixes/f1`)
      .send({ action: "apply", texts: ["Rebuilt the login page"] });

    expect(res.status).toBe(409);
  });

  it("still applies a fix saved in the old one-bullet format", async () => {
    const agent = await signedInAgent("a@test.com");
    const { body } = await uploadReview(agent);
    await ReviewModel.updateOne(
      { _id: body.data.reviewId },
      { $set: { "fixes.0.edits": [], "fixes.0.bulletId": "b2", "fixes.0.original": "Worked on the login page", "fixes.0.suggestion": "Built the login page" } },
    );

    const read = await agent.get(`/api/reviews/${body.data.reviewId}`);
    const apply = await agent.patch(`/api/reviews/${body.data.reviewId}/fixes/f1`).send({ action: "apply" });

    expect(read.body.data.fixes[0].edits[0].suggestion).toBe("Built the login page");
    expect(apply.status).toBe(200);
    const resume = await ResumeModel.findById(body.data.resumeId);
    expect(resume!.content.sections[0].entries[0].bullets[1].text).toBe("Built the login page");
  });

  it("won't let another user read or change a review", async () => {
    const owner = await signedInAgent("owner@test.com");
    const stranger = await signedInAgent("stranger@test.com");
    const { body } = await uploadReview(owner);

    const read = await stranger.get(`/api/reviews/${body.data.reviewId}`);
    const apply = await stranger
      .patch(`/api/reviews/${body.data.reviewId}/fixes/f1`)
      .send({ action: "apply", texts: ["Hacked"] });

    expect(read.status).toBe(404);
    expect(apply.status).toBe(404);
  });

  it("asks for a job type before calling Gemini", async () => {
    const agent = await signedInAgent("a@test.com");

    const res = await agent
      .post("/api/reviews")
      .attach("resume", await makeDocx(RESUME_LINES), "resume.docx");

    expect(res.status).toBe(400);
    expect(generateJson).not.toHaveBeenCalled();
  });

  it("limits free samples to 3 an hour", async () => {
    vi.mocked(generateJson).mockResolvedValue({ categories: {}, fixes: [] });
    const file = await makeDocx(RESUME_LINES);
    const statuses: number[] = [];

    for (let attempt = 0; attempt < 4; attempt++) {
      const res = await request(app).post("/api/reviews/sample").attach("resume", file, "resume.docx");
      statuses.push(res.status);
    }

    expect(statuses).toEqual([200, 200, 200, 429]);
  });
});
