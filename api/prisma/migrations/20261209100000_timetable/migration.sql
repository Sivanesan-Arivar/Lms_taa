-- Weekly timetable with live class links.
-- CreateTable
CREATE TABLE "timetable_slots" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "class_group_id" UUID NOT NULL,
    "weekday" INTEGER NOT NULL,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "subject_id" UUID,
    "teacher_membership_id" UUID,
    "room" TEXT NOT NULL DEFAULT '',
    "meeting_url" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "timetable_slots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "timetable_slots_academy_id_class_group_id_weekday_idx" ON "timetable_slots"("academy_id", "class_group_id", "weekday");

-- CreateIndex
CREATE UNIQUE INDEX "timetable_slots_academy_id_id_key" ON "timetable_slots"("academy_id", "id");

-- AddForeignKey
ALTER TABLE "timetable_slots" ADD CONSTRAINT "timetable_slots_academy_id_class_group_id_fkey" FOREIGN KEY ("academy_id", "class_group_id") REFERENCES "class_groups"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "timetable_slots" ADD CONSTRAINT "timetable_slots_valid" CHECK ("weekday" BETWEEN 1 AND 7 AND "start_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "end_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "end_time" > "start_time");
