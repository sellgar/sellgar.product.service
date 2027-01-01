import { BrandModel } from './brand.model';

export class BrandEntity {
  static fromModel(model: BrandModel) {
    return {
      code: model.code,
      name: model.name,
      description: model.description,
      version: model.version,
      createdAt: model.createdAt,
      updatedAt: model.updatedAt,
      images: model.image
        ? [
            {
              imageUuid: model.image.imageUuid,
              source: model.image.source,
              path: model.image.path,
              fileName: model.image.fileName,
              sortOrder: model.image.sortOrder,
            },
          ]
        : [],
    };
  }
}
