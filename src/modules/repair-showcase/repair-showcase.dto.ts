import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsMongoId,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class SaveRepairShowcaseDto {
  @Transform(trim) @IsString() @MinLength(1) @MaxLength(120) title!: string;
  @IsString() @MaxLength(160) @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) slug!: string;
  @Transform(trim) @IsString() @MinLength(1) @MaxLength(240) summary!: string;
  @Transform(trim) @IsString() @MinLength(1) @MaxLength(1200) description!: string;
  @ValidateIf((_object, value: unknown) => value !== null && value !== undefined)
  @IsMongoId()
  imageMediaId?: string | null;
  @IsBoolean() active!: boolean;
  @IsInt() @Min(0) @Max(9999) sortOrder!: number;
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsInt()
  @Min(0)
  expectedVersion?: number;
}
