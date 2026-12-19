import { redirect } from "next/navigation";

import { AssessmentShell, AssessmentUnavailable } from "@/components/assessment/assessment-shell";
import { AssessmentCompletionRecovery } from "@/components/assessment/completion-recovery";
import { AssessmentTestFlow } from "@/components/assessment/assessment-test-flow";
import { TestTakingGuard } from "@/components/assessment/test-taking-guard";
import { getAssessmentSectionSnapshot } from "@/lib/assessment/section-data";
import { getAssessmentTestOverview } from "@/lib/assessment/test-overview";

type AssessmentType = "candidate" | "employee";

const ROOT_PATH: Record<AssessmentType, string> = {
  candidate: "/assessment",
  employee: "/employee-assessment",
};

// Shared server page for candidate and employee test sessions.
export async function AssessmentTestPage({
  assessmentType,
  token,
  sessionId,
  feedback,
}: {
  assessmentType: AssessmentType;
  token: string;
  sessionId: string;
  feedback: { error?: string; review?: string; section?: string };
}) {
  const root = `${ROOT_PATH[assessmentType]}/${token}`;
  const overview = await getAssessmentTestOverview({ assessmentType, token, sessionId });

  if (overview.availability === "needs_consent") {
    redirect(root);
  }

  if (overview.availability !== "active") {
    if (overview.availability === "completed") {
      redirect(`${root}/complete`);
    }

    return <AssessmentUnavailable state={overview.availability} />;
  }

  const session = overview.session;

  if (session.status === "completed") {
    if (!overview.nextSessionId) {
      return (
        <AssessmentShell companyName={overview.companyName}>
          <AssessmentCompletionRecovery assessmentType={assessmentType} token={token} sessionId={sessionId} />
        </AssessmentShell>
      );
    }
    redirect(`${root}/test/${overview.nextSessionId}`);
  }

  if (session.status !== "in_progress") {
    redirect(`${root}/profile`);
  }

  const snapshot = await getAssessmentSectionSnapshot({
    assessmentType,
    token,
    sessionId,
    requestedIndex: feedback.section,
    review: feedback.review,
  });
  if (!snapshot) return <AssessmentUnavailable state="invalid" />;

  return (
    <TestTakingGuard>
      <AssessmentShell companyName={overview.companyName}>
        {/* A new server render (e.g. a completion error) must restore fresh form state.
            In-test section transitions only update client state and never change this key. */}
        <AssessmentTestFlow
          key={`${sessionId}:${crypto.randomUUID()}`}
          snapshot={snapshot}
          assessmentType={assessmentType}
          token={token}
          sessionId={sessionId}
          initialDeadlineAt={session.deadlineAt}
          contextTitle={overview.contextTitle}
          testTitle={session.test.title}
          description={session.test.description}
          instructions={session.test.instructions}
          presentationSettings={session.test.presentationSettings}
          completedSessionCount={overview.completedSessionCount}
          sessionCount={overview.sessionCount}
          error={feedback.error}
        />
      </AssessmentShell>
    </TestTakingGuard>
  );
}
