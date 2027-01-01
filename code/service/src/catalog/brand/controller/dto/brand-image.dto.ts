import { Transform } from 'class-transformer';
import { IsIn, IsString, MaxLength, MinLength, IsInt, IsUUID, Max, Min, ValidateIf } from 'class-validator';

import { trimString } from '../../../../common/transformer/trim-string.transformer';

export class BrandImageDto {
  @IsIn(['s3', 'external']) source: 's3' | 'external';
  @IsString() @MinLength(1) @MaxLength(2048) path: string;
  @IsString() @MinLength(1) @MaxLength(256) fileName: string;

  @Transform(trimString)
  @IsUUID()
  imageUuid: string;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  sortOrder?: number;
}
