-- CreateEnum
CREATE TYPE "QuestionType" AS ENUM ('SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'SHORT_TEXT');

-- CreateEnum
CREATE TYPE "AssessmentStatus" AS ENUM ('DRAFT', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "AttemptStatus" AS ENUM ('IN_PROGRESS', 'SUBMITTED', 'GRADED');

-- CreateTable
CREATE TABLE "questions" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "subject_id" UUID,
    "type" "QuestionType" NOT NULL,
    "text" TEXT NOT NULL,
    "options" JSONB NOT NULL DEFAULT '[]',
    "correct" JSONB NOT NULL DEFAULT '[]',
    "points" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assessments" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "instructions" TEXT NOT NULL DEFAULT '',
    "duration_minutes" INTEGER NOT NULL,
    "opens_at" TIMESTAMPTZ(3),
    "closes_at" TIMESTAMPTZ(3),
    "status" "AssessmentStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "assessments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assessment_questions" (
    "academy_id" UUID NOT NULL,
    "assessment_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "points" INTEGER NOT NULL,

    CONSTRAINT "assessment_questions_pkey" PRIMARY KEY ("assessment_id","question_id")
);

-- CreateTable
CREATE TABLE "assessment_classes" (
    "academy_id" UUID NOT NULL,
    "assessment_id" UUID NOT NULL,
    "class_group_id" UUID NOT NULL,

    CONSTRAINT "assessment_classes_pkey" PRIMARY KEY ("assessment_id","class_group_id")
);

-- CreateTable
CREATE TABLE "attempts" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "assessment_id" UUID NOT NULL,
    "student_membership_id" UUID NOT NULL,
    "status" "AttemptStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deadline_at" TIMESTAMPTZ(3) NOT NULL,
    "submitted_at" TIMESTAMPTZ(3),
    "score" INTEGER,
    "max_score" INTEGER NOT NULL,

    CONSTRAINT "attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attempt_answers" (
    "academy_id" UUID NOT NULL,
    "attempt_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "response" JSONB NOT NULL,
    "awarded" INTEGER,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "attempt_answers_pkey" PRIMARY KEY ("attempt_id","question_id")
);

-- CreateIndex
CREATE INDEX "questions_academy_id_subject_id_idx" ON "questions"("academy_id", "subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "questions_academy_id_id_key" ON "questions"("academy_id", "id");

-- CreateIndex
CREATE INDEX "assessments_academy_id_status_idx" ON "assessments"("academy_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "assessments_academy_id_id_key" ON "assessments"("academy_id", "id");

-- CreateIndex
CREATE INDEX "assessment_questions_academy_id_question_id_idx" ON "assessment_questions"("academy_id", "question_id");

-- CreateIndex
CREATE INDEX "assessment_classes_academy_id_class_group_id_idx" ON "assessment_classes"("academy_id", "class_group_id");

-- CreateIndex
CREATE INDEX "attempts_academy_id_student_membership_id_idx" ON "attempts"("academy_id", "student_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "attempts_assessment_id_student_membership_id_key" ON "attempts"("assessment_id", "student_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "attempts_academy_id_id_key" ON "attempts"("academy_id", "id");

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_academy_id_subject_id_fkey" FOREIGN KEY ("academy_id", "subject_id") REFERENCES "subjects"("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_questions" ADD CONSTRAINT "assessment_questions_academy_id_assessment_id_fkey" FOREIGN KEY ("academy_id", "assessment_id") REFERENCES "assessments"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_questions" ADD CONSTRAINT "assessment_questions_academy_id_question_id_fkey" FOREIGN KEY ("academy_id", "question_id") REFERENCES "questions"("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_classes" ADD CONSTRAINT "assessment_classes_academy_id_assessment_id_fkey" FOREIGN KEY ("academy_id", "assessment_id") REFERENCES "assessments"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_classes" ADD CONSTRAINT "assessment_classes_academy_id_class_group_id_fkey" FOREIGN KEY ("academy_id", "class_group_id") REFERENCES "class_groups"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_academy_id_assessment_id_fkey" FOREIGN KEY ("academy_id", "assessment_id") REFERENCES "assessments"("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_academy_id_student_membership_id_fkey" FOREIGN KEY ("academy_id", "student_membership_id") REFERENCES "academy_memberships"("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attempt_answers" ADD CONSTRAINT "attempt_answers_academy_id_attempt_id_fkey" FOREIGN KEY ("academy_id", "attempt_id") REFERENCES "attempts"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Not expressible in the Prisma schema.
ALTER TABLE "questions" ADD CONSTRAINT "questions_points" CHECK ("points" >= 1);
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_duration" CHECK ("duration_minutes" BETWEEN 1 AND 600);
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_window" CHECK ("opens_at" IS NULL OR "closes_at" IS NULL OR "closes_at" > "opens_at");
ALTER TABLE "assessment_questions" ADD CONSTRAINT "assessment_questions_points" CHECK ("points" >= 1 AND "position" >= 1);
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_score" CHECK ("score" IS NULL OR ("score" >= 0 AND "score" <= "max_score"));
ALTER TABLE "attempt_answers" ADD CONSTRAINT "attempt_answers_awarded" CHECK ("awarded" IS NULL OR "awarded" >= 0);
