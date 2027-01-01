import { IsIn, IsString, MaxLength, MinLength, IsInt, IsUUID, Max, Min, ValidateIf } from 'class-validator';

export class VariantImageDto {
  @IsIn(['s3', 'external']) source: 's3' | 'external';
  @IsString() @MinLength(1) @MaxLength(2048) path: string;
  @IsString() @MinLength(1) @MaxLength(256) fileName: string;

  @IsUUID()
  imageUuid: string;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  sortOrder?: number;
}
