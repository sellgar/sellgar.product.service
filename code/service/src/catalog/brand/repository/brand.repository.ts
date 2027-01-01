import { CursorPagination } from '@sellgar/pagination';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, QueryFailedError } from 'typeorm';

import { BrandImageModel } from '../brand-image.model';
import { BrandModel } from '../brand.model';
import { BrandImageCommand } from '../service/command/brand-image.command';
import { BadRequestException } from '@nestjs/common';
import { validateImageLocation } from '../../../common/image-location';
import { BrandEntity } from '../brand.entity';

import { BrandOutboxService } from '../service/brand-outbox.service';

@Injectable()
export class BrandRepository {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly pagination: CursorPagination,
    private readonly outbox: BrandOutboxService,
  ) {}

  async getAll(limit: number, nextToken?: string) {
    const page = await this.pagination.read(
      this.dataSource.getRepository(BrandModel).createQueryBuilder('brand'),
      { limit, nextToken },
      {
        scope: 'product.brand.list',
        filters: {},
        order: [{ expression: 'brand.code', direction: 'ASC', type: 'text' }],
      },
    );
    const items = page.items;
    if (items.length > 0) {
      const links = await this.dataSource.manager.find(BrandImageModel, {
        where: { brandCode: In(items.map((brand) => brand.code)) },
      });
      const byBrand = new Map(links.map((link) => [link.brandCode, link]));
      for (const brand of items) brand.image = byBrand.get(brand.code) ?? null;
    }
    return { ...page, items: items.map(BrandEntity.fromModel) };
  }

  getByCode(code: string) {
    return this.readBrand(this.dataSource.manager, code);
  }

  async create(code: string, name: string, description?: string | null, images?: BrandImageCommand[]) {
    try {
      return await this.dataSource.transaction(async (manager) => {
        await manager.insert(BrandModel, { code, name, description: description ?? null, version: 1 });
        if (images !== undefined) await this.replaceImages(manager, code, images);
        const result = await this.readBrand(manager, code);
        await this.outbox.created(manager, result);
        return result;
      });
    } catch (error) {
      if (error instanceof QueryFailedError && (error.driverError as { code?: string }).code === '23505') {
        throw new ConflictException(`Brand ${code} or its image link already exists`);
      }
      throw error;
    }
  }

  update(code: string, version: number, name?: string, description?: string | null, images?: BrandImageCommand[]) {
    return this.dataSource.transaction(async (manager) => {
      const brand = await manager.findOne(BrandModel, { where: { code }, lock: { mode: 'pessimistic_write' } });
      if (!brand) throw new NotFoundException(`Brand ${code} not found`);
      if (brand.version !== version) throw new ConflictException(`Brand ${code} was changed by another request`);

      const nextName = name ?? brand.name;
      const nextDescription = description === undefined ? brand.description : description;
      if (nextName === brand.name && nextDescription === brand.description && images === undefined) {
        return this.readBrand(manager, code);
      }
      brand.name = nextName;
      brand.description = nextDescription;
      brand.version += 1;
      await manager.save(BrandModel, brand);
      if (images !== undefined) await this.replaceImages(manager, code, images);
      const result = await this.readBrand(manager, code);
      await this.outbox.updated(manager, result);
      return result;
    });
  }

  private async readBrand(manager: EntityManager, code: string) {
    const brand = await manager.findOne(BrandModel, {
      where: { code },
      relations: { image: true },
    });
    if (!brand) throw new NotFoundException(`Brand ${code} not found`);
    return BrandEntity.fromModel(brand);
  }

  private async replaceImages(manager: EntityManager, brandCode: string, images: BrandImageCommand[]) {
    if (images.length > 1) throw new BadRequestException('Brand has at most one image');
    for (const image of images) validateImageLocation(image);
    await manager.delete(BrandImageModel, { brandCode });
    if (images[0]) await manager.insert(BrandImageModel, { ...images[0], brandCode, sortOrder: 0 });
  }
}
