import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { SheetsController } from './sheets.controller';
import { SheetsService } from './sheets.service';
import { SheetExportService } from './sheet-export.service';

@Module({
  imports: [DatabaseModule],
  controllers: [SheetsController],
  providers: [SheetsService, SheetExportService],
  exports: [SheetsService],
})
export class SheetsModule {}
