-- Homework images: teachers' pictures on assignments and students' photos of their work.
-- CreateTable
CREATE TABLE "assignment_images" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "stored_name" TEXT NOT NULL,
    "original_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assignment_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "submission_images" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "submission_id" UUID NOT NULL,
    "stored_name" TEXT NOT NULL,
    "original_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "submission_images_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "assignment_images_stored_name_key" ON "assignment_images"("stored_name");

-- CreateIndex
CREATE INDEX "assignment_images_academy_id_assignment_id_idx" ON "assignment_images"("academy_id", "assignment_id");

-- CreateIndex
CREATE UNIQUE INDEX "assignment_images_academy_id_id_key" ON "assignment_images"("academy_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "submission_images_stored_name_key" ON "submission_images"("stored_name");

-- CreateIndex
CREATE INDEX "submission_images_academy_id_submission_id_idx" ON "submission_images"("academy_id", "submission_id");

-- CreateIndex
CREATE UNIQUE INDEX "submission_images_academy_id_id_key" ON "submission_images"("academy_id", "id");

-- AddForeignKey
ALTER TABLE "assignment_images" ADD CONSTRAINT "assignment_images_academy_id_assignment_id_fkey" FOREIGN KEY ("academy_id", "assignment_id") REFERENCES "assignments"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submission_images" ADD CONSTRAINT "submission_images_academy_id_submission_id_fkey" FOREIGN KEY ("academy_id", "submission_id") REFERENCES "submissions"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

