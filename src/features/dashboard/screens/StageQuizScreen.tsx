import React from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { SvgProps } from "react-native-svg";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "@app/navigation/types";
import { ApiRequestError } from "@shared/api/client";
import { ErrorState } from "@shared/components/ErrorState";
import { colors, radius, spacing, typography } from "@shared/design-system/tokens";
import GoodStartIcon from "@app/assets/icons/goodstart.svg";
import FullMarkIcon from "@app/assets/icons/fullmark.svg";
import NiceWorkIcon from "@app/assets/icons/nicework.svg";
import { pathwayLearningApi } from "../api/pathwayLearningApi";
import { DashboardScreenFrame } from "../components/DashboardScreenFrame";
import { navigateToDashboardTab } from "../navigation";
import { usePathwayDetails } from "../hooks/useDashboardQueries";
import { useAuth } from "@features/auth/context/AuthContext";
import { recordDashboardGoalAction, recordQuizResult } from "../store/xpStore";
import { recordUserActivity } from "../store/activityStore";
import type { StageQuizDto, StageQuizResultDto } from "../types";

type Props = NativeStackScreenProps<RootStackParamList, "StageQuiz">;
type QuizMode = "intro" | "questions" | "summary" | "resultPage" | "details";
type ResultTier = "full" | "nice" | "good";

function getErrorMessage(error: unknown, action: "load" | "submit" | "result"): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return "Your session has expired. Please sign in again.";
    if (error.kind === "network") {
      return "Unable to connect. Check your internet connection and try again.";
    }
    if (error.status === 409 && action === "submit") {
      return "Save this career to your pathways before submitting the quiz.";
    }
    if (error.status === 404) {
      return action === "result"
        ? "There isn't a quiz result to show yet."
        : "This stage quiz isn't available right now.";
    }
  }
  if (action === "submit") return "We couldn't submit your answers. Please try again.";
  if (action === "result") return "We couldn't load your answers. Please try again.";
  return "We couldn't load this quiz. Please try again.";
}

function resultTier(score: StageQuizResultDto["score"]): ResultTier {
  if (score.total > 0 && score.correct >= score.total) return "full";
  if (score.total > 1 && score.correct === score.total - 1) return "nice";
  return "good";
}

function ResultMedal({ tier }: { tier: ResultTier }) {
  const Icon: React.ComponentType<SvgProps> =
    tier === "full" ? FullMarkIcon : tier === "nice" ? NiceWorkIcon : GoodStartIcon;
  const label = tier === "full" ? "Full marks" : tier === "nice" ? "Nice work" : "Good Start";
  return <Icon width={90} height={84} accessibilityLabel={`${label} medal`} />;
}

function Button({
  title,
  onPress,
  disabled = false,
  busy = false,
  secondary = false,
  accessibilityLabel,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  secondary?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={[
        styles.button,
        secondary ? styles.secondaryButton : styles.primaryButton,
        disabled && styles.buttonDisabled,
      ]}
    >
      {busy ? <ActivityIndicator color={secondary ? colors.text : colors.surface} /> : null}
      <Text
        style={[
          styles.buttonText,
          secondary ? styles.secondaryButtonText : styles.primaryButtonText,
          disabled && styles.disabledButtonText,
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

export function StageQuizScreen({ navigation, route }: Props) {
  const { pathwayId, stageId, stageTitle: routeStageTitle } = route.params;
  const { state: authState } = useAuth();
  const xpUserId = authState.status === "authenticated" ? authState.user.id : null;
  const pathwayQuery = usePathwayDetails(pathwayId);
  const [mode, setMode] = React.useState<QuizMode>("intro");
  const [quiz, setQuiz] = React.useState<StageQuizDto | null>(null);
  const [quizLoading, setQuizLoading] = React.useState(true);
  const [quizError, setQuizError] = React.useState<string | null>(null);
  const [questionIndex, setQuestionIndex] = React.useState(0);
  const [answers, setAnswers] = React.useState<Record<string, string>>({});
  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [xpSaveError, setXpSaveError] = React.useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = React.useState<StageQuizResultDto | null>(null);
  const [latestResult, setLatestResult] = React.useState<StageQuizResultDto | null>(null);
  const [resultLoading, setResultLoading] = React.useState(false);
  const [resultError, setResultError] = React.useState<string | null>(null);
  const [showCorrectAnswers, setShowCorrectAnswers] = React.useState(false);
  const mounted = React.useRef(false);
  const quizRequestId = React.useRef(0);
  const resultRequestId = React.useRef(0);
  const submittingRef = React.useRef(false);

  const stage = pathwayQuery.data?.stages.find((item) => item.id === stageId);
  const stageTitle = stage?.title ?? routeStageTitle;
  const progress = pathwayQuery.data?.progress;
  const steps = [...(stage?.steps ?? [])].sort((a, b) => a.order - b.order);

  const loadQuiz = React.useCallback(async () => {
    const requestId = ++quizRequestId.current;
    try {
      const response = await pathwayLearningApi.getStageQuiz(pathwayId, stageId);
      if (mounted.current && quizRequestId.current === requestId) {
        if (
          response.questions.length === 0 ||
          response.questions.some((question) => question.options.length === 0)
        ) {
          setQuizError("This stage quiz doesn't have any questions with answer options yet.");
        } else {
          setQuiz(response);
        }
      }
    } catch (error) {
      if (mounted.current && quizRequestId.current === requestId) {
        setQuizError(getErrorMessage(error, "load"));
      }
    } finally {
      if (mounted.current && quizRequestId.current === requestId) setQuizLoading(false);
    }
  }, [pathwayId, stageId]);

  const retryQuizLoad = () => {
    setQuizLoading(true);
    setQuizError(null);
    setQuiz(null);
    void loadQuiz();
  };

  React.useEffect(() => {
    mounted.current = true;
    void Promise.resolve().then(() => {
      if (mounted.current) void loadQuiz();
    });
    return () => {
      mounted.current = false;
      quizRequestId.current += 1;
      resultRequestId.current += 1;
    };
  }, [loadQuiz]);

  const loadLatestResult = React.useCallback(async () => {
    const requestId = ++resultRequestId.current;
    setResultLoading(true);
    setResultError(null);
    try {
      const response = await pathwayLearningApi.getStageQuizResult(pathwayId, stageId);
      if (mounted.current && resultRequestId.current === requestId) setLatestResult(response);
    } catch (error) {
      if (mounted.current && resultRequestId.current === requestId) {
        setResultError(getErrorMessage(error, "result"));
      }
    } finally {
      if (mounted.current && resultRequestId.current === requestId) setResultLoading(false);
    }
  }, [pathwayId, stageId]);

  const currentQuestion = quiz?.questions[questionIndex];
  const selectedOptionId = currentQuestion ? answers[currentQuestion.id] : undefined;
  const allQuestionsAnswered = Boolean(
    quiz?.questions.length &&
      quiz.questions.every((question) => typeof answers[question.id] === "string"),
  );

  const submitAnswers = async () => {
    if (!quiz || !allQuestionsAnswered || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    setXpSaveError(null);
    try {
      const response = await pathwayLearningApi.submitStageQuiz(
        pathwayId,
        stageId,
        quiz.questions.map((question) => ({
          questionId: question.id,
          optionId: answers[question.id],
        })),
      );
      if (mounted.current) {
        setSubmittedResult(response);
        setLatestResult(response);
        setShowCorrectAnswers(false);
        setMode("summary");
      }
      if (!xpUserId) {
        if (typeof response.xpAwarded === "number" && response.xpAwarded > 0) {
          setXpSaveError("Your quiz result was recorded, but its rewards couldn't be saved to an account.");
        }
      } else {
        try {
          await recordQuizResult(
            xpUserId,
            response.quizId,
            resultTier(response.score),
            response.xpAwarded ?? 0,
          );
        } catch (error) {
          console.error("Could not save quiz rewards.", error);
          if (mounted.current) {
            setXpSaveError("Your quiz result was recorded, but its rewards couldn't be saved on this device.");
          }
        }
      }
      if (xpUserId) {
        try {
          await recordUserActivity(
            xpUserId,
            `${response.quizId}:${response.submittedAt}`,
            "quiz-submission",
            response.submittedAt,
          );
        } catch (error) {
          console.error("Could not save quiz activity.", error);
        }
        try {
          await recordDashboardGoalAction(
            xpUserId,
            "quiz-submission",
            response.quizId,
            response.submittedAt,
          );
        } catch (error) {
          console.error("Could not save quiz goal progress.", error);
        }
      }
    } catch (error) {
      if (mounted.current) setSubmitError(getErrorMessage(error, "submit"));
    } finally {
      submittingRef.current = false;
      if (mounted.current) setSubmitting(false);
    }
  };

  const openAnswers = () => {
    setMode("details");
    setLatestResult(null);
    void loadLatestResult();
  };

  const startRetake = () => {
    setAnswers({});
    setQuestionIndex(0);
    setSubmittedResult(null);
    setLatestResult(null);
    setSubmitError(null);
    setResultError(null);
    setQuizLoading(true);
    setQuizError(null);
    setQuiz(null);
    setMode("intro");
    void loadQuiz();
  };

  const continueToNextStep = () => {
    const nextStepId = submittedResult?.nextStepId;
    if (nextStepId) {
      navigation.navigate("LearningStep", { stepId: nextStepId });
      return;
    }
    navigation.goBack();
  };

  const openRevisitStep = () => {
    const stepId = latestResult?.revisitStepId ?? submittedResult?.revisitStepId;
    if (stepId) navigation.navigate("LearningStep", { stepId });
  };

  const nextStep = submittedResult?.nextStepId
    ? pathwayQuery.data?.stages
        .flatMap((item) => item.steps.map((step) => ({ ...step, stageTitle: item.title })))
        .find((item) => item.id === submittedResult.nextStepId)
    : undefined;
  const continueLabel = nextStep
    ? `Continue to ${nextStep.title}`
    : submittedResult?.nextStepId
      ? "Continue to next step"
      : "Back to resources";

  return (
    <DashboardScreenFrame
      activeTab="Pathway"
      onSelectTab={(tab) => navigateToDashboardTab(navigation, tab)}
    >
      {mode === "details" ? (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to resources"
            onPress={() => navigation.goBack()}
            style={styles.backButton}
          >
            <Ionicons name="chevron-back" size={20} color={colors.text} />
            <Text style={styles.backButtonText}>Back to resources</Text>
          </Pressable>
          <Text style={styles.eyebrow}>{stageTitle} · Stage quiz</Text>
          <Text style={styles.pageTitle}>Your Result</Text>
          {resultLoading && !latestResult ? (
            <View style={styles.loading}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.bodyText}>Loading your answers…</Text>
            </View>
          ) : resultError && !latestResult ? (
            <ErrorState
              title="We couldn't load your answers"
              message={resultError}
              onRetry={() => void loadLatestResult()}
            />
          ) : latestResult ? (
            <>
              <View style={styles.scoreCard}>
                <View style={styles.scoreLine}>
                  <Text style={styles.scoreNumber}>
                    {latestResult.score.correct} of {latestResult.score.total}
                  </Text>
                  <Tag title="Self-check" />
                  {typeof submittedResult?.xpAwarded === "number" ? (
                    <Tag title={`+${submittedResult.xpAwarded} XP`} tone="xp" />
                  ) : null}
                </View>
                <Text style={styles.bodyText}>
                  This is a self-check. It does not change your progress, and nothing is locked or unlocked.
                </Text>
                {xpSaveError ? <Text style={styles.errorText} accessibilityRole="alert">{xpSaveError}</Text> : null}
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>Your answers</Text>
                {latestResult.breakdown.map((item, index) => {
                  const expanded = !item.isCorrect || showCorrectAnswers;
                  return (
                    <View
                      key={item.questionId}
                      style={[
                        styles.answerCard,
                        item.isCorrect ? styles.answerCorrect : styles.answerIncorrect,
                      ]}
                    >
                      <View style={styles.answerHeader}>
                        <View
                          style={[
                            styles.answerMark,
                            item.isCorrect ? styles.answerMarkCorrect : styles.answerMarkIncorrect,
                          ]}
                        >
                          <Ionicons
                            name={item.isCorrect ? "checkmark" : "close"}
                            size={18}
                            color={item.isCorrect ? colors.success : colors.danger}
                          />
                        </View>
                        <View style={styles.answerCopy}>
                          <Text style={styles.mutedText}>Question {index + 1}</Text>
                          <Text style={styles.answerPrompt}>{item.prompt}</Text>
                          {expanded ? (
                            <>
                              <Text style={styles.answerText}>
                                Your answer: {item.selectedOptionText ?? "No answer selected"}
                              </Text>
                              {!item.isCorrect ? (
                                <Text style={styles.correctAnswerText}>
                                  Correct answer: {item.correctOptionText}
                                </Text>
                              ) : null}
                            </>
                          ) : null}
                        </View>
                      </View>
                    </View>
                  );
                })}
                {latestResult.breakdown.some((item) => item.isCorrect) ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: showCorrectAnswers }}
                    onPress={() => setShowCorrectAnswers((current) => !current)}
                    style={styles.textButton}
                  >
                    <Text style={styles.linkText}>
                      {showCorrectAnswers
                        ? "Hide correct answers"
                        : `Show the ${latestResult.breakdown.filter((item) => item.isCorrect).length} correct answers`}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {latestResult.revisitStepId || submittedResult?.revisitStepId ? (
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Worth revisiting</Text>
                  {(() => {
                    const revisitId =
                      latestResult.revisitStepId ?? submittedResult?.revisitStepId ?? null;
                    const revisit = pathwayQuery.data?.stages
                      .flatMap((item) =>
                        item.steps.map((step) => ({
                          ...step,
                          stageTitle: item.title,
                        })),
                      )
                      .find((item) => item.id === revisitId);
                    return (
                      <>
                        <View style={styles.revisitBox}>
                          <Text style={styles.answerPrompt}>
                            {revisit ? `Step ${revisit.order} · ${revisit.title}` : "Learning step"}
                          </Text>
                          {revisit ? <Text style={styles.bodyText}>{revisit.stageTitle}</Text> : null}
                        </View>
                        <Button
                          title="Open Step"
                          secondary
                          onPress={openRevisitStep}
                        />
                      </>
                    );
                  })()}
                </View>
              ) : null}

              <View style={styles.nextCard}>
                <Text style={styles.cardTitle}>What next</Text>
                <Text style={styles.bodyText}>
                  You can move on, revisit a step, or retake the quiz. We show your latest score.
                </Text>
                <Button title={continueLabel} onPress={continueToNextStep} />
                <Button title="Retake quiz" secondary onPress={startRetake} />
              </View>
            </>
          ) : null}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.quizTopRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to resources"
              onPress={() => navigation.goBack()}
              style={styles.backButton}
            >
              <Ionicons name="chevron-back" size={20} color={colors.text} />
              <Text style={styles.backButtonText}>Back</Text>
            </Pressable>
            {progress ? (
              <View
                style={styles.progressPill}
                accessibilityLabel={`${Math.round(progress.percentage)} percent, ${progress.completed} of ${progress.total} steps`}
              >
                <Text style={styles.progressPercent}>{Math.round(progress.percentage)}%</Text>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${Math.max(0, Math.min(100, progress.percentage))}%` },
                    ]}
                  />
                </View>
                <Text style={styles.progressSteps}>
                  {progress.completed} of {progress.total} steps
                </Text>
              </View>
            ) : null}
          </View>

          {quizLoading && !quiz ? (
            <View style={styles.loading}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.bodyText}>Loading quiz…</Text>
            </View>
          ) : quizError && !quiz ? (
            <ErrorState
              title="We couldn't load this quiz"
              message={quizError}
              onRetry={retryQuizLoad}
            />
          ) : mode === "intro" && quiz ? (
            <>
              <Text style={styles.eyebrow}>{stageTitle} · Stage quiz</Text>
              <Text style={styles.pageTitle}>{stageTitle} Quiz</Text>
              <View style={styles.tagRow}>
                <Tag title={`${quiz.questions.length} questions`} tone="primary" />
                <Tag title="About 5 minutes" />
                <Tag title="One question at a time" />
              </View>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>What it covers</Text>
                {steps.length ? (
                  <View style={styles.coverageList}>
                    {steps.map((step) => (
                      <View key={step.id} style={styles.coverageRow}>
                        <View style={styles.stepNumber}>
                          <Text style={styles.stepNumberText}>{step.order}</Text>
                        </View>
                        <Text style={styles.coverageTitle}>
                          Step {step.order} · {step.title}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.bodyText}>Step information isn't available right now.</Text>
                )}
              </View>
              <View style={styles.introCard}>
                <Text style={styles.cardTitle}>Ready when you are</Text>
                <Text style={styles.bodyText}>
                  {quiz.questions.length} questions, about 5 minutes. A self-check, not a certificate. It does not lock anything.
                </Text>
                <Button
                  title="Start quiz"
                  onPress={() => {
                    setQuestionIndex(0);
                    setMode("questions");
                  }}
                />
                <Button title="Skip for now" secondary onPress={() => navigation.goBack()} />
              </View>
            </>
          ) : mode === "questions" && quiz && currentQuestion ? (
            <>
              <Text style={styles.eyebrow}>{stageTitle} · Stage quiz</Text>
              <Text style={styles.pageTitle}>
                Question {questionIndex + 1} of {quiz.questions.length}
              </Text>
              <View
                style={styles.questionProgress}
                accessibilityRole="progressbar"
                accessibilityValue={{
                  min: 0,
                  max: quiz.questions.length,
                  now: questionIndex + 1,
                  text: `Question ${questionIndex + 1} of ${quiz.questions.length}`,
                }}
              >
                {quiz.questions.map((question, index) => (
                  <View
                    key={question.id}
                    style={[
                      styles.questionSegment,
                      index <= questionIndex && styles.questionSegmentActive,
                    ]}
                  />
                ))}
              </View>
              <View style={styles.card}>
                <Text style={styles.questionPrompt}>{currentQuestion.prompt}</Text>
                <View style={styles.optionList}>
                  {currentQuestion.options.map((option) => {
                    const selected = selectedOptionId === option.id;
                    return (
                      <Pressable
                        key={option.id}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        onPress={() =>
                          setAnswers((current) => ({
                            ...current,
                            [currentQuestion.id]: option.id,
                          }))
                        }
                        style={[styles.option, selected && styles.optionSelected]}
                      >
                        <View style={[styles.radio, selected && styles.radioSelected]}>
                          {selected ? <View style={styles.radioDot} /> : null}
                        </View>
                        <Text style={styles.optionText}>{option.text}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                {submitError ? (
                  <View style={styles.inlineError} accessibilityRole="alert">
                    <Text style={styles.errorText}>{submitError}</Text>
                    <Button
                      title="Submit again"
                      secondary
                      busy={submitting}
                      onPress={() => void submitAnswers()}
                    />
                  </View>
                ) : null}
                <View style={styles.questionActions}>
                  <Button
                    title="Back"
                    secondary
                    disabled={questionIndex === 0 || submitting}
                    onPress={() => setQuestionIndex((current) => Math.max(0, current - 1))}
                  />
                  <View style={styles.actionGrow}>
                    <Button
                      title={
                        questionIndex === quiz.questions.length - 1
                          ? "See my result"
                          : "Next question"
                      }
                      disabled={!selectedOptionId}
                      busy={submitting}
                      onPress={() => {
                        if (questionIndex === quiz.questions.length - 1) {
                          void submitAnswers();
                        } else {
                          setQuestionIndex((current) => current + 1);
                        }
                      }}
                    />
                  </View>
                </View>
              </View>
            </>
          ) : (mode === "summary" || mode === "resultPage") && submittedResult ? (
            <>
              <Text style={styles.eyebrow}>{stageTitle} · Stage quiz</Text>
              <Text style={styles.pageTitle}>Your Result</Text>
              <View style={styles.scoreCard}>
                <View style={styles.scoreLine}>
                  <Text style={styles.scoreNumber}>
                    {submittedResult.score.correct} of {submittedResult.score.total}
                  </Text>
                  <Tag title="Self-check" />
                  {typeof submittedResult.xpAwarded === "number" ? (
                    <Tag title={`+${submittedResult.xpAwarded} XP`} tone="xp" />
                  ) : null}
                </View>
                <Text style={styles.bodyText}>
                  This is a self-check. It does not change your progress, and nothing is locked or unlocked.
                </Text>
              </View>
              {mode === "resultPage" ? (
                <View style={styles.nextCard}>
                  <Text style={styles.cardTitle}>What next</Text>
                  <Button title={continueLabel} onPress={continueToNextStep} />
                  <Button title="See my answers" secondary onPress={openAnswers} />
                  <Button title="Retake quiz" secondary onPress={startRetake} />
                </View>
              ) : null}
            </>
          ) : null}
        </ScrollView>
      )}

      {mode === "summary" && submittedResult ? (
        <View style={styles.overlay} accessibilityViewIsModal>
          <View style={styles.resultSheet}>
            <View
              style={[
                styles.rewardBanner,
                resultTier(submittedResult.score) === "full"
                  ? styles.rewardBannerFull
                  : resultTier(submittedResult.score) === "nice"
                    ? styles.rewardBannerNice
                    : styles.rewardBannerGood,
              ]}
            >
              <ResultMedal tier={resultTier(submittedResult.score)} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close result summary"
                onPress={() => setMode("resultPage")}
                style={styles.closeButton}
              >
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.sheetContent}>
              <Text style={styles.eyebrow}>{stageTitle} quiz done</Text>
              <Text style={styles.resultHeadline}>
                {resultTier(submittedResult.score) === "full"
                  ? "Full marks!"
                  : resultTier(submittedResult.score) === "nice"
                    ? "Nice work!"
                    : "Good start!"}
              </Text>
              <Text style={styles.resultDescription}>
                {resultTier(submittedResult.score) === "full"
                  ? `You got every question right. You have finished the ${stageTitle} stage.`
                  : resultTier(submittedResult.score) === "nice"
                    ? `You got ${submittedResult.score.correct} of ${submittedResult.score.total} right. One step is worth another look before you move on.`
                    : "You finished the quiz. A few steps are worth another look, and you can retake it any time."}
              </Text>
              <View style={styles.tagRowCentered}>
                <Tag
                  title={`${submittedResult.score.correct} of ${submittedResult.score.total}`}
                  tone="primary"
                />
                {typeof submittedResult.xpAwarded === "number" ? (
                  <Tag title={`+${submittedResult.xpAwarded} XP`} tone="xp" />
                ) : null}
                <Tag title="Self-check" />
              </View>
              {xpSaveError ? <Text style={styles.errorText} accessibilityRole="alert">{xpSaveError}</Text> : null}
              <Button title={continueLabel} onPress={continueToNextStep} />
              <Button title="See my answers" secondary onPress={openAnswers} />
            </ScrollView>
          </View>
        </View>
      ) : null}
    </DashboardScreenFrame>
  );
}

function Tag({
  title,
  tone = "neutral",
}: {
  title: string;
  tone?: "neutral" | "primary" | "xp";
}) {
  return (
    <View
      style={[
        styles.tag,
        tone === "primary" && styles.primaryTag,
        tone === "xp" && styles.xpTag,
      ]}
    >
      <Text
        style={[
          styles.tagText,
          tone === "primary" && styles.primaryTagText,
          tone === "xp" && styles.xpTagText,
        ]}
      >
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.lg },
  quizTopRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  backButton: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    alignSelf: "flex-start",
    borderRadius: radius.md,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.md,
  },
  backButtonText: { ...typography.bodyMedium, color: colors.text },
  progressPill: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
  progressPercent: { ...typography.bodyMedium, color: colors.text },
  progressTrack: {
    flex: 1,
    height: 8,
    overflow: "hidden",
    borderRadius: radius.pill,
    backgroundColor: colors.border,
  },
  progressFill: { height: "100%", borderRadius: radius.pill, backgroundColor: "#FBBF24" },
  progressSteps: { ...typography.caption, color: colors.textSecondary },
  eyebrow: { ...typography.bodyMedium, color: colors.primaryDark },
  pageTitle: { ...typography.title, fontSize: 28, lineHeight: 34, color: colors.text },
  loading: { minHeight: 180, alignItems: "center", justifyContent: "center", gap: spacing.md },
  card: {
    gap: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    padding: spacing.lg,
  },
  cardTitle: { ...typography.sectionTitle, color: colors.text },
  bodyText: { ...typography.body, fontSize: 16, lineHeight: 23, color: colors.textSecondary },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  tagRowCentered: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: spacing.sm },
  tag: {
    alignSelf: "flex-start",
    borderRadius: radius.sm,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  tagText: { ...typography.bodyMedium, color: colors.text },
  primaryTag: { backgroundColor: "#F5EEFF" },
  primaryTagText: { color: colors.primaryDark },
  xpTag: { backgroundColor: "#FEF3C7" },
  xpTagText: { color: "#92400E" },
  coverageList: { gap: spacing.md, borderRadius: radius.md, backgroundColor: "#FAFAFA", padding: spacing.md },
  coverageRow: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing.md },
  stepNumber: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
  },
  stepNumberText: { ...typography.bodyMedium, color: colors.primaryDark },
  coverageTitle: { ...typography.body, flex: 1, fontSize: 16, color: colors.text },
  introCard: {
    gap: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: "#F5EEFF",
    padding: spacing.lg,
  },
  button: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  primaryButton: { backgroundColor: "#9B5CF6", borderColor: "#9B5CF6" },
  secondaryButton: { backgroundColor: colors.surface, borderColor: colors.border },
  buttonDisabled: { opacity: 0.48 },
  buttonText: { ...typography.bodyMedium, fontSize: 16, textAlign: "center" },
  primaryButtonText: { color: colors.surface },
  secondaryButtonText: { color: colors.text },
  disabledButtonText: { color: colors.textSecondary },
  questionProgress: { flexDirection: "row", gap: spacing.sm },
  questionSegment: { flex: 1, height: 8, borderRadius: radius.pill, backgroundColor: colors.border },
  questionSegmentActive: { backgroundColor: "#9B5CF6" },
  questionPrompt: { ...typography.sectionTitle, fontSize: 20, lineHeight: 28, color: colors.text },
  optionList: { gap: spacing.md },
  option: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  optionSelected: { borderWidth: 2, borderColor: "#9B5CF6", backgroundColor: "#F5EEFF" },
  radio: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.textTertiary,
    borderRadius: radius.pill,
  },
  radioSelected: { borderColor: "#9B5CF6" },
  radioDot: { width: 12, height: 12, borderRadius: radius.pill, backgroundColor: "#9B5CF6" },
  optionText: { ...typography.body, flex: 1, fontSize: 16, lineHeight: 22, color: colors.text },
  questionActions: { flexDirection: "row", alignItems: "stretch", gap: spacing.md, marginTop: spacing.sm },
  actionGrow: { flex: 1 },
  inlineError: { gap: spacing.sm, borderRadius: radius.md, backgroundColor: colors.warningBg, padding: spacing.md },
  errorText: { ...typography.bodyMedium, color: colors.danger },
  scoreCard: {
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  scoreLine: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm },
  scoreNumber: { ...typography.title, fontSize: 40, lineHeight: 48, color: colors.text },
  overlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.38)",
  },
  resultSheet: {
    maxHeight: "84%",
    overflow: "hidden",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: colors.surface,
  },
  rewardBanner: { minHeight: 170, alignItems: "center", justifyContent: "center" },
  rewardBannerFull: { backgroundColor: "#F5EEFF" },
  rewardBannerNice: { backgroundColor: "#FFE6F1" },
  rewardBannerGood: { backgroundColor: "#FFF4D8" },
  closeButton: {
    position: "absolute",
    top: spacing.md,
    right: spacing.md,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  sheetContent: { alignItems: "stretch", gap: spacing.lg, padding: spacing.xl, paddingBottom: spacing.xxxl },
  resultHeadline: { ...typography.title, fontSize: 34, lineHeight: 40, textAlign: "center", color: colors.text },
  resultDescription: {
    ...typography.body,
    fontSize: 16,
    lineHeight: 24,
    textAlign: "center",
    color: colors.textSecondary,
  },
  textButton: { minHeight: 44, justifyContent: "center" },
  linkText: { ...typography.bodyMedium, fontSize: 16, color: colors.primaryDark },
  answerCard: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.md },
  answerCorrect: { borderColor: "#BBF7D0", backgroundColor: "#F0FAF5" },
  answerIncorrect: { borderColor: "#FECACA", backgroundColor: "#FFF2F0" },
  answerHeader: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md },
  answerMark: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
  },
  answerMarkCorrect: { backgroundColor: "#D1FAE5" },
  answerMarkIncorrect: { backgroundColor: "#FEE2E2" },
  answerCopy: { flex: 1, gap: spacing.sm },
  mutedText: { ...typography.caption, color: colors.textSecondary },
  answerPrompt: { ...typography.bodyMedium, fontSize: 16, lineHeight: 22, color: colors.text },
  answerText: { ...typography.body, fontSize: 15, lineHeight: 22, color: colors.text },
  correctAnswerText: { ...typography.bodyMedium, fontSize: 15, lineHeight: 22, color: "#047857" },
  revisitBox: { gap: spacing.xs, borderRadius: radius.md, backgroundColor: "#FAFAFA", padding: spacing.md },
  nextCard: { gap: spacing.md, borderRadius: radius.lg, backgroundColor: "#F5EEFF", padding: spacing.lg },
});
