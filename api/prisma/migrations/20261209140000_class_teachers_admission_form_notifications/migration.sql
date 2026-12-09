-- Class teachers, the configurable admission form, and notifications to students and guardians.
-- AlterTable
ALTER TABLE "admission_applications" ADD COLUMN     "answers" JSONB NOT NULL DEFAULT '[]';

-- CreateTable
CREATE TABLE "class_teachers" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "class_group_id" UUID NOT NULL,
    "teacher_membership_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_teachers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admission_forms" (
    "academy_id" UUID NOT NULL,
    "settings" JSONB NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "admission_forms_pkey" PRIMARY KEY ("academy_id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "sender_membership_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_recipients" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "notification_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "student_membership_id" UUID NOT NULL,
    "read_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_recipients_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "class_teachers_academy_id_teacher_membership_id_idx" ON "class_teachers"("academy_id", "teacher_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "class_teachers_class_group_id_teacher_membership_id_key" ON "class_teachers"("class_group_id", "teacher_membership_id");

-- CreateIndex
CREATE INDEX "notifications_academy_id_created_at_idx" ON "notifications"("academy_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_academy_id_id_key" ON "notifications"("academy_id", "id");

-- CreateIndex
CREATE INDEX "notification_recipients_academy_id_membership_id_read_at_idx" ON "notification_recipients"("academy_id", "membership_id", "read_at");

-- CreateIndex
CREATE UNIQUE INDEX "notification_recipients_notification_id_membership_id_stude_key" ON "notification_recipients"("notification_id", "membership_id", "student_membership_id");

-- AddForeignKey
ALTER TABLE "class_teachers" ADD CONSTRAINT "class_teachers_academy_id_class_group_id_fkey" FOREIGN KEY ("academy_id", "class_group_id") REFERENCES "class_groups"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_teachers" ADD CONSTRAINT "class_teachers_academy_id_teacher_membership_id_fkey" FOREIGN KEY ("academy_id", "teacher_membership_id") REFERENCES "academy_memberships"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_forms" ADD CONSTRAINT "admission_forms_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "academies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_academy_id_sender_membership_id_fkey" FOREIGN KEY ("academy_id", "sender_membership_id") REFERENCES "academy_memberships"("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_recipients" ADD CONSTRAINT "notification_recipients_academy_id_notification_id_fkey" FOREIGN KEY ("academy_id", "notification_id") REFERENCES "notifications"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_recipients" ADD CONSTRAINT "notification_recipients_academy_id_membership_id_fkey" FOREIGN KEY ("academy_id", "membership_id") REFERENCES "academy_memberships"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

