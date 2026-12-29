import { DEFAULT_EXAM_RULES, ExamQuestionType, examRulesOf, MistakeType } from "@halaqat/types";

import { deductionFor, questionMistakes, questionsProblem, scoreExam } from "../../src/exams/exam-rules";

const current = (memorization = 0, tajweed = 0) => ({
  type: ExamQuestionType.CURRENT_PART,
  juzNumber: 30,
  mistakes: { [MistakeType.MEMORIZATION]: memorization, [MistakeType.TAJWEED]: tajweed },
});
const cumulative = (juzNumber: number, memorization = 0) => ({
  type: ExamQuestionType.CUMULATIVE,
  juzNumber,
  mistakes: { [MistakeType.MEMORIZATION]: memorization },
});

describe("examRulesOf", () => {
  it("fills what a mosque didn't save with the defaults", () => {
    expect(examRulesOf(null)).toEqual(DEFAULT_EXAM_RULES);
    const rules = examRulesOf({ partPassScore: 80, deductions: { [MistakeType.TAJWEED]: 1 } as never });
    expect(rules.partPassScore).toBe(80);
    expect(rules.deductions[MistakeType.TAJWEED]).toBe(1);
    expect(rules.deductions[MistakeType.MEMORIZATION]).toBe(1);
  });
});

describe("deductionFor", () => {
  it("weighs each mistake type by the mosque's rule", () => {
    expect(deductionFor(DEFAULT_EXAM_RULES, { [MistakeType.MEMORIZATION]: 2, [MistakeType.TAJWEED]: 3 })).toBe(3.5);
    expect(deductionFor(DEFAULT_EXAM_RULES, {})).toBe(0);
  });
});

describe("scoreExam", () => {
  it("shares one 100 among the current part's questions", () => {
    const s = scoreExam(DEFAULT_EXAM_RULES, [current(5), current(5, 2), current(0)]);
    expect(s.currentPartScore).toBe(89);
    expect(s.cumulativeScore).toBeNull();
    expect(s.finalScore).toBe(89);
    expect(s.passed).toBe(true);
    expect(s.questionScores).toEqual([95, 94, 100]);
  });

  it("averages each earlier part's own 100, then the two halves", () => {
    const s = scoreExam(DEFAULT_EXAM_RULES, [current(10), cumulative(29, 20), cumulative(28, 0), cumulative(28, 10)]);
    expect(s.cumulativeScore).toBe(85);
    expect(s.finalScore).toBe(87.5);
  });

  it("fails the current part below its mark, even with a good final score", () => {
    const s = scoreExam(DEFAULT_EXAM_RULES, [current(26), cumulative(29, 0)]);
    expect(s.currentPartScore).toBe(74);
    expect(s.finalScore).toBe(87);
    expect(s.passed).toBe(false);
  });

  it("never goes below zero and follows the mosque's own marks", () => {
    expect(scoreExam(DEFAULT_EXAM_RULES, [current(150)]).currentPartScore).toBe(0);
    const strict = examRulesOf({ partPassScore: 90, examPassScore: 90 });
    expect(scoreExam(strict, [current(8)]).passed).toBe(true);
    expect(scoreExam(strict, [current(11)]).passed).toBe(false);
  });
});

describe("questionsProblem", () => {
  const rules = DEFAULT_EXAM_RULES;
  const q = (over: Record<string, unknown>) => ({ type: ExamQuestionType.CURRENT_PART, juzNumber: 30, ...over });

  it("takes a well-formed exam", () => {
    expect(
      questionsProblem(rules, 30, [
        q({ fromPage: 582, toPage: 583, words: [{ pageNumber: 583, mistakeType: MistakeType.TAJWEED }] }),
        q({ type: ExamQuestionType.CUMULATIVE, juzNumber: 29 }),
      ]),
    ).toBeNull();
  });

  it("needs a question from the part being tested, from that part", () => {
    expect(questionsProblem(rules, 30, [q({ type: ExamQuestionType.CUMULATIVE, juzNumber: 29 })])).toMatch(/at least one/);
    expect(questionsProblem(rules, 30, [q({ juzNumber: 29 })])).toMatch(/from that part/);
  });

  it("refuses earlier parts when the mosque doesn't test them, and the tested part as an earlier one", () => {
    const off = examRulesOf({ cumulativeEnabled: false });
    expect(questionsProblem(off, 30, [q({}), q({ type: ExamQuestionType.CUMULATIVE, juzNumber: 29 })])).toMatch(/don't test/);
    expect(questionsProblem(rules, 30, [q({}), q({ type: ExamQuestionType.CUMULATIVE, juzNumber: 30 })])).toMatch(/can't be/);
  });

  it("checks the pages and that each mistake is on them", () => {
    expect(questionsProblem(rules, 30, [q({ fromPage: 583 })])).toMatch(/first and a last/);
    expect(questionsProblem(rules, 30, [q({ fromPage: 584, toPage: 583 })])).toMatch(/in order/);
    expect(questionsProblem(rules, 30, [q({ fromPage: 570, toPage: 583 })])).toMatch(/inside its juz/);
    expect(
      questionsProblem(rules, 30, [q({ fromPage: 582, toPage: 583, words: [{ pageNumber: 590, mistakeType: MistakeType.TAJWEED }] })]),
    ).toMatch(/on one of/);
    expect(questionsProblem(rules, 30, [q({ words: [{ pageNumber: 582, mistakeType: MistakeType.TAJWEED }] })])).toMatch(/need the question's pages/);
  });
});

describe("questionsProblem on words", () => {
  const word = (wordLocation: string, ayahNumber: number) => ({
    pageNumber: 582,
    mistakeType: MistakeType.TAJWEED,
    wordLocation,
    surahNumber: 78,
    ayahNumber,
    wordPosition: 1,
  });
  const q = (words: ReturnType<typeof word>[]) => [
    { type: ExamQuestionType.CURRENT_PART, juzNumber: 30, fromPage: 582, toPage: 582, words },
  ];

  it("takes words that match their place, once each", () => {
    expect(questionsProblem(DEFAULT_EXAM_RULES, 30, q([word("78:1:1", 1), word("78:2:1", 2)]))).toBeNull();
  });

  it("refuses a word whose place doesn't match, and the same word twice", () => {
    expect(questionsProblem(DEFAULT_EXAM_RULES, 30, q([word("78:1:1", 2)]))).toMatch(/doesn't match/);
    expect(questionsProblem(DEFAULT_EXAM_RULES, 30, q([word("78:1:1", 1), word("78:1:1", 1)]))).toMatch(/one mistake/);
  });

  it("refuses the same word marked in two questions that share a page", () => {
    const two = [...q([word("78:1:1", 1)]), ...q([word("78:1:1", 1)])];
    expect(questionsProblem(DEFAULT_EXAM_RULES, 30, two)).toMatch(/one mistake in an exam/);
  });
});

describe("questionMistakes", () => {
  it("counts the words of a question asked on the mushaf, and takes the counts otherwise", () => {
    expect(
      questionMistakes({
        type: ExamQuestionType.CURRENT_PART,
        juzNumber: 30,
        fromPage: 582,
        toPage: 582,
        words: [
          { pageNumber: 582, mistakeType: MistakeType.TAJWEED },
          { pageNumber: 582, mistakeType: MistakeType.TAJWEED },
          { pageNumber: 582, mistakeType: MistakeType.MEMORIZATION },
        ],
        mistakes: { [MistakeType.MEMORIZATION]: 9 },
      }),
    ).toEqual({ [MistakeType.TAJWEED]: 2, [MistakeType.MEMORIZATION]: 1 });
    expect(questionMistakes({ type: ExamQuestionType.CUMULATIVE, juzNumber: 29, mistakes: { [MistakeType.MEMORIZATION]: 2 } })).toEqual({
      [MistakeType.MEMORIZATION]: 2,
    });
  });
});
