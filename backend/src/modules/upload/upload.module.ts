import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UploadController } from './upload.controller';
import { UploadService } from './upload.service';

@Module({
    imports: [AuthModule],
    controllers: [UploadController],
    providers: [UploadService, RolesGuard],
    exports: [UploadService],
})
export class UploadModule { }
