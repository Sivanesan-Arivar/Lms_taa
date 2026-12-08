-- Admissions: applications from the website and the academy's notes on each (Phase: admissions CRM).
-- CreateEnum
CREATE TYPE "AdmissionStatus" AS ENUM ('NEW', 'CONTACTED', 'ASSESSMENT', 'ADMITTED', 'NOT_ADMITTED', 'WITHDRAWN');

-- CreateTable
CREATE TABLE "admission_applications" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "guardian_membership_id" UUID NOT NULL,
    "student_name" TEXT NOT NULL,
    "date_of_birth" DATE,
    "grade" TEXT NOT NULL,
    "programme" TEXT NOT NULL,
    "current_school" TEXT NOT NULL DEFAULT '',
    "parent_name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "message" TEXT NOT NULL DEFAULT '',
    "status" "AdmissionStatus" NOT NULL DEFAULT 'NEW',
    "next_follow_up_on" DATE,
    "student_membership_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "admission_applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admission_notes" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "author_name" TEXT,
    "author_user_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admission_notes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "admission_applications_academy_id_status_created_at_idx" ON "admission_applications"("academy_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "admission_applications_academy_id_guardian_membership_id_idx" ON "admission_applications"("academy_id", "guardian_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "admission_applications_academy_id_id_key" ON "admission_applications"("academy_id", "id");

-- CreateIndex
CREATE INDEX "admission_notes_academy_id_application_id_created_at_idx" ON "admission_notes"("academy_id", "application_id", "created_at");

-- AddForeignKey
ALTER TABLE "admission_applications" ADD CONSTRAINT "admission_applications_academy_id_guardian_membership_id_fkey" FOREIGN KEY ("academy_id", "guardian_membership_id") REFERENCES "academy_memberships"("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_notes" ADD CONSTRAINT "admission_notes_academy_id_application_id_fkey" FOREIGN KEY ("academy_id", "application_id") REFERENCES "admission_applications"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

