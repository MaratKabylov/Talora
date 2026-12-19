import "server-only";

import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { measureServerOperation } from "@/lib/observability/server-performance";
import { sanitizeRichTextValue } from "@/lib/rich-text.server";
import { normalizePresentationSettings } from "@/lib/tests/presentation-settings";

const unavailableSchema = z.object({
  availability: z.enum(["invalid", "expired", "cancelled", "completed", "needs_consent"]),
});
const activeSchema = z.object({
  availability: z.literal("active"),
  companyName: z.string(),
  contextTitle: z.string(),
  sessionCount: z.number().int().positive(),
  completedSessionCount: z.number().int().nonnegative(),
  nextSessionId: z.string().uuid().nullable(),
  session: z.object({
    id: z.string().uuid(),
    status: z.enum(["not_started", "in_progress", "completed", "expired", "cancelled"]),
    deadlineAt: z.string().nullable(),
    test: z.object({
      title: z.string(),
      description: z.string().nullable(),
      instructions: z.string().nullable(),
      presentationSettings: z.unknown().transform(normalizePresentationSettings),
    }),
  }),
});
const overviewSchema = z.union([unavailableSchema, activeSchema]);
export type AssessmentTestOverview = z.infer<typeof overviewSchema>;
type OverviewRequest = { assessmentType: "candidate" | "employee"; token: string; sessionId: string };

export async function getAssessmentTestOverview(request: OverviewRequest): Promise<AssessmentTestOverview> {
  if (!/^[a-f0-9]{64}$/i.test(request.token) || !z.string().uuid().safeParse(request.sessionId).success) {
    return { availability: "invalid" };
  }
  return measureServerOperation("assessment.load_test_overview", async () => {
    const { data, error } = await createAdminClient().rpc("read_assessment_test_overview_v2", {
      p_scope: request.assessmentType, p_token: request.token, p_session_id: request.sessionId,
    });
    if (error) throw new Error("Unable to load the assessment test overview.");
    const parsed = overviewSchema.safeParse(data);
    if (!parsed.success) throw new Error("Unexpected assessment test overview response.");
    const overview = parsed.data;
    if (overview.availability !== "active") return overview;
    if (overview.session.id !== request.sessionId.toLowerCase() || overview.completedSessionCount > overview.sessionCount) {
      throw new Error("Inconsistent assessment test overview response.");
    }
    return { ...overview, session: { ...overview.session, test: { ...overview.session.test,
      description: sanitizeRichTextValue(overview.session.test.description),
      instructions: sanitizeRichTextValue(overview.session.test.instructions),
    } } };
  });
}
