import { validateImageLocation } from '../../../common/image-location';
import { BadRequestException, Injectable } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';

import { PropertyEntity } from '../entity/property.entity';
import { PropertyPageEntity } from '../entity/property-page.entity';
import { PropertyKind } from '../property-kind.enum';
import { PropertySortField } from '../property-sort-field.enum';
import { PropertySortDirection } from '../property-sort-direction.enum';
import { PropertyOptionExtraKind } from '../property-option-extra-kind.enum';
import { PropertyOptionTextDisplay } from '../property-option-text-display.enum';
import { PropertyRepository } from '../repository/property.repository';
import { CreatePropertyCommand } from './command/create-property.command';
import { CreatePropertyOptionCommand } from './command/create-property-option.command';
import { PropertyOptionCommand } from './command/property-option.command';
import { PropertyOptionExtraCommand } from './command/property-option-extra.command';
import { UpdatePropertyCommand } from './command/update-property.command';
import { UpdatePropertyOptionCommand } from './command/update-property-option.command';

@Injectable()
export class PropertyService {
  constructor(private readonly propertyRepository: PropertyRepository) {}

  async getAll(
    limit: number,
    nextToken?: string,
    search?: string,
    sortBy?: PropertySortField,
    sortDirection?: PropertySortDirection,
  ): Promise<PropertyPageEntity> {
    const page = await this.propertyRepository.getAll(limit, nextToken, search, sortBy, sortDirection);
    return { ...page, items: page.items.map(PropertyEntity.fromModel) };
  }

  async getByCode(code: string): Promise<PropertyEntity> {
    return PropertyEntity.fromModel(await this.propertyRepository.getByCode(code));
  }

  async create(command: CreatePropertyCommand): Promise<PropertyEntity> {
    const options = this.normalizeOptions(command.kind, command.options ?? []);
    const normalized = plainToInstance(CreatePropertyCommand, { ...command, options });
    return PropertyEntity.fromModel(await this.propertyRepository.create(normalized));
  }

  async update(command: UpdatePropertyCommand): Promise<PropertyEntity> {
    return PropertyEntity.fromModel(await this.propertyRepository.update(command));
  }

  async createOption(command: CreatePropertyOptionCommand): Promise<PropertyEntity> {
    const option = this.normalizeOption(command.option, 0);
    return PropertyEntity.fromModel(await this.propertyRepository.createOption(command.code, command.version, option));
  }

  async updateOption(command: UpdatePropertyOptionCommand): Promise<PropertyEntity> {
    const extras = command.extras === undefined ? undefined : this.normalizeExtras(command.extras);
    const normalized = plainToInstance(UpdatePropertyOptionCommand, { ...command, extras });
    return PropertyEntity.fromModel(await this.propertyRepository.updateOption(normalized));
  }

  private normalizeOptions(kind: PropertyKind, options: PropertyOptionCommand[]): PropertyOptionCommand[] {
    if (kind !== PropertyKind.OPTIONS && options.length > 0) {
      throw new BadRequestException(`Property kind ${kind} cannot contain options`);
    }
    const codes = new Set<string>();
    return options.map((option, index) => {
      if (codes.has(option.code)) throw new BadRequestException(`Duplicate option code ${option.code}`);
      codes.add(option.code);
      return this.normalizeOption(option, index);
    });
  }

  private normalizeOption(option: PropertyOptionCommand, defaultOrder: number): PropertyOptionCommand {
    return plainToInstance(PropertyOptionCommand, {
      ...option,
      sortOrder: option.sortOrder ?? defaultOrder,
      extras: this.normalizeExtras(option.extras ?? []),
    });
  }

  private normalizeExtras(extras: PropertyOptionExtraCommand[]): PropertyOptionExtraCommand[] {
    const keys = new Set<string>();
    return extras.map((extra, index) => {
      const normalized = this.normalizeExtra(extra, index);
      const key = `${normalized.type}:${normalized.sortOrder}`;
      if (keys.has(key)) throw new BadRequestException(`Duplicate option extra position ${key}`);
      keys.add(key);
      return normalized;
    });
  }

  private normalizeExtra(extra: PropertyOptionExtraCommand, defaultOrder: number): PropertyOptionExtraCommand {
    const sortOrder = extra.sortOrder ?? defaultOrder;
    if (extra.type === PropertyOptionExtraKind.TEXT) {
      if (
        extra.valueText === undefined ||
        extra.valueColor !== undefined ||
        extra.imagePath !== undefined ||
        extra.imageSource !== undefined
      ) {
        throw new BadRequestException('TEXT option extra requires only valueText');
      }
      return plainToInstance(PropertyOptionExtraCommand, {
        type: extra.type,
        sortOrder,
        textDisplay: extra.textDisplay ?? PropertyOptionTextDisplay.TEXT,
        valueText: extra.valueText,
      });
    }
    if (extra.type === PropertyOptionExtraKind.COLOR) {
      if (
        extra.valueColor === undefined ||
        extra.valueText !== undefined ||
        extra.imagePath !== undefined ||
        extra.imageSource !== undefined ||
        extra.textDisplay !== undefined
      ) {
        throw new BadRequestException('COLOR option extra requires only valueColor');
      }
      return plainToInstance(PropertyOptionExtraCommand, {
        type: extra.type,
        sortOrder,
        valueColor: extra.valueColor.toUpperCase(),
      });
    }
    if (extra.type === PropertyOptionExtraKind.IMAGE) {
      if (
        extra.imagePath === undefined ||
        extra.valueText !== undefined ||
        extra.valueColor !== undefined ||
        extra.textDisplay !== undefined
      ) {
        throw new BadRequestException('IMAGE option extra requires imageSource and imagePath');
      }
      const source = extra.imageSource ?? (/^https?:\/\//i.test(extra.imagePath) ? 'external' : 's3');
      validateImageLocation({ source, path: extra.imagePath });
      return plainToInstance(PropertyOptionExtraCommand, {
        type: extra.type,
        sortOrder,
        imageSource: source,
        imagePath: extra.imagePath,
      });
    }
    throw new BadRequestException('Unsupported option extra type');
  }
}
