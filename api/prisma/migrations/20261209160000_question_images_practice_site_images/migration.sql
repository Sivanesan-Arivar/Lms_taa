-- AlterTable
ALTER TABLE "questions" ADD COLUMN     "image_mime_type" TEXT,
ADD COLUMN     "image_stored_name" TEXT,
ADD COLUMN     "practice" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "practice_answers" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "student_membership_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "correct" BOOLEAN NOT NULL,
    "answered_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "practice_answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "site_images" (
    "id" UUID NOT NULL,
    "stored_name" TEXT NOT NULL,
    "original_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "uploaded_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "site_images_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "practice_answers_academy_id_student_membership_id_idx" ON "practice_answers"("academy_id", "student_membership_id");

-- CreateIndex
CREATE INDEX "practice_answers_academy_id_question_id_idx" ON "practice_answers"("academy_id", "question_id");

-- CreateIndex
CREATE UNIQUE INDEX "site_images_stored_name_key" ON "site_images"("stored_name");

-- CreateIndex
CREATE INDEX "questions_academy_id_practice_idx" ON "questions"("academy_id", "practice");

-- AddForeignKey
ALTER TABLE "practice_answers" ADD CONSTRAINT "practice_answers_academy_id_student_membership_id_fkey" FOREIGN KEY ("academy_id", "student_membership_id") REFERENCES "academy_memberships"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_answers" ADD CONSTRAINT "practice_answers_academy_id_question_id_fkey" FOREIGN KEY ("academy_id", "question_id") REFERENCES "questions"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

