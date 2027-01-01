import { IsIn, IsString, MaxLength, MinLength, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class VariantImageCommand {
  @IsIn(['s3', 'external']) source: 's3' | 'external';
  @IsString() @MinLength(1) @MaxLength(2048) path: string;
  @IsString() @MinLength(1) @MaxLength(256) fileName: string;

  @IsUUID()
  readonly imageUuid: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2147483647)
  readonly sortOrder?: number;
}
