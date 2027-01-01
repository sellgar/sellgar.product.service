import { Check, Column, Entity, Index, JoinColumn, OneToOne, PrimaryColumn } from 'typeorm';
import { BrandModel } from './brand.model';

@Entity('brand_image')
@Index('brand_image_owner_uq', ['brandCode'], { unique: true })
@Check('brand_image_source_ck', "source IN ('s3','external')")
@Check('brand_image_path_ck', 'length(path)>0')
@Check('brand_image_sort_order_nonnegative', 'sort_order >= 0')
export class BrandImageModel {
  @PrimaryColumn({ name: 'brand_code', type: 'varchar', length: 256 })
  brandCode: string;

  @PrimaryColumn({ name: 'image_uuid', type: 'uuid' })
  imageUuid: string;

  @Column({ type: 'text' }) source: 's3' | 'external';
  @Column({ type: 'text' }) path: string;
  @Column({ name: 'file_name', type: 'varchar', length: 256 }) fileName: string;

  @Column({ name: 'sort_order', type: 'integer', default: 0 })
  sortOrder: number;

  @OneToOne(() => BrandModel, (brand) => brand.image, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'brand_code', referencedColumnName: 'code', foreignKeyConstraintName: 'brand_image_brand_fk' })
  brand: BrandModel;
}
