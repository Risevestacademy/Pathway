export type OpportunityType =
  | "INTERNSHIP"
  | "JOB"
  | "FELLOWSHIP"
  | "HACKATHON"
  | "SCHOLARSHIP"
  | "PROGRAMME";

export interface OpportunitySummaryDto {
  id: string;
  title: string;
  type: OpportunityType;
  organisation: string;
  location: string;
  status: string;
  deadline: string | null;
  summary: string;
  isSaved?: boolean;
  skills?: { id: string; name: string }[];
}

export interface OpportunityDetailDto
  extends Pick<
    OpportunitySummaryDto,
    "id" | "title" | "type" | "organisation" | "location" | "status" | "deadline"
  > {
  summary?: string;
  isSaved?: boolean;
  description: string;
  responsibilities: string[];
  audience: string[];
  pay: string | null;
  duration: string | null;
  startDate: string | null;
  applyUrl: string;
  careers: { id: string; title: string }[];
  skills: { id: string; name: string }[];
}
