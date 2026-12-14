import { prisma } from "@/db/clients.js";
import { unmapFacultyCode } from "@/utils/enumMapper.js";

export const curriculaService = {
  listCurricula: async () => {
    const curricula = await prisma.curriculum.findMany({
      orderBy: { name: "asc" },
    });
    return curricula.map((c) => ({
      id: c.id,
      // DB faculty is non-null; "!" keeps the response type non-nullable.
      faculty: unmapFacultyCode(c.faculty)!,
      department: c.department,
      name: c.name,
      studyProgram: c.studyProgram,
    }));
  },
};
