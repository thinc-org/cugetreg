-- CreateTable
CREATE TABLE "professor" (
    "id" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "full_name_en" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "professor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_class_professor" (
    "id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "professor_id" TEXT NOT NULL,
    "abbr" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,

    CONSTRAINT "course_class_professor_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "course_class_professor_class_id_abbr_professor_id_key" ON "course_class_professor"("class_id", "abbr", "professor_id");

-- AddForeignKey
ALTER TABLE "course_class_professor" ADD CONSTRAINT "course_class_professor_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "course_class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_class_professor" ADD CONSTRAINT "course_class_professor_professor_id_fkey" FOREIGN KEY ("professor_id") REFERENCES "professor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
