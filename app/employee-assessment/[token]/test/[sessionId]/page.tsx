import { AssessmentTestPage } from "@/components/assessment/assessment-test-page";

type TestParams = Promise<{ sessionId: string; token: string }>;
type TestSearchParams = Promise<{ error?: string; review?: string; section?: string }>;

export default async function EmployeeAssessmentTestPage({
  params,
  searchParams,
}: {
  params: TestParams;
  searchParams: TestSearchParams;
}) {
  const { sessionId, token } = await params;
  return (
    <AssessmentTestPage
      assessmentType="employee"
      token={token}
      sessionId={sessionId}
      feedback={await searchParams}
    />
  );
}
