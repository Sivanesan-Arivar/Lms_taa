-- CreateTable
CREATE TABLE "academic_years" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "academic_years_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "terms" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "terms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subjects" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_groups" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "class_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_students" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "class_group_id" UUID NOT NULL,
    "student_membership_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guardian_links" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "guardian_membership_id" UUID NOT NULL,
    "student_membership_id" UUID NOT NULL,
    "relationship" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guardian_links_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "academic_years_academy_id_name_key" ON "academic_years"("academy_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "academic_years_academy_id_id_key" ON "academic_years"("academy_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "terms_academy_id_academic_year_id_name_key" ON "terms"("academy_id", "academic_year_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "terms_academy_id_id_key" ON "terms"("academy_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "subjects_academy_id_name_key" ON "subjects"("academy_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "subjects_academy_id_id_key" ON "subjects"("academy_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "class_groups_academy_id_academic_year_id_name_key" ON "class_groups"("academy_id", "academic_year_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "class_groups_academy_id_id_key" ON "class_groups"("academy_id", "id");

-- CreateIndex
CREATE INDEX "class_students_academy_id_student_membership_id_idx" ON "class_students"("academy_id", "student_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "class_students_class_group_id_student_membership_id_key" ON "class_students"("class_group_id", "student_membership_id");

-- CreateIndex
CREATE INDEX "guardian_links_academy_id_student_membership_id_idx" ON "guardian_links"("academy_id", "student_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "guardian_links_guardian_membership_id_student_membership_id_key" ON "guardian_links"("guardian_membership_id", "student_membership_id");

-- AddForeignKey
ALTER TABLE "academic_years" ADD CONSTRAINT "academic_years_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "academies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "terms" ADD CONSTRAINT "terms_academy_id_academic_year_id_fkey" FOREIGN KEY ("academy_id", "academic_year_id") REFERENCES "academic_years"("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "academies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_groups" ADD CONSTRAINT "class_groups_academy_id_academic_year_id_fkey" FOREIGN KEY ("academy_id", "academic_year_id") REFERENCES "academic_years"("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_students" ADD CONSTRAINT "class_students_academy_id_class_group_id_fkey" FOREIGN KEY ("academy_id", "class_group_id") REFERENCES "class_groups"("academy_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_students" ADD CONSTRAINT "class_students_academy_id_student_membership_id_fkey" FOREIGN KEY ("academy_id", "student_membership_id") REFERENCES "academy_memberships"("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guardian_links" ADD CONSTRAINT "guardian_links_academy_id_guardian_membership_id_fkey" FOREIGN KEY ("academy_id", "guardian_membership_id") REFERENCES "academy_memberships"("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guardian_links" ADD CONSTRAINT "guardian_links_academy_id_student_membership_id_fkey" FOREIGN KEY ("academy_id", "student_membership_id") REFERENCES "academy_memberships"("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Not expressible in the Prisma schema: a period cannot end before it starts.
ALTER TABLE "academic_years" ADD CONSTRAINT "academic_years_dates" CHECK ("ends_on" >= "starts_on");
ALTER TABLE "terms" ADD CONSTRAINT "terms_dates" CHECK ("ends_on" >= "starts_on");
-- A guardian cannot be linked to themselves.
ALTER TABLE "guardian_links" ADD CONSTRAINT "guardian_links_distinct" CHECK ("guardian_membership_id" <> "student_membership_id");
