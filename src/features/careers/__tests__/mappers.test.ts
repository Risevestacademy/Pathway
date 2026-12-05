import { toCareer, toCareerDetail } from "../api/mappers";
import type { CareerDetailDto } from "../api/dtos";

describe("career mappers", () => {
  it("maps a catalogue item to the career domain shape", () => {
    expect(toCareer({
      id: "1",
      slug: "frontend",
      title: "Frontend Developer",
      description: "",
      iconKey: "code",
      targetLevels: ["STUDENT"],
      topicCount: 2,
      resourceCount: 3,
    })).toEqual({
      id: "1",
      slug: "frontend",
      title: "Frontend Developer",
      shortDescription: "",
    });
  });

  it("maps the catalogue description to the career card description", () => {
    expect(toCareer({
      id: "1",
      slug: "frontend",
      title: "Frontend Developer",
      description: "Builds web interfaces.",
      iconKey: "code",
      targetLevels: ["STUDENT"],
      topicCount: 2,
      resourceCount: 3,
    }).shortDescription).toBe("Builds web interfaces.");
  });

  it("maps the documented nested detail response and parses projection decimals", () => {
    const dto: CareerDetailDto = {
      pathwayId: "pathway-1",
      overview: {
        title: "Data Analyst",
        description: "Turn data into useful insights.",
        roleSummary: "Analyze business data.",
        exampleActivities: ["Clean data"],
        imageUrl: null,
        skills: [{ id: "sql", name: "SQL", importance: "REQUIRED" }],
        topicCount: 6,
        resourceCount: 12,
      },
      projection: [
        {
          id: "projection-1",
          type: "SALARY",
          geography: "United States",
          sourceId: "survey",
          period: "May 2024",
          median: "95000.00",
          percentile25: "75000.00",
          percentile75: "120000.00",
          currency: "USD",
          payPeriod: "year",
          grossOrNet: "gross",
          experienceLevel: "entry-level",
          baseYear: 2024,
          baseValue: "85000.00",
          projectedYear: 2025,
          projectedValue: "95000.00",
          growthPercent: "8.00",
          demandLevel: "LOW",
        },
      ],
      requirements: {
        courses: [{
          id: "course-1",
          title: "Data analysis foundations",
          provider: "Example Academy",
          url: "https://example.com/course",
          costStatus: "FREE",
          estimatedWeeks: 6,
          badgeImageUrl: null,
        }],
        certifications: [],
      },
    };

    const detail = toCareerDetail(dto, "career-1");

    expect(detail.id).toBe("career-1");
    expect(detail.slug).toBe("data-analyst");
    expect(detail.title).toBe("Data Analyst");
    expect(detail.skills).toEqual([{ id: "sql", name: "SQL" }]);
    expect(detail.outlook[0]).toMatchObject({
      median: 95000,
      percentile25: 75000,
      percentile75: 120000,
      growthPercent: 8,
      source: "survey",
    });
    expect(detail.requirements.courses[0].title).toBe("Data analysis foundations");
    expect(detail.pathway).toEqual({
      id: "pathway-1",
      title: "Data Analyst",
      stepCount: null,
    });
  });

  it("maps missing or malformed projection values to null", () => {
    const dto: CareerDetailDto = {
      pathwayId: null,
      overview: {
        title: "Data Analyst",
        description: null,
        roleSummary: null,
        exampleActivities: [],
        imageUrl: null,
        skills: [],
        topicCount: 0,
        resourceCount: 0,
      },
      projection: [{
        id: "projection-1",
        type: "SALARY",
        geography: null,
        sourceId: null,
        period: null,
        median: "not-a-number",
        percentile25: null,
        percentile75: null,
        currency: null,
        payPeriod: null,
        grossOrNet: null,
        experienceLevel: null,
        baseYear: null,
        baseValue: null,
        projectedYear: null,
        projectedValue: null,
        growthPercent: null,
        demandLevel: null,
      }],
      requirements: { courses: [], certifications: [] },
    };
    const detail = toCareerDetail(dto, "career-1");

    expect(detail.outlook[0].median).toBeNull();
    expect(detail.outlook[0].percentile25).toBeNull();
    expect(detail.skills).toEqual([]);
    expect(detail.pathway).toBeNull();
  });
});
