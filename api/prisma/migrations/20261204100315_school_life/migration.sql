-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED');

-- CreateTable
CREATE TABLE "attendance_sessions" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "class_group_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "taken_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "attendance_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_records" (
    "academy_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "student_membership_id" UUID NOT NULL,
    "status" "AttendanceStatus" NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "attendance_records_pkey" PRIMARY KEY ("session_id","student_membership_id")
);

-- CreateTable
CREATE TABLE "assignments" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "instructions" TEXT NOT NULL DEFAULT '',
    "due_at" TIMESTAMPTZ(3) NOT NULL,
    "max_points" INTEGER NOT NULL,
    "status" "AssessmentStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assignment_classes" (
    "academy_id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "class_group_id" UUID NOT NULL,

    CONSTRAINT "assignment_classes_pkey" PRIMARY KEY ("assignment_id","class_group_id")
);

-- CreateTable
CREATE TABLE "submissions" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "student_membership_id" UUID NOT NULL,
    "text" TEXT NOT NULL DEFAULT '',
    "file_stored_name" TEXT,
    "file_original_name" TEXT,
    "file_mime_type" TEXT,
    "file_size_bytes" INTEGER,
    "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "points" INTEGER,
    "feedback" TEXT NOT NULL DEFAULT '',
    "graded_at" TIMESTAMPTZ(3),

    CONSTRAINT "submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "calendar_events" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "class_group_id" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "calendar_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "attendance_sessions_class_group_id_date_key" ON "attendance_sessions"("class_group_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_sessions_academy_id_id_key" ON "attendance_sessions"("academy_id", "id");

-- CreateIndex
CREATE INDEX "attendance_records_academy_id_student_membership_id_idx" ON "attendance_records"("academy_id", "student_membership_id");

-- CreateIndex
CREATE INDEX "assignments_academy_id_due_at_idx" ON "assignments"("academy_id", "due_at");

-- CreateIndex
CREATE UNIQUE INDEX "assignments_academy_id_id_key" ON "assignments"("academy_id", "id");

-- CreateIndex
CREATE INDEX "assignment_classes_academy_id_class_group_id_idx" ON "assignment_classes"("academy_id", "class_group_id");

-- CreateIndex
CREATE UNIQUE INDEX "submissions_file_stored_name_key" ON "submissions"("file_stored_name");

-- CreateIndex
CREATE INDEX "submissions_academy_id_student_membership_id_idx" ON "submissions"("academy_id", "student_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "submissions_assignment_id_student_membership_id_key" ON "submissions"("assignment_id", "student_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "submissions_academy_id_id_key" ON "submissions"("academy_id", "id");

-- CreateIndex
CREATE INDEX "calendar_events_academy_id_starts_at_idx" ON "calendar_events"("academy_id", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "calendar_events_academy_id_id_key" ON "calendar_events"("academy_id", "id");

-- AddForeignKey
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_academy_id_class_group_id_fkey" FOREIGN KEY ("academy_id", "class_group_id") REFERENCES "class_groups"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_academy_id_session_id_fkey" FOREIGN KEY ("academy_id", "session_id") REFERENCES "attendance_sessions"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_academy_id_student_membership_id_fkey" FOREIGN KEY ("academy_id", "student_membership_id") REFERENCES "academy_memberships"("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignment_classes" ADD CONSTRAINT "assignment_classes_academy_id_assignment_id_fkey" FOREIGN KEY ("academy_id", "assignment_id") REFERENCES "assignments"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignment_classes" ADD CONSTRAINT "assignment_classes_academy_id_class_group_id_fkey" FOREIGN KEY ("academy_id", "class_group_id") REFERENCES "class_groups"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_academy_id_assignment_id_fkey" FOREIGN KEY ("academy_id", "assignment_id") REFERENCES "assignments"("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_academy_id_student_membership_id_fkey" FOREIGN KEY ("academy_id", "student_membership_id") REFERENCES "academy_memberships"("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_academy_id_class_group_id_fkey" FOREIGN KEY ("academy_id", "class_group_id") REFERENCES "class_groups"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Not expressible in the Prisma schema.
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_max_points" CHECK ("max_points" BETWEEN 1 AND 1000);
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_points" CHECK ("points" IS NULL OR "points" >= 0);
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_file" CHECK (
  ("file_stored_name" IS NULL) = ("file_original_name" IS NULL)
  AND ("file_stored_name" IS NULL) = ("file_mime_type" IS NULL)
  AND ("file_stored_name" IS NULL) = ("file_size_bytes" IS NULL)
);
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_period" CHECK ("ends_at" IS NULL OR "ends_at" >= "starts_at");
