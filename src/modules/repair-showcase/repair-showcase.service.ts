import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { MongoServerError } from 'mongodb';
import { Connection, Model, Types } from 'mongoose';
import { MediaAsset } from '../../database/schemas/catalog.schema';
import {
  RepairShowcaseService,
  RepairShowcaseServiceDocument,
} from '../../database/schemas/repair-showcase.schema';
import { MediaStatus } from '../../domain/enums';
import { AuthAuditService } from '../admin-auth/auth-audit.service';
import type { AuthenticatedAdmin, AuthRequestContext } from '../admin-auth/auth.types';
import type { SaveRepairShowcaseDto } from './repair-showcase.dto';

export interface RepairShowcaseView {
  id: string;
  title: string;
  slug: string;
  summary: string;
  description: string;
  imageMediaId?: string;
  imageUrl?: string;
  sortOrder: number;
  active?: boolean;
  version?: number;
}

@Injectable()
export class RepairShowcaseServiceManager {
  private readonly mediaUrlPrefix: string;
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(RepairShowcaseService.name)
    private readonly services: Model<RepairShowcaseService>,
    @InjectModel(MediaAsset.name) private readonly media: Model<MediaAsset>,
    private readonly audit: AuthAuditService,
    config: ConfigService,
  ) {
    this.mediaUrlPrefix = `/${config.getOrThrow<string>('API_PREFIX').replace(/^\/+|\/+$/g, '')}/media`;
  }

  async list(admin = false): Promise<{ items: RepairShowcaseView[] }> {
    const rows = await this.services
      .find(admin ? {} : { active: true })
      .sort({ sortOrder: 1, _id: 1 });
    return { items: rows.map((row) => this.view(row, admin)) };
  }

  async save(
    input: SaveRepairShowcaseDto,
    admin: AuthenticatedAdmin,
    context: AuthRequestContext,
    id?: string,
  ): Promise<RepairShowcaseView> {
    if (id && !/^[a-f\d]{24}$/i.test(id)) throw new NotFoundException('Service not found');
    if (id && input.expectedVersion === undefined)
      throw new BadRequestException('expectedVersion is required');
    const mediaId = input.imageMediaId ? new Types.ObjectId(input.imageMediaId) : undefined;
    try {
      return await this.connection.transaction(async (session) => {
        if (mediaId) {
          const locked = await this.media.findOneAndUpdate(
            { _id: mediaId, status: MediaStatus.Ready },
            { $inc: { referenceRevision: 1 } },
            { session, returnDocument: 'after' },
          );
          if (!locked)
            throw new ConflictException('Select an image that is ready in the media library');
        }
        let row: RepairShowcaseServiceDocument;
        if (id) {
          const existing = await this.services.findById(id).session(session);
          if (!existing) throw new NotFoundException('Service not found');
          if (existing.get('version') !== input.expectedVersion)
            throw new ConflictException('Service changed. Reload it before saving.');
          row = existing;
          row.title = input.title;
          row.slug = input.slug;
          row.summary = input.summary;
          row.description = input.description;
          row.active = input.active;
          row.sortOrder = input.sortOrder;
          row.imageMediaId = mediaId;
        } else {
          row = new this.services({
            title: input.title,
            slug: input.slug,
            summary: input.summary,
            description: input.description,
            active: input.active,
            sortOrder: input.sortOrder,
            imageMediaId: mediaId,
          });
        }
        await row.save({ session });
        await this.audit.record(
          {
            action: id ? 'REPAIR_SHOWCASE_UPDATED' : 'REPAIR_SHOWCASE_CREATED',
            resourceType: 'REPAIR_SHOWCASE',
            resourceId: row.id,
            actorId: admin.id,
            context,
          },
          session,
        );
        return this.view(row, true);
      });
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000)
        throw new ConflictException('A service with this URL slug already exists');
      throw error;
    }
  }

  private view(row: RepairShowcaseServiceDocument, admin: boolean): RepairShowcaseView {
    const imageMediaId = row.imageMediaId?.toHexString();
    return {
      id: row.id,
      title: row.title,
      slug: row.slug,
      summary: row.summary,
      description: row.description,
      sortOrder: row.sortOrder,
      ...(imageMediaId
        ? { imageMediaId, imageUrl: `${this.mediaUrlPrefix}/${imageMediaId}/card` }
        : {}),
      ...(admin ? { active: row.active, version: row.get('version') as number } : {}),
    };
  }
}
