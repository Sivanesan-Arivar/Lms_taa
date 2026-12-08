-- Mock tests: negative marking, topics and numerical-answer questions.
-- AlterEnum
ALTER TYPE "QuestionType" ADD VALUE 'NUMERIC';

-- AlterTable
ALTER TABLE "questions" ADD COLUMN     "negative_points" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "numeric_answer" DOUBLE PRECISION,
ADD COLUMN     "tolerance" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "topic" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "assessment_questions" ADD COLUMN     "negative_points" INTEGER NOT NULL DEFAULT 0;

