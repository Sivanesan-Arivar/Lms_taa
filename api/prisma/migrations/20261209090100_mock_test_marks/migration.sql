-- Negative marking: a wrong answer may now lose marks, so a question's marks and an attempt's
-- total may be below zero. They still cannot exceed the maximum, and a penalty is never
-- larger than 100 marks a question.
ALTER TABLE "attempt_answers" DROP CONSTRAINT "attempt_answers_awarded";
ALTER TABLE "attempt_answers" ADD CONSTRAINT "attempt_answers_awarded" CHECK ("awarded" IS NULL OR "awarded" BETWEEN -100 AND 100);

ALTER TABLE "attempts" DROP CONSTRAINT "attempts_score";
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_score" CHECK ("score" IS NULL OR "score" <= "max_score");

ALTER TABLE "questions" ADD CONSTRAINT "questions_negative_points" CHECK ("negative_points" BETWEEN 0 AND 100 AND "tolerance" >= 0);
ALTER TABLE "assessment_questions" ADD CONSTRAINT "assessment_questions_negative_points" CHECK ("negative_points" BETWEEN 0 AND 100);
