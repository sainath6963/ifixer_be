import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongoSchema, Types } from 'mongoose';
import { rootSchemaOptions } from '../schema-options';

@Schema({ ...rootSchemaOptions, collection: 'repair_showcase_services' })
export class RepairShowcaseService {
  @Prop({ required: true, trim: true, maxlength: 120 }) title!: string;
  @Prop({ required: true, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/, maxlength: 160 })
  slug!: string;
  @Prop({ required: true, trim: true, maxlength: 240 }) summary!: string;
  @Prop({ required: true, trim: true, maxlength: 1200 }) description!: string;
  @Prop({ type: MongoSchema.Types.ObjectId, ref: 'MediaAsset' }) imageMediaId?: Types.ObjectId;
  @Prop({ required: true, default: true }) active!: boolean;
  @Prop({ required: true, default: 0, min: 0, max: 9999 }) sortOrder!: number;
}

export type RepairShowcaseServiceDocument = HydratedDocument<RepairShowcaseService>;
export const RepairShowcaseServiceSchema = SchemaFactory.createForClass(RepairShowcaseService);
RepairShowcaseServiceSchema.index({ slug: 1 }, { unique: true, name: 'uq_repair_showcase_slug' });
RepairShowcaseServiceSchema.index(
  { active: 1, sortOrder: 1, _id: 1 },
  { name: 'ix_repair_showcase_public' },
);
