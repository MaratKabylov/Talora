"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type SyntheticEvent,
} from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RichTextContent } from "@/components/ui/rich-text-content";
import {
  requestedSectionIndex,
  type AssessmentSectionSnapshot,
  type PublicFlowQuestion as FlowQuestion,
  type PublicFlowSection as FlowSection,
  type SectionSavedAnswer as SavedAnswer,
} from "@/lib/assessment/section-contract";
import { fetchAssessmentSection, firstQuestionIndex, saveAssessmentSection, sectionUrl } from "@/lib/assessment/section-navigation";
import { requestAssessmentCompletionUntilSettled } from "@/lib/assessment/completion-contract";
import { reportClientOperation } from "@/lib/observability/client-performance";
import type { TestPresentationSettings } from "@/lib/tests/presentation-settings";
import { draftForQuestion, hasDraftAnswer, questionIdFromTarget, savedAnswerFromDraft } from "./answer-draft";
import { OneQuestionForm } from "./one-question-form";
import { SectionQuestionsForm, type SectionContentItem } from "./section-questions-form";
import { createId, postControl } from "./session-control-client";
import {
  EmptyTestCard,
  IntegrityNotice,
  SectionCompleteNotice,
  SessionLockScreen,
  SessionStatusPanel,
  TabWarningDialog,
  TimerWarning,
} from "./session-views";
import { useFlowGuards } from "./use-flow-guards";
import { useIntegrityMonitor } from "./use-integrity-monitor";
import { useQuestionTimer } from "./use-question-timer";
import { useSectionAutosave } from "./use-section-autosave";
import { useSectionPrefetch } from "./use-section-prefetch";
import { useLeaseHeartbeat, useSessionLease } from "./use-session-lease";

type AssessmentTestSessionProps = {
  assessmentType?: "candidate" | "employee";
  answers: Record<string, SavedAnswer>;
  initialDeadlineAt: string | null;
  otherVisibleQuestionCount: number;
  presentationSettings: TestPresentationSettings;
  questionOffset: number;
  reviewMode: boolean;
  section: FlowSection | null;
  sectionCount: number;
  sectionIndex: number;
  sessionId: string;
  testInstructions: string | null;
  token: string;
  onSectionChange: (snapshot: AssessmentSectionSnapshot) => void;
};

function visibleQuestionsFor(section: FlowSection | null, answers: Record<string, SavedAnswer>) {
  return (section?.questions ?? []).filter(
    (question) => !question.remediationParentId || answers[question.remediationParentId]?.remediationRequired === true,
  );
}

const isTextEntry = (target: EventTarget) =>
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLInputElement && ["text", "search"].includes(target.type));

// Controlled test session for candidates and employees: lease, answers, section
// navigation and completion all go through the V2 session APIs.
export function AssessmentTestSession({
  assessmentType = "candidate",
  answers,
  initialDeadlineAt,
  otherVisibleQuestionCount: initialOtherVisibleQuestionCount,
  presentationSettings,
  questionOffset: initialQuestionOffset,
  reviewMode: initialReviewMode,
  section: initialSection,
  sectionCount: initialSectionCount,
  sectionIndex: initialSectionIndex,
  sessionId,
  testInstructions,
  token,
  onSectionChange,
}: AssessmentTestSessionProps) {
  const guards = useFlowGuards();
  const { completionPendingRef, mountedRef, navigatingRef, sectionPrefetch, sectionRequestRef } = guards;
  const completionSubmittingRef = useRef(false);
  const [completionPending, setCompletionPending] = useState(false);
  const [completionSubmitting, setCompletionSubmitting] = useState(false);
  const [navigatedSection, setNavigatedSection] = useState<AssessmentSectionSnapshot | null>(null);
  const section = navigatedSection ? navigatedSection.section : initialSection;
  const sectionIndex = navigatedSection?.sectionIndex ?? initialSectionIndex;
  const sectionCount = navigatedSection?.sections.length ?? initialSectionCount;
  const questionOffset = navigatedSection?.questionOffset ?? initialQuestionOffset;
  const otherVisibleQuestionCount = navigatedSection?.otherVisibleQuestionCount ?? initialOtherVisibleQuestionCount;
  const reviewMode = navigatedSection?.reviewMode ?? initialReviewMode;
  const [sectionLoading, setSectionLoading] = useState(false);
  const questionDirtyRef = useRef(false);
  const questionSubmittingRef = useRef(false);
  const sectionSubmittingRef = useRef(false);
  const [sectionSaving, setSectionSaving] = useState(false);
  const [sessionAnswers, setSessionAnswers] = useState(answers);
  const [questionError, setQuestionError] = useState<string | null>(null);
  const [remediationFeedback, setRemediationFeedback] = useState(new Map<string, string>());
  const [tabWarning, setTabWarning] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const lastQuestionIdRef = useRef<string | null>(null);

  const { applyControlResponse, claimSession, clientIdRef, deviceIdRef, identity, lockState, remainingSeconds,
    terminalNavigating, timerWarning } = useSessionLease({ assessmentType, guards, initialDeadlineAt, sessionId, token });
  const { markQuestionTimeSaved, pauseQuestionTimer, questionTimeSeconds, resetQuestionTimers, startQuestionTimer } =
    useQuestionTimer({
      canRun: lockState === "active" && !tabWarning,
      captureQuestionTime: presentationSettings.captureQuestionTime,
      initialAnswers: answers,
    });

  const questionsById = useMemo(
    () => new Map((section?.questions ?? []).map((question) => [question.id, question])),
    [section],
  );
  const visibleQuestions = useMemo(() => visibleQuestionsFor(section, sessionAnswers), [section, sessionAnswers]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(() => {
    const firstIncomplete = visibleQuestions.findIndex((question) => !answers[question.id]);
    if (firstIncomplete >= 0) {
      return firstIncomplete;
    }
    return reviewMode && visibleQuestions.length > 0 ? visibleQuestions.length - 1 : -1;
  });
  const isOneQuestion = presentationSettings.presentationMode === "one_question";
  const assessmentPath =
    assessmentType === "employee" ? `/employee-assessment/${token}` : `/assessment/${token}`;
  const testPath = `${assessmentPath}/test/${sessionId}`;
  const currentSectionUrlRef = useRef(sectionUrl(testPath, sectionIndex, reviewMode));
  const activeQuestion =
    isOneQuestion && currentQuestionIndex >= 0
      ? visibleQuestions[currentQuestionIndex] ?? null
      : null;
  const [forcedChoiceCompletion, setForcedChoiceCompletion] = useState<Record<string, boolean>>({});
  const forcedChoiceIsComplete = useCallback(
    (question: FlowQuestion) => {
      const localCompletion = forcedChoiceCompletion[question.id];
      if (localCompletion !== undefined) return localCompletion;
      const stored = sessionAnswers[question.id]?.answerJson;
      return (
        typeof stored?.mostOptionId === "string" &&
        typeof stored?.leastOptionId === "string" &&
        stored.mostOptionId !== stored.leastOptionId
      );
    },
    [forcedChoiceCompletion, sessionAnswers],
  );
  const isActiveAnswerComplete = activeQuestion
    ? activeQuestion.questionType !== "forced_choice" || forcedChoiceIsComplete(activeQuestion)
    : false;
  const areSectionForcedChoicesComplete = visibleQuestions
    .filter((question) => question.isRequired && question.questionType === "forced_choice")
    .every(forcedChoiceIsComplete);
  const totalVisibleQuestionCount = otherVisibleQuestionCount + visibleQuestions.length;
  const sectionContent = useMemo<SectionContentItem[]>(
    () =>
      [
        ...(section?.contentBlocks ?? []).map((block) => ({
          block,
          kind: "content-block" as const,
          orderIndex: block.orderIndex,
          sortIndex: block.positionIndex * 2,
        })),
        ...visibleQuestions.map((question) => ({
          kind: "question" as const,
          orderIndex: question.orderIndex,
          question,
          sortIndex: question.orderIndex * 2 - 1,
        })),
      ].sort(
        (left, right) =>
          left.sortIndex - right.sortIndex || left.orderIndex - right.orderIndex,
      ),
    [section, visibleQuestions],
  );

  const { cancelScheduledAutosaves, drainAutosaves, hasAutosavesInFlight, retryAutosavesNow, savedAt, saveState,
    scheduleAutosave, setSavedAt, setSaveState } = useSectionAutosave({
    applyControlResponse, formRef, guards, identity, isOneQuestion, lastQuestionIdRef, lockState,
    markQuestionTimeSaved, questionsById, questionTimeSeconds, section, sectionSubmittingRef,
  });

  const showTabWarning = useCallback(() => setTabWarning(true), []);
  const { handleClipboard, integrityNotice } = useIntegrityMonitor({
    applyControlResponse, guards, identity, lastQuestionIdRef, lockState, onPageReturn: showTabWarning, pauseQuestionTimer,
  });

  const markConnectionLost = useCallback(() => setSaveState("offline"), [setSaveState]);
  const markHeartbeatFailed = useCallback(() => setSaveState(navigator.onLine ? "error" : "offline"), [setSaveState]);
  useLeaseHeartbeat({
    applyControlResponse, guards, identity, lockState,
    onConnectionLost: markConnectionLost, onConnectionRestored: retryAutosavesNow, onHeartbeatFailed: markHeartbeatFailed,
  });

  useSectionPrefetch({ assessmentType, guards, lockState, reviewMode, section, sectionCount, sectionIndex, sessionId, token });

  useEffect(() => {
    if (!isOneQuestion || !activeQuestion) {
      pauseQuestionTimer();
      return;
    }

    lastQuestionIdRef.current = activeQuestion.id;
    startQuestionTimer(activeQuestion.id);
    return pauseQuestionTimer;
  }, [activeQuestion, isOneQuestion, pauseQuestionTimer, startQuestionTimer]);

  function updateForcedChoiceCompletion(form: HTMLFormElement, question: FlowQuestion) {
    setForcedChoiceCompletion((current) => ({
      ...current,
      [question.id]: hasDraftAnswer(question, draftForQuestion(form, question)),
    }));
  }

  function handleInput(event: FormEvent<HTMLFormElement>) {
    questionDirtyRef.current = true;
    const questionId = questionIdFromTarget(event.target);
    if (questionId) {
      startQuestionTimer(questionId);
    }
    scheduleAutosave(questionId, isTextEntry(event.target) ? 800 : 0);
  }

  function handleChange(event: FormEvent<HTMLFormElement>) {
    questionDirtyRef.current = true;
    const target = event.target;
    const questionId = questionIdFromTarget(target);
    if (questionId) {
      startQuestionTimer(questionId);
    }
    const changedQuestion = questionId ? questionsById.get(questionId) : null;
    if (changedQuestion?.questionType === "forced_choice") {
      updateForcedChoiceCompletion(event.currentTarget, changedQuestion);
    }
    if (isTextEntry(target)) {
      return;
    }
    scheduleAutosave(questionId, 0);
  }

  function handleOneQuestionChange(event: FormEvent<HTMLFormElement>) {
    questionDirtyRef.current = true;
    const questionId = questionIdFromTarget(event.target);
    if (questionId) {
      startQuestionTimer(questionId);
    }
    if (activeQuestion?.id === questionId && activeQuestion.questionType === "forced_choice") {
      updateForcedChoiceCompletion(event.currentTarget, activeQuestion);
    }
  }

  function handleBlur(event: SyntheticEvent<HTMLFormElement>) {
    const questionId = questionIdFromTarget(event.target);
    if (questionId) {
      pauseQuestionTimer();
      scheduleAutosave(questionId, 0);
    }
  }

  async function completeSavedSession(retryScoring = false) {
    if (completionSubmittingRef.current || navigatingRef.current || !mountedRef.current || lockState !== "active") return;
    completionSubmittingRef.current = true;
    completionPendingRef.current = true;
    setCompletionPending(true);
    setCompletionSubmitting(true);
    setQuestionError(null);
    const completionStartedAt = performance.now();
    let completionOutcome: "success" | "failure" = "failure";
    sectionPrefetch.clear();
    pauseQuestionTimer();
    try {
      await drainAutosaves();
      if (!mountedRef.current || navigatingRef.current) return;
      const response = await requestAssessmentCompletionUntilSettled({ assessmentType, token, sessionId,
        clientId: clientIdRef.current, deviceId: deviceIdRef.current, retryScoring });
      completionOutcome = "success";
      if (!mountedRef.current || navigatingRef.current) return;
      if (response.status === "incomplete") {
        completionPendingRef.current = false;
        setCompletionPending(false);
        setQuestionError(`Не все ответы подтверждены. Проверьте секцию ${response.sectionIndex + 1} и повторите завершение.`);
        if (activeQuestion) startQuestionTimer(activeQuestion.id);
      } else if (response.status === "processing") {
        setQuestionError("Результаты ещё обрабатываются. Можно повторить проверку через несколько секунд.");
      } else if (response.status === "scoring_failed") {
        setQuestionError("Расчёт результатов временно не выполнен. Ответы сохранены — повторите обработку.");
      } else if (response.status === "expired") {
        // Keep the existing time-expired scoring/event path, not a new scoring implementation.
        const expired = await postControl({ ...identity(), operation: "expire", clientEventId: createId() });
        if (mountedRef.current && !navigatingRef.current) applyControlResponse(expired);
      } else applyControlResponse(response);
    } catch {
      if (mountedRef.current) setQuestionError("Не удалось завершить тест. Ответы уже сохранены — повторите завершение.");
    } finally {
      completionSubmittingRef.current = false;
      reportClientOperation("assessment.complete", performance.now() - completionStartedAt, completionOutcome);
      if (mountedRef.current) setCompletionSubmitting(false);
    }
  }

  async function handleOneQuestionSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = activeQuestion;
    if (!question || lockState !== "active" || saveState === "saving" || sectionRequestRef.current || questionSubmittingRef.current) {
      return;
    }

    const form = event.currentTarget;
    const answer = draftForQuestion(form, question);
    if ((question.isRequired || question.remediationParentId) && !hasDraftAnswer(question, answer)) {
      setQuestionError("Выберите или укажите ответ.");
      form.reportValidity();
      return;
    }

    const timeSpentSeconds = questionTimeSeconds(question.id);
    setQuestionError(null);
    setSaveState("saving");
    questionSubmittingRef.current = true;

    try {
      const response = await postControl({
        ...identity(),
        answer,
        finalize: true,
        operation: "autosave",
        questionId: question.id,
        ...(timeSpentSeconds === undefined ? {} : { timeSpentSeconds }),
      });
      applyControlResponse(response);
      if (response.status !== "active") {
        return;
      }

      const nextSavedAnswer = savedAnswerFromDraft(
        question,
        answer,
        response.answerIsCorrect ?? null,
        timeSpentSeconds ?? null,
      );
      const nextAnswers = { ...sessionAnswers, [question.id]: nextSavedAnswer };
      const nextVisibleQuestions = visibleQuestionsFor(section, nextAnswers);
      const nextQuestionIndex = nextVisibleQuestions.findIndex((entry) => entry.id === question.id) + 1;

      markQuestionTimeSaved(question.id, timeSpentSeconds);
      questionDirtyRef.current = false;
      setSessionAnswers(nextAnswers);
      setRemediationFeedback((current) => {
        const next = new Map(current);
        if (response.incorrectFeedback) {
          next.set(question.id, response.incorrectFeedback);
        } else {
          next.delete(question.id);
        }
        return next;
      });
      setSavedAt(response.savedAt ?? new Date().toISOString());
      setSaveState("saved");

      if (nextQuestionIndex < nextVisibleQuestions.length) {
        setCurrentQuestionIndex(nextQuestionIndex);
        return;
      }

      if (sectionIndex < sectionCount - 1) {
        await navigateToSection(sectionIndex + 1, presentationSettings.allowBack && reviewMode);
        return;
      }

      await completeSavedSession();
    } catch (error) {
      setSaveState(navigator.onLine ? "error" : "offline");
      setQuestionError(
        navigator.onLine
          ? error instanceof Error
            ? error.message
            : "Не удалось сохранить ответ. Он остался на экране — повторите попытку."
          : "Нет соединения. Ответ остался на экране — повторите после восстановления сети.",
      );
      startQuestionTimer(question.id);
    } finally {
      questionSubmittingRef.current = false;
    }
  }

  async function navigateToSection(index: number, review: boolean, historyMode: "push" | "replace" = "push") {
    const restoreUrl = () => {
      if (historyMode === "replace") window.history.replaceState(null, "", currentSectionUrlRef.current);
    };
    if (!mountedRef.current || sectionRequestRef.current || navigatingRef.current || completionPendingRef.current || lockState !== "active") {
      restoreUrl(); return;
    }
    if (questionDirtyRef.current || (historyMode === "replace"
      && (questionSubmittingRef.current || hasAutosavesInFlight()))) {
      setQuestionError("Подтвердите текущий ответ перед переходом. Введенные данные остались на экране.");
      restoreUrl(); return;
    }
    if (!presentationSettings.allowBack && (index < sectionIndex || review)) {
      setQuestionError("Возврат к предыдущим вопросам отключен для этого теста.");
      restoreUrl(); return;
    }
    // A browser Back entry was originally created in resume mode. Re-enter it as
    // review when allowed, otherwise SQL correctly sends us to the unfinished section.
    if (isOneQuestion && historyMode === "replace" && presentationSettings.allowBack && index < sectionIndex) review = true;
    const controller = new AbortController();
    sectionRequestRef.current = controller;
    setSectionLoading(true);
    setQuestionError(null);
    pauseQuestionTimer();
    const startedAt = performance.now();
    try {
      const cached = !review
        ? sectionPrefetch.ready({ assessmentType, token, sessionId, sectionIndex }, index) : undefined;
      // Never wait for speculative work on the critical path.
      sectionPrefetch.abortPending();
      const next = await fetchAssessmentSection({ assessmentType, token, sessionId, sectionIndex: index, review }, controller.signal, cached);
      if (controller.signal.aborted || navigatingRef.current) return;
      // Replace section-local form state only after a fresh, authorized response succeeds.
      cancelScheduledAutosaves();
      resetQuestionTimers(next.answers);
      questionDirtyRef.current = false;
      setSessionAnswers(next.answers);
      setRemediationFeedback(new Map());
      setForcedChoiceCompletion({});
      setCurrentQuestionIndex(firstQuestionIndex(next));
      setNavigatedSection(next);
      setSaveState("idle");
      onSectionChange(next);
      const url = sectionUrl(testPath, next.sectionIndex, next.reviewMode);
      if (historyMode === "push" && url !== currentSectionUrlRef.current) window.history.pushState(null, "", url);
      else window.history.replaceState(null, "", url);
      currentSectionUrlRef.current = url;
      window.scrollTo({ top: 0, behavior: "auto" });
      reportClientOperation("assessment.section_navigation", performance.now() - startedAt, "success");
    } catch (error) {
      if (controller.signal.aborted) return;
      restoreUrl();
      setQuestionError(error instanceof Error ? error.message : "Не удалось загрузить секцию. Повторите переход.");
      if (activeQuestion) startQuestionTimer(activeQuestion.id);
      reportClientOperation("assessment.section_navigation", performance.now() - startedAt, "failure");
    } finally {
      if (sectionRequestRef.current === controller) {
        sectionRequestRef.current = null;
        if (!controller.signal.aborted) setSectionLoading(false);
      }
    }
  }

  const navigateSectionRef = useRef(navigateToSection);
  useEffect(() => { navigateSectionRef.current = navigateToSection; });
  useEffect(() => {
    window.history.replaceState(null, "", currentSectionUrlRef.current);
    const handlePop = () => {
      const url = new URL(window.location.href);
      if (url.pathname !== testPath) return; // Leaving this test belongs to the Next router.
      void navigateSectionRef.current(requestedSectionIndex(url.searchParams.get("section") ?? undefined), url.searchParams.get("review") === "1", "replace");
    };
    window.addEventListener("popstate", handlePop);
    return () => {
      window.removeEventListener("popstate", handlePop);
      sectionRequestRef.current?.abort();
    };
  }, [sectionRequestRef, testPath]);

  function goToPreviousQuestion() {
    if (!presentationSettings.allowBack || !activeQuestion || sectionRequestRef.current || questionSubmittingRef.current) {
      return;
    }
    if (questionDirtyRef.current) {
      setQuestionError("Подтвердите текущий ответ перед переходом. Введенные данные остались на экране.");
      return;
    }
    pauseQuestionTimer();
    setQuestionError(null);
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex(currentQuestionIndex - 1);
      return;
    }
    if (sectionIndex > 0) {
      void navigateToSection(sectionIndex - 1, true);
    }
  }

  async function handleSectionSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!section || sectionSubmittingRef.current || sectionRequestRef.current || lockState !== "active") return;
    const form = event.currentTarget;
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const direction = submitter?.value === "previous" ? "previous" : "next";
    if (direction === "previous" && !presentationSettings.allowBack) return;
    const drafts = visibleQuestions.map(question => ({ questionId: question.id,
      answer: draftForQuestion(form, question), timeSpentSeconds: questionTimeSeconds(question.id) }));
    if (visibleQuestions.some(question => (question.isRequired || question.remediationParentId)
      && !hasDraftAnswer(question, drafts.find(draft => draft.questionId === question.id)!.answer))) {
      setQuestionError("Ответьте на обязательные вопросы текущей секции.");
      form.reportValidity();
      return;
    }
    sectionSubmittingRef.current = true;
    questionSubmittingRef.current = true;
    setSectionSaving(true);
    setQuestionError(null);
    pauseQuestionTimer();
    try {
      await drainAutosaves();
      if (!mountedRef.current || navigatingRef.current) return;
      const response = await saveAssessmentSection({ ...identity(), sectionId: section.id, direction, answers: drafts });
      if (!mountedRef.current || navigatingRef.current) return;
      if (response.status !== "active") {
        applyControlResponse(response.status === "blocked" ? response : await postControl({ ...identity(), operation: "heartbeat" }));
        return;
      }
      applyControlResponse(response);
      for (const draft of drafts) markQuestionTimeSaved(draft.questionId, draft.timeSpentSeconds);
      setSavedAt(response.savedAt);
      setSaveState("saved");
      questionDirtyRef.current = false;
      if (direction === "next" && sectionIndex === sectionCount - 1 && !response.needsRemediation) {
        // The last batch is confirmed, including remediation.
        await completeSavedSession();
        return;
      }
      await navigateToSection(response.nextSectionIndex, false);
    } catch {
      if (!mountedRef.current) return;
      setSaveState(navigator.onLine ? "error" : "offline");
      setQuestionError("Не удалось сохранить секцию. Проверьте ответы и повторите попытку — введенные данные остались на экране.");
    } finally {
      sectionSubmittingRef.current = false;
      questionSubmittingRef.current = false;
      if (mountedRef.current && !navigatingRef.current) setSectionSaving(false);
    }
  }

  const statusPanel = (
    <SessionStatusPanel isOneQuestion={isOneQuestion} remainingSeconds={remainingSeconds} savedAt={savedAt} saveState={saveState} />
  );

  if (terminalNavigating) return <p role="status" className="rounded-lg border p-6">Переходим к следующему этапу...</p>;

  if (lockState !== "active") {
    return <SessionLockScreen lockState={lockState} onRetry={() => void claimSession()} statusPanel={statusPanel} />;
  }

  const activeRemediationParent = activeQuestion?.remediationParentId
    ? questionsById.get(activeQuestion.remediationParentId) ?? null
    : null;
  const activeRemediationFeedback = activeRemediationParent
    ? remediationFeedback.get(activeRemediationParent.id) ?? activeRemediationParent.incorrectFeedback
    : null;
  const activeQuestionPosition = activeQuestion
    ? (section?.questions.findIndex((question) => question.id === activeQuestion.id) ?? -1)
    : -1;
  const activeContentBlocks = activeQuestionPosition >= 0
    ? (section?.contentBlocks ?? []).filter((block) => block.positionIndex === activeQuestionPosition)
    : [];
  const trailingContentBlocks = (section?.contentBlocks ?? []).filter(
    (block) => block.positionIndex === (section?.questions.length ?? 0),
  );
  const markDirty = () => { questionDirtyRef.current = true; };

  return (
    <div className="space-y-4">
      {statusPanel}

      {timerWarning ? <TimerWarning isOneQuestion={isOneQuestion} warning={timerWarning} /> : null}
      {integrityNotice ? <IntegrityNotice message={integrityNotice} /> : null}

      {sectionLoading ? <p role="status" className="text-sm text-muted-foreground">Загружаем секцию...</p> : null}
      {sectionSaving ? <p role="status" className="text-sm text-muted-foreground">Сохраняем секцию...</p> : null}
      {completionPending ? <div className="space-y-3 rounded-lg border p-4" aria-busy={completionSubmitting}>
        <p role="status">{completionSubmitting ? "Завершаем тест..." : "Ответы сохранены. Подтвердите завершение теста."}</p>
        {questionError ? <p role="alert" className="text-sm text-destructive">{questionError}</p> : null}
        <Button type="button" disabled={completionSubmitting} onClick={() => void completeSavedSession(true)}>Повторить завершение</Button>
      </div> : null}

      <div
        aria-busy={sectionLoading || sectionSaving}
        inert={completionPending || sectionLoading || sectionSaving || (isOneQuestion && saveState === "saving") || undefined}
        onCopyCapture={(event) => handleClipboard(event, "clipboard_copy")}
        onCutCapture={(event) => handleClipboard(event, "clipboard_cut")}
        onPasteCapture={(event) => handleClipboard(event, "clipboard_paste")}
      >
        {!section ? (
          <EmptyTestCard
            disabled={completionSubmitting}
            onContinue={() => void completeSavedSession()}
            submitting={completionSubmitting}
          />
        ) : (
          <Card>
            <CardHeader>
              <CardDescription>Секция {sectionIndex + 1}</CardDescription>
              <CardTitle className="text-lg leading-snug">{section.title}</CardTitle>
              {section.description ? (
                <RichTextContent className="text-sm text-muted-foreground" value={section.description} />
              ) : null}
            </CardHeader>
            <CardContent className="pt-6">
              {isOneQuestion ? (
                activeQuestion ? (
                  <OneQuestionForm
                    answer={sessionAnswers[activeQuestion.id] ?? null}
                    canGoBack={presentationSettings.allowBack && (currentQuestionIndex > 0 || sectionIndex > 0)}
                    contentBlocks={activeContentBlocks}
                    error={questionError}
                    formRef={formRef}
                    instructions={sectionIndex === 0 && currentQuestionIndex === 0 ? testInstructions : null}
                    key={activeQuestion.id}
                    onAnswerChange={markDirty}
                    onBack={goToPreviousQuestion}
                    onChange={handleOneQuestionChange}
                    onSubmit={handleOneQuestionSubmit}
                    question={activeQuestion}
                    questionNumber={questionOffset + currentQuestionIndex + 1}
                    remediationFeedback={activeRemediationFeedback}
                    saving={saveState === "saving"}
                    submitDisabled={saveState === "saving"
                      || (activeQuestion.questionType === "forced_choice" && activeQuestion.isRequired && !isActiveAnswerComplete)}
                    totalQuestions={totalVisibleQuestionCount}
                  />
                ) : (
                  <SectionCompleteNotice
                    blocks={trailingContentBlocks}
                    error={questionError}
                    hasNextSection={sectionIndex < sectionCount - 1}
                    onContinue={() => {
                      if (sectionIndex < sectionCount - 1) void navigateToSection(sectionIndex + 1, presentationSettings.allowBack && reviewMode);
                      else void completeSavedSession();
                    }}
                    saving={saveState === "saving"}
                  />
                )
              ) : (
                <SectionQuestionsForm
                  answers={sessionAnswers}
                  canGoBack={sectionIndex > 0 && presentationSettings.allowBack}
                  content={sectionContent}
                  error={questionError}
                  formRef={formRef}
                  isLastSection={sectionIndex === sectionCount - 1}
                  nextDisabled={sectionSaving || !areSectionForcedChoicesComplete}
                  onAnswerChange={(questionId) => {
                    questionDirtyRef.current = true;
                    scheduleAutosave(questionId, 0);
                  }}
                  onBlur={handleBlur}
                  onChange={handleChange}
                  onInput={handleInput}
                  onSubmit={handleSectionSubmit}
                  saving={sectionSaving}
                  visibleQuestions={visibleQuestions}
                />
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {tabWarning ? <TabWarningDialog onContinue={() => setTabWarning(false)} /> : null}
    </div>
  );
}
