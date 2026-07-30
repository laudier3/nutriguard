import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { TrainingService } from './training.service';
import { CurrentUser, JwtPayload, CurrentCompanyId } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { CanRead, CanCreate, CanUpdate } from '../../common/decorators/permissions.decorator';

@ApiTags('Training')
@ApiBearerAuth()
@Controller('training')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class TrainingController {
  constructor(private readonly svc: TrainingService) {}

  // Courses
  @Get('courses') @CanRead('training')
  async findAllCourses(@CurrentCompanyId() cId: string, @Query() q: any) { return this.svc.findAllCourses(cId, q); }

  @Get('courses/:id') @CanRead('training')
  async findCourseById(@Param('id') id: string, @CurrentCompanyId() cId: string) { return this.svc.findCourseById(id, cId); }

  @Post('courses') @CanCreate('training')
  async createCourse(@CurrentCompanyId() cId: string, @Body() b: any) { return this.svc.createCourse(cId, b); }

  @Patch('courses/:id') @CanUpdate('training')
  async updateCourse(@Param('id') id: string, @CurrentCompanyId() cId: string, @Body() b: any) { return this.svc.updateCourse(id, cId, b); }

  @Delete('courses/:id') @CanUpdate('training')
  async deleteCourse(@Param('id') id: string, @CurrentCompanyId() cId: string) { return this.svc.deleteCourse(id, cId); }

  @Post('courses/:id/publish') @CanUpdate('training')
  async publishCourse(@Param('id') id: string, @CurrentCompanyId() cId: string) { return this.svc.publishCourse(id, cId); }

  // Modules
  @Post('courses/:id/modules') @CanUpdate('training')
  async addModule(@Param('id') id: string, @CurrentCompanyId() cId: string, @Body() b: any) { return this.svc.addModule(id, cId, b); }

  @Patch('courses/:id/modules/:moduleId') @CanUpdate('training')
  async updateModule(@Param('id') id: string, @Param('moduleId') mid: string, @CurrentCompanyId() cId: string, @Body() b: any) { return this.svc.updateModule(id, mid, cId, b); }

  @Delete('courses/:id/modules/:moduleId') @CanUpdate('training')
  async deleteModule(@Param('id') id: string, @Param('moduleId') mid: string, @CurrentCompanyId() cId: string) { return this.svc.deleteModule(id, mid, cId); }

  // Enrollments
  @Post('courses/:id/enroll') @ApiOperation({ summary: 'Inscrever-se em um curso' })
  async enroll(@Param('id') courseId: string, @CurrentUser() user: JwtPayload) { return this.svc.enroll(courseId, user.sub); }

  @Get('enrollments') @ApiOperation({ summary: 'Minhas inscrições' })
  async getMyEnrollments(@CurrentUser() user: JwtPayload) { return this.svc.getMyEnrollments(user.sub); }

  @Patch('enrollments/:id/progress')
  async updateProgress(@Param('id') id: string, @CurrentUser() user: JwtPayload, @Body('progress') p: number) { return this.svc.updateProgress(id, user.sub, p); }

  // Quiz
  @Post('modules/:id/quiz/submit') @ApiOperation({ summary: 'Submeter quiz' })
  async submitQuiz(@Param('id') moduleId: string, @CurrentUser() user: JwtPayload, @Body() answers: any) { return this.svc.submitQuiz(moduleId, user.sub, answers); }

  // Certificates
  @Get('certificates')
  async getCertificates(@CurrentUser() user: JwtPayload) { return this.svc.getCertificates(user.sub); }
}
