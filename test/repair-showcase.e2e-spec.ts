import type { INestApplication } from '@nestjs/common';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import type { Server } from 'node:http';
import { Connection, Model, Types } from 'mongoose';
import sharp from 'sharp';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApplication } from '../src/bootstrap';
import { MigrationModule } from '../src/database/migrations/migration.module';
import { MigrationRunner } from '../src/database/migrations/migration-runner.service';
import { MediaAsset } from '../src/database/schemas/catalog.schema';
import { AdminUser } from '../src/database/schemas/identity.schema';
import { RepairShowcaseService } from '../src/database/schemas/repair-showcase.schema';
import { AccountStatus, AdminRole } from '../src/domain/enums';
import { PasswordService } from '../src/modules/admin-auth/password.service';
import type { RepairShowcaseView } from '../src/modules/repair-showcase/repair-showcase.service';

describe('Admin-managed repair service cards (e2e)', () => {
  let app: INestApplication;
  let server: Server;
  let connection: Connection;
  let users: Model<AdminUser>;
  let services: Model<RepairShowcaseService>;
  let media: Model<MediaAsset>;
  let adminId: Types.ObjectId;
  let mediaId: string | undefined;
  let mediaDirectory: string | undefined;
  const suffix = randomUUID().slice(0, 8);
  const slug = `test-service-${suffix}`;
  const email = `${slug}@example.test`;
  const password = `Showcase-${suffix}-password`;
  const adminPath = '/api/v1/admin/repair/showcase-services';
  const publicPath = '/api/v1/repair/showcase-services';
  const input = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
    title: 'Test display repair',
    slug,
    summary: 'Screen has lines.',
    description: 'We assess the screen before explaining repair options.',
    imageMediaId: null,
    sortOrder: 9000,
    active: true,
    ...extra,
  });

  beforeAll(async () => {
    const fixture = await Test.createTestingModule({ imports: [AppModule, MigrationModule] })
      .overrideProvider(ThrottlerStorage)
      .useValue({
        increment: () =>
          Promise.resolve({
            totalHits: 1,
            timeToExpire: 60000,
            isBlocked: false,
            timeToBlockExpire: 0,
          }),
      })
      .compile();
    const express = fixture.createNestApplication<NestExpressApplication>();
    configureApplication(express);
    await express.listen(0, '127.0.0.1');
    app = express;
    server = app.getHttpServer() as Server;
    connection = app.get(getConnectionToken());
    users = app.get(getModelToken(AdminUser.name));
    services = app.get(getModelToken(RepairShowcaseService.name));
    media = app.get(getModelToken(MediaAsset.name));
    await app.get(MigrationRunner).run();
    const user = await users.create({
      name: 'Showcase test',
      email,
      passwordHash: await app.get(PasswordService).hash(password),
      roles: [AdminRole.Owner],
      status: AccountStatus.Active,
    });
    adminId = user._id;
  }, 60000);

  afterAll(async () => {
    if (!app) return;
    await services.deleteMany({ slug });
    if (mediaId) await media.deleteOne({ _id: mediaId });
    if (mediaDirectory) await rm(mediaDirectory, { recursive: true, force: true });
    await connection.db!.collection('audit_logs').deleteMany({ actorId: adminId });
    await connection.db!.collection('admin_sessions').deleteMany({ adminUserId: adminId });
    await users.deleteOne({ _id: adminId });
    await app.close();
  });

  it('seeds six editable defaults, publishes active cards with photos and protects edits', async () => {
    const initial = await request(server).get(publicPath).expect(200);
    expect(
      (initial.body as { items: RepairShowcaseView[] }).items.map((item) => item.slug),
    ).toEqual(
      expect.arrayContaining(['screen', 'battery', 'charging', 'audio', 'camera', 'diagnosis']),
    );
    await request(server).post(adminPath).send(input()).expect(403);
    const browser = request.agent(server);
    const csrf = (
      await browser
        .get('/api/v1/admin/auth/csrf')
        .expect(200)
        .then((response) => response.body as { csrfToken: string })
    ).csrfToken;
    await browser
      .post('/api/v1/admin/auth/login')
      .set('x-csrf-token', csrf)
      .send({ email, password })
      .expect(200);
    await browser
      .post(adminPath)
      .set('x-csrf-token', csrf)
      .send(input({ imageMediaId: new Types.ObjectId().toHexString() }))
      .expect(409);

    const photo = await sharp({
      create: { width: 900, height: 600, channels: 3, background: '#0f483f' },
    })
      .png()
      .toBuffer();
    const upload = await browser
      .post('/api/v1/admin/media/images')
      .set('x-csrf-token', csrf)
      .attach('file', photo, `${slug}.png`)
      .expect(201);
    mediaId = (upload.body as { media: { id: string } }).media.id;
    const asset = await media.findById(mediaId).orFail();
    mediaDirectory = dirname(resolve('/tmp/rich-culture-test-media', asset.storageKey));

    const created = (
      await browser
        .post(adminPath)
        .set('x-csrf-token', csrf)
        .send(input({ imageMediaId: mediaId }))
        .expect(201)
    ).body as RepairShowcaseView;
    expect(created).toMatchObject({
      title: 'Test display repair',
      imageMediaId: mediaId,
      version: 0,
    });
    expect(created.imageUrl).toBe(`/api/v1/media/${mediaId}/card`);
    await browser.post(adminPath).set('x-csrf-token', csrf).send(input()).expect(409);
    const publicRow = (
      (await request(server).get(publicPath).expect(200)).body as { items: RepairShowcaseView[] }
    ).items.find((item) => item.id === created.id);
    expect(publicRow).toMatchObject({ title: created.title, imageUrl: created.imageUrl });
    expect(publicRow).not.toHaveProperty('version');
    await browser.delete(`/api/v1/admin/media/${mediaId}`).set('x-csrf-token', csrf).expect(409);
    await browser
      .patch(`${adminPath}/${created.id}`)
      .set('x-csrf-token', csrf)
      .send(input({ expectedVersion: 5 }))
      .expect(409);

    const hidden = (
      await browser
        .patch(`${adminPath}/${created.id}`)
        .set('x-csrf-token', csrf)
        .send(
          input({
            expectedVersion: 0,
            active: false,
            title: 'Updated display repair',
            imageMediaId: null,
          }),
        )
        .expect(200)
    ).body as RepairShowcaseView;
    expect(hidden).toMatchObject({ title: 'Updated display repair', active: false, version: 1 });
    expect(
      ((await request(server).get(publicPath)).body as { items: RepairShowcaseView[] }).items.some(
        (item) => item.id === created.id,
      ),
    ).toBe(false);
    expect(
      ((await browser.get(adminPath)).body as { items: RepairShowcaseView[] }).items.find(
        (item) => item.id === created.id,
      ),
    ).toMatchObject({ active: false, title: 'Updated display repair' });
    await browser.delete(`/api/v1/admin/media/${mediaId}`).set('x-csrf-token', csrf).expect(204);
    mediaId = undefined;
  }, 60000);
});
