import { MigrationInterface, QueryRunner } from 'typeorm';
import { stageFileLocations } from './support/file-locations';

export class OwnedImageLocations1798766401000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await stageFileLocations(runner);
    const [multiple] = await runner.query(
      'SELECT count(*)::int AS n FROM (SELECT brand_code FROM brand_image GROUP BY brand_code HAVING count(*)>1) x',
    );
    if (multiple.n)
      throw new Error('Brand image migration requires at most one image per brand; existing rows were not changed');
    for (const table of ['brand_image', 'variant_image']) {
      await runner.query(
        `ALTER TABLE ${table} ADD COLUMN source text, ADD COLUMN path text, ADD COLUMN file_name varchar(256)`,
      );
      await runner.query(
        `UPDATE ${table} link SET source='s3',path=f.path,file_name=i.file_name FROM legacy_file_location f,image i WHERE f.uuid=link.image_uuid AND i.uuid=link.image_uuid`,
      );
      const [missing] = await runner.query(`SELECT count(*)::int AS n FROM ${table} WHERE path IS NULL`);
      if (missing.n) throw new Error('File location manifest does not cover referenced catalog images');
      await runner.query(`ALTER TABLE ${table} ALTER COLUMN source SET NOT NULL, ALTER COLUMN path SET NOT NULL, ALTER COLUMN file_name SET NOT NULL,
        ADD CONSTRAINT ${table}_source_ck CHECK(source IN ('s3','external')), ADD CONSTRAINT ${table}_path_ck CHECK(length(path)>0), DROP CONSTRAINT ${table}_image_fk`);
    }
    await runner.query('CREATE UNIQUE INDEX brand_image_owner_uq ON brand_image(brand_code)');
    await runner.query('ALTER TABLE property_option_extra ADD COLUMN image_source text, ADD COLUMN image_path text');
    await runner.query(
      `UPDATE property_option_extra extra SET image_source='s3',image_path=f.path FROM legacy_file_location f WHERE extra.image_uuid=f.uuid`,
    );
    const [missing] = await runner.query(
      "SELECT count(*)::int AS n FROM property_option_extra WHERE type='IMAGE' AND image_path IS NULL",
    );
    if (missing.n) throw new Error('File location manifest does not cover property option images');
    await runner.query(`ALTER TABLE property_option_extra DROP CONSTRAINT property_option_extra_value_shape, DROP CONSTRAINT property_option_extra_image_fk, DROP COLUMN image_uuid,
      ADD CONSTRAINT property_option_extra_image_source_ck CHECK(image_source IS NULL OR image_source IN ('s3','external')),
      ADD CONSTRAINT property_option_extra_value_shape CHECK(
        (type='TEXT' AND value_text IS NOT NULL AND text_display IS NOT NULL AND value_color IS NULL AND image_path IS NULL AND image_source IS NULL)
        OR (type='COLOR' AND value_text IS NULL AND text_display IS NULL AND value_color IS NOT NULL AND image_path IS NULL AND image_source IS NULL)
        OR (type='IMAGE' AND value_text IS NULL AND text_display IS NULL AND value_color IS NULL AND image_path IS NOT NULL AND length(image_path)>0 AND image_source IS NOT NULL))`);
    await runner.query('DROP TABLE image');
    const [other] = await runner.query("SELECT count(*)::int AS n FROM inbox_event WHERE producer <> 'file_srv'");
    if (other.n) throw new Error('Product inbox has non-file events; refusing to discard unrelated integration data');
    await runner.query('DROP TABLE inbox_event');
  }
  async down(): Promise<void> {
    throw new Error('Restore the pre-migration backup to recover retired File projections');
  }
}
