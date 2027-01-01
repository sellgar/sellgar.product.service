import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BrandOutboxService } from './service/brand-outbox.service';
import { BrandController } from './controller/brand.controller';
import { BrandCommandMapper } from './controller/mapper/brand-command.mapper';
import { BrandImageModel } from './brand-image.model';
import { BrandModel } from './brand.model';
import { BrandRepository } from './repository/brand.repository';
import { BrandService } from './service/brand.service';

@Module({
  imports: [TypeOrmModule.forFeature([BrandModel, BrandImageModel])],
  controllers: [BrandController],
  providers: [BrandOutboxService, BrandCommandMapper, BrandRepository, BrandService],
  exports: [BrandRepository, BrandService, TypeOrmModule],
})
export class BrandModule {}
