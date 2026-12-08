-- CreateEnum
CREATE TYPE "CourseStatus" AS ENUM ('DRAFT', 'PUBLISHED');

-- CreateTable
CREATE TABLE "courses" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "subject_id" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "status" "CourseStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_classes" (
    "academy_id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "class_group_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_classes_pkey" PRIMARY KEY ("course_id","class_group_id")
);

-- CreateTable
CREATE TABLE "lessons" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL DEFAULT '',
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "lessons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_files" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "original_name" TEXT NOT NULL,
    "stored_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "uploaded_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_files_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "courses_academy_id_status_idx" ON "courses"("academy_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "courses_academy_id_id_key" ON "courses"("academy_id", "id");

-- CreateIndex
CREATE INDEX "course_classes_academy_id_class_group_id_idx" ON "course_classes"("academy_id", "class_group_id");

-- CreateIndex
CREATE INDEX "lessons_academy_id_course_id_position_idx" ON "lessons"("academy_id", "course_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "lessons_academy_id_id_key" ON "lessons"("academy_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "media_files_stored_name_key" ON "media_files"("stored_name");

-- CreateIndex
CREATE INDEX "media_files_academy_id_lesson_id_idx" ON "media_files"("academy_id", "lesson_id");

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_academy_id_subject_id_fkey" FOREIGN KEY ("academy_id", "subject_id") REFERENCES "subjects"("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_classes" ADD CONSTRAINT "course_classes_academy_id_course_id_fkey" FOREIGN KEY ("academy_id", "course_id") REFERENCES "courses"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_classes" ADD CONSTRAINT "course_classes_academy_id_class_group_id_fkey" FOREIGN KEY ("academy_id", "class_group_id") REFERENCES "class_groups"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_academy_id_course_id_fkey" FOREIGN KEY ("academy_id", "course_id") REFERENCES "courses"("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_files" ADD CONSTRAINT "media_files_academy_id_lesson_id_fkey" FOREIGN KEY ("academy_id", "lesson_id") REFERENCES "lessons"("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Not expressible in the Prisma schema.
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_position" CHECK ("position" >= 1);
ALTER TABLE "media_files" ADD CONSTRAINT "media_files_size" CHECK ("size_bytes" >= 0);
