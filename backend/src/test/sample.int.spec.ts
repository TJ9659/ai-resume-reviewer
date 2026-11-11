import { describe, expect, it, vi } from "vitest";
import request from "supertest";
import { app } from "../app";
import { generateJson } from "../services/gemini.service";
import { fakeReviewReply, makeDocx, RESUME_LINES } from "./helpers";

const sampleReply = (resume: unknown) => ({
  resume,
  problems: [],
  categories: { impact: 70, relevance: 70, actionVerbs: 90, structure: 80, brevity: 80, language: 80, contact: 90 },
  fixes: [],
});

const postSample = async () =>
  request(app).post("/api/reviews/sample").attach("resume", await makeDocx(RESUME_LINES), "resume.docx");

describe("free sample", () => {
  it("lowers scores the rule checks disagree with", async () => {
    vi.mocked(generateJson).mockResolvedValue(sampleReply(fakeReviewReply().resume));

    const res = await postSample();

    expect(res.status).toBe(200);
    expect(res.body.data.categories.actionVerbs).toBe(40);
    expect(res.body.data.categories.contact).toBe(90);
    expect(res.body.data.score).toBe(71);
  });

  it("keeps Gemini's scores when the resume comes back empty", async () => {
    vi.mocked(generateJson).mockResolvedValue(sampleReply({ name: "", contact: [], sections: [] }));

    const res = await postSample();

    expect(res.status).toBe(200);
    expect(res.body.data.categories.actionVerbs).toBe(90);
    expect(res.body.data.categories.contact).toBe(90);
  });
});
