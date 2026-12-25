import type { AssessmentDomain } from "@/lib/scoring/types";

import type { AssessmentReportGroup } from "./types";

export const ASSESSMENT_REPORT_GROUP_TITLES: Record<AssessmentReportGroup, string> = {
  behavior: "Поведенческий профиль",
  cognitive: "Когнитивные показатели",
  knowledge_skills: "Профессиональные знания и навыки",
  motivation: "Мотивационный профиль",
  other: "Прочие измерения",
  personality: "Личностный профиль",
  work_competencies: "Рабочие компетенции",
};

export function resolveAssessmentReportGroup(input: {
  assessmentDomain: AssessmentDomain;
}): AssessmentReportGroup {
  if (input.assessmentDomain === "learning" || input.assessmentDomain === "attention") {
    return "cognitive";
  }
  if (input.assessmentDomain === "motivation") return "motivation";
  if (input.assessmentDomain === "personality") return "personality";
  if (input.assessmentDomain === "behavior") return "behavior";
  if (["knowledge", "skills", "sjt"].includes(input.assessmentDomain)) {
    return "knowledge_skills";
  }
  return "other";
}
