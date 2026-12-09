-- Study material library (notes, previous-year papers per subject) and lesson doubts.
-- CreateEnum
CREATE TYPE "MaterialKind" AS ENUM ('NOTES', 'PREVIOUS_YEAR_PAPER', 'OTHER');

-- CreateTable
CREATE TABLE "study_materials" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "class_group_id" UUID,
    "kind" "MaterialKind" NOT NULL DEFAULT 'NOTES',
    "title" TEXT NOT NULL,
    "year" INTEGER,
    "stored_name" TEXT NOT NULL,
    "original_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "uploaded_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "study_materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doubts" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "student_membership_id" UUID NOT NULL,
    "question" TEXT NOT NULL,
    "answer" TEXT,
    "answered_by_membership_id" UUID,
    "answered_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "doubts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "study_materials_stored_name_key" ON "study_materials"("stored_name");

-- CreateIndex
CREATE INDEX "study_materials_academy_id_subject_id_kind_idx" ON "study_materials"("academy_id", "subject_id", "kind");

-- CreateIndex
CREATE INDEX "study_materials_academy_id_class_group_id_idx" ON "study_materials"("academy_id", "class_group_id");

-- CreateIndex
CREATE UNIQUE INDEX "study_materials_academy_id_id_key" ON "study_materials"("academy_id", "id");

-- CreateIndex
CREATE INDEX "doubts_academy_id_lesson_id_idx" ON "doubts"("academy_id", "lesson_id");

-- CreateIndex
CREATE INDEX "doubts_academy_id_answered_at_idx" ON "doubts"("academy_id", "answered_at");

-- CreateIndex
CREATE UNIQUE INDEX "doubts_academy_id_id_key" ON "doubts"("academy_id", "id");

-- AddForeignKey
ALTER TABLE "study_materials" ADD CONSTRAINT "study_materials_academy_id_subject_id_fkey" FOREIGN KEY ("academy_id", "subject_id") REFERENCES "subjects"("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_materials" ADD CONSTRAINT "study_materials_academy_id_class_group_id_fkey" FOREIGN KEY ("academy_id", "class_group_id") REFERENCES "class_groups"("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doubts" ADD CONSTRAINT "doubts_academy_id_lesson_id_fkey" FOREIGN KEY ("academy_id", "lesson_id") REFERENCES "lessons"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doubts" ADD CONSTRAINT "doubts_academy_id_student_membership_id_fkey" FOREIGN KEY ("academy_id", "student_membership_id") REFERENCES "academy_memberships"("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "study_materials" ADD CONSTRAINT "study_materials_year_valid" CHECK ("year" IS NULL OR "year" BETWEEN 1950 AND 2100);

-- An answer and the time it was given are set together.
ALTER TABLE "doubts" ADD CONSTRAINT "doubts_answer_consistent" CHECK (("answer" IS NULL) = ("answered_at" IS NULL));
