import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class TrainingService {
  constructor(private readonly prisma: PrismaClient) {}

  // ===================================================================
  // COURSES
  // ===================================================================

  async findAllCourses(companyId: string, query: any) {
    const search = query.search as string;
    const status = query.status as string;
    const category = query.category as string;
    const page = parseInt(query.page) || 1;
    const limit = parseInt(query.limit) || 20;
    const where: any = {};
    if (companyId) where.companyId = companyId;
    if (search) where.title = { contains: search, mode: 'insensitive' };
    if (status) where.status = status;
    if (category) where.category = category;

    const [courses, total] = await Promise.all([
      this.prisma.course.findMany({
        where,
        include: { _count: { select: { modules: true, enrollments: true } } },
        orderBy: { updatedAt: 'desc' }, skip: (page - 1) * limit, take: limit,
      }),
      this.prisma.course.count({ where }),
    ]);
    return { data: courses, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findCourseById(id: string, companyId: string) {
    const course = await this.prisma.course.findFirst({
      where: companyId ? { id, companyId } : { id },
      include: { modules: { orderBy: { order: 'asc' } }, _count: { select: { enrollments: true } } },
    });
    if (!course) throw new NotFoundException('Curso não encontrado');
    return course;
  }

  async createCourse(companyId: string, data: any) {
    return this.prisma.course.create({ data: { ...data, companyId } });
  }

  async updateCourse(id: string, companyId: string, data: any) {
    await this.findCourseById(id, companyId);
    return this.prisma.course.update({ where: { id }, data });
  }

  async deleteCourse(id: string, companyId: string) {
    await this.findCourseById(id, companyId);
    await this.prisma.course.delete({ where: { id } });
    return { message: 'Curso excluído' };
  }

  async publishCourse(id: string, companyId: string) {
    await this.findCourseById(id, companyId);
    return this.prisma.course.update({ where: { id }, data: { status: 'PUBLISHED' } });
  }

  // ===================================================================
  // MODULES
  // ===================================================================

  async addModule(courseId: string, companyId: string, data: any) {
    await this.findCourseById(courseId, companyId);
    const maxOrder = await this.prisma.courseModule.aggregate({ where: { courseId }, _max: { order: true } });
    return this.prisma.courseModule.create({
      data: { ...data, courseId, order: (maxOrder._max.order ?? -1) + 1 },
    });
  }

  async updateModule(courseId: string, moduleId: string, companyId: string, data: any) {
    return this.prisma.courseModule.updateMany({ where: { id: moduleId, courseId }, data });
  }

  async deleteModule(courseId: string, moduleId: string, companyId: string) {
    await this.prisma.courseModule.deleteMany({ where: { id: moduleId, courseId } });
    return { message: 'Módulo removido' };
  }

  // ===================================================================
  // ENROLLMENTS & PROGRESS
  // ===================================================================

  async enroll(courseId: string, userId: string) {
    const existing = await this.prisma.enrollment.findUnique({
      where: { courseId_userId: { courseId, userId } },
    });
    if (existing) throw new BadRequestException('Você já está inscrito neste curso');

    return this.prisma.enrollment.create({
      data: { courseId, userId },
    });
  }

  async getMyEnrollments(userId: string) {
    return this.prisma.enrollment.findMany({
      where: { userId },
      include: { course: { select: { id: true, title: true, thumbnail: true, duration: true } } },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async updateProgress(enrollmentId: string, userId: string, progress: number) {
    const enrollment = await this.prisma.enrollment.findFirst({ where: { id: enrollmentId, userId } });
    if (!enrollment) throw new NotFoundException('Inscrição não encontrada');

    const updateData: any = { progress };
    if (progress >= 100) {
      updateData.completedAt = new Date();
      // Generate certificate
      updateData.certificateUrl = `https://certificates.nutriguards.com.br/${enrollmentId}`;
      updateData.certificateNumber = `CERT-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
    }

    return this.prisma.enrollment.update({ where: { id: enrollmentId }, data: updateData });
  }

  async submitQuiz(moduleId: string, userId: string, answers: any) {
    const module = await this.prisma.courseModule.findUnique({ where: { id: moduleId } });
    if (!module || !module.quizEnabled) throw new BadRequestException('Quiz não disponível');

    // Calculate score
    const quizData = module.quizData as any;
    let correct = 0;
    const total = quizData?.questions?.length || 0;

    if (quizData?.questions) {
      for (let i = 0; i < quizData.questions.length; i++) {
        if (answers[i] === quizData.questions[i].correctAnswer) correct++;
      }
    }

    const score = total > 0 ? (correct / total) * 100 : 0;

    // Update enrollment quiz score
    const enrollment = await this.prisma.enrollment.findFirst({
      where: { userId, courseId: module.courseId },
    });
    if (enrollment) {
      await this.prisma.enrollment.update({
        where: { id: enrollment.id },
        data: { quizScore: score, quizPassed: score >= 70 },
      });
    }

    return { score, correct, total, passed: score >= 70 };
  }

  // ===================================================================
  // CERTIFICATES
  // ===================================================================

  async getCertificates(userId: string) {
    return this.prisma.enrollment.findMany({
      where: { userId, completedAt: { not: null } },
      orderBy: { completedAt: 'desc' },
      select: {
        id: true,
        completedAt: true,
        certificateUrl: true,
        certificateNumber: true,
        quizScore: true,
        course: { select: { id: true, title: true, duration: true } },
      },
    });
  }
}
