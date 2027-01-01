import { Injectable } from '@nestjs/common';
import { OutboxWriter } from '@sellgar/outbox';
import { EntityManager } from 'typeorm';
import { instanceToPlain } from 'class-transformer';
import { BrandEntity } from '../brand.entity';

@Injectable()
export class BrandOutboxService {
  constructor(private readonly writer: OutboxWriter) {}
  created(manager: EntityManager, brand: ReturnType<typeof BrandEntity.fromModel>) {
    return this.write(manager, 'brand.created', brand);
  }
  updated(manager: EntityManager, brand: ReturnType<typeof BrandEntity.fromModel>) {
    return this.write(manager, 'brand.updated', brand);
  }
  private write(manager: EntityManager, eventType: string, brand: ReturnType<typeof BrandEntity.fromModel>) {
    return this.writer.add(manager, {
      aggregateType: 'brand',
      aggregateId: brand.code,
      aggregateVersion: brand.version,
      eventType,
      schemaVersion: 1,
      payload: instanceToPlain(brand),
    });
  }
}
