import 'reflect-metadata';
import { CursorPagination } from '@sellgar/pagination';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { BrandImageModel } from '../brand-image.model';
import { BrandRepository } from './brand.repository';

describe('Brand owned image location', () => {
  const image = {
    imageUuid: '1a8e6d33-6000-4000-8000-000000000001',
    source: 's3' as const,
    path: 'images/example.webp',
    fileName: 'example.webp',
    sortOrder: 0,
  };
  const manager = { findOne: jest.fn(), save: jest.fn(), delete: jest.fn(), insert: jest.fn() };
  const source = { transaction: jest.fn(async (work) => work(manager)), manager };
  const repository = new BrandRepository(
    source as never,
    new CursorPagination('test-pagination-key-at-least-32-bytes'),
    { created: jest.fn().mockResolvedValue(undefined), updated: jest.fn().mockResolvedValue(undefined) } as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    manager.findOne.mockResolvedValue({ code: 'brand', name: 'Name', description: 'Keep', version: 2, image });
    manager.save.mockImplementation(async (_type, value) => value);
  });

  it('preserves the one-to-one image when omitted and changes only requested metadata', async () => {
    const result = await repository.update('brand', 2, 'New name');
    expect(result).toMatchObject({ name: 'New name', description: 'Keep', version: 3, images: [image] });
    expect(manager.delete).not.toHaveBeenCalled();
  });

  it('removes only the owning link for an explicit empty image selection', async () => {
    await repository.update('brand', 2, undefined, undefined, []);
    expect(manager.delete.mock.calls).toEqual([[BrandImageModel, { brandCode: 'brand' }]]);
    expect(manager.insert).not.toHaveBeenCalled();
  });

  it.each([image, { ...image, source: 'external' as const, path: 'https://images.example.test/photo.jpg' }])(
    'stores a ready location without a foreign File lookup',
    async (selected) => {
      await repository.update('brand', 2, undefined, undefined, [selected]);
      expect(manager.insert).toHaveBeenCalledWith(BrandImageModel, { ...selected, brandCode: 'brand', sortOrder: 0 });
      expect(manager.findOne.mock.calls.every(([model]) => model !== BrandImageModel)).toBe(true);
    },
  );

  it.each([[image, image], [{ ...image, path: 'images/../private' }]])(
    'rejects invalid owned images before changing links: %j',
    async (...selected) => {
      const images = Array.isArray(selected[0]) ? selected[0] : selected;
      await expect(
        repository.update('brand', 2, undefined, undefined, images as (typeof image)[]),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(manager.delete).not.toHaveBeenCalled();
    },
  );

  it('retains the existing optimistic version guard', async () => {
    await expect(repository.update('brand', 1, undefined, undefined, [])).rejects.toBeInstanceOf(ConflictException);
    expect(manager.save).not.toHaveBeenCalled();
    expect(manager.delete).not.toHaveBeenCalled();
  });
});
