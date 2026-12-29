/**
 * The exam lab: the mosque's exam rules, the hints for picking questions,
 * and sending what the examiner marked. The server works out every score.
 */

import type { ExamQuestionType, ExamRules, MistakeType } from "@halaqat/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";

import { PLANS_KEY } from "./use-memorization-plan";
import type { StabilityLabel } from "./use-memory-map";

export interface MarkedWord {
  wordLocation: string;
  pageNumber: number;
  surahNumber: number;
  ayahNumber: number;
  wordPosition: number;
  mistakeType: MistakeType;
}

export interface ExamQuestionInput {
  type: ExamQuestionType;
  juzNumber: number;
  fromPage: number;
  toPage: number;
  words: MarkedWord[];
  questionText?: string;
}

export interface ExamHints {
  weakest: Array<{ page: number; score: number; label: StabilityLabel }>;
  stumbles: Array<{ page: number; mistakes: number }>;
}

export interface ScoredExam {
  id: string;
  juzNumber: number;
  currentPartScore: number | null;
  cumulativeScore: number | null;
  finalScore: number | null;
  passed: boolean | null;
}

const RULES_KEY = ["exam-rules"];

/** How the mosque scores its exams. */
export function useExamRules() {
  return useQuery({
    queryKey: RULES_KEY,
    queryFn: async () => (await api.get<ExamRules>("/mosques/my-mosque/exam-rules")).data,
  });
}

/** Set how the mosque scores its exams (admin). */
export function useSaveExamRules() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (rules: ExamRules) => (await api.put<ExamRules>("/mosques/my-mosque/exam-rules", rules)).data,
    onSuccess: (rules) => queryClient.setQueryData(RULES_KEY, rules),
  });
}

/** A juz's weakest pages and where the student stumbles. */
export function useExamHints(studentId: string | undefined, juz: number | null) {
  return useQuery({
    queryKey: ["exam-hints", studentId, juz],
    queryFn: async () => (await api.get<ExamHints>(`/exams/student/${studentId}/hints`, { params: { juz } })).data,
    enabled: !!studentId && !!juz,
  });
}

/**
 * Start the exam (once) and send what the examiner marked; answers with the
 * server's scores. When the server refuses the marks, the exam already made
 * is passed back through onCreated, so a second try sends to the same exam.
 */
export function useSubmitExam(studentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      examId: string | null;
      /** An unscored exam from a refused send on another part, to use again */
      reuseExamId: string | null;
      juzNumber: number;
      questions: ExamQuestionInput[];
      notes: string;
      onCreated: (examId: string) => void;
    }) => {
      let examId = input.examId;
      if (!examId) {
        examId = (
          await api.post<{ id: string }>("/exams", {
            studentId,
            juzNumber: input.juzNumber,
            ...(input.reuseExamId ? { reuseExamId: input.reuseExamId } : {}),
          })
        ).data.id;
        input.onCreated(examId);
      }
      const done = await api.post<ScoredExam>(`/exams/${examId}/submit`, {
        questions: input.questions,
        ...(input.notes.trim() ? { notes: input.notes.trim() } : {}),
      });
      return done.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["exams"] });
      // The tested pages change the student's stability and due review
      queryClient.invalidateQueries({ queryKey: [PLANS_KEY] });
      queryClient.invalidateQueries({ queryKey: ["exam-hints", studentId] });
    },
  });
}
