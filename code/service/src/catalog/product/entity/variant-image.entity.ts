import { VariantImageModel } from '../variant-image.model';

export class VariantImageEntity {
  imageUuid: string;
  source: 's3' | 'external';
  path: string;
  fileName: string;
  sortOrder: number;

  static fromModel(model: VariantImageModel): VariantImageEntity {
    return {
      imageUuid: model.imageUuid,
      fileName: model.fileName,
      source: model.source,
      path: model.path,
      sortOrder: model.sortOrder,
    };
  }
}
