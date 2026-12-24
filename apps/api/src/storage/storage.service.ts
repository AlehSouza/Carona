import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Injectable } from '@nestjs/common';
import { env } from '../common/config.js';
import { AppError } from '../common/errors.js';

const SIGNATURES: { mime: string; ext: string; test: (b: Buffer) => boolean }[] = [
  { mime: 'image/jpeg', ext: 'jpg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/png', ext: 'png', test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: 'image/webp', ext: 'webp', test: (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' },
  { mime: 'application/pdf', ext: 'pdf', test: (b) => b.toString('latin1', 0, 5) === '%PDF-' },
];

/** S3 (ou compatível) quando há bucket configurado; disco local no desenvolvimento. */
@Injectable()
export class StorageService {
  private readonly s3 = env.S3_BUCKET
    ? new S3Client({
        region: env.S3_REGION,
        ...(env.S3_ENDPOINT && { endpoint: env.S3_ENDPOINT, forcePathStyle: true }),
        ...(env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY && {
          credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
        }),
      })
    : null;

  /** O tipo é decidido pelo conteúdo do arquivo, nunca pelo que o cliente declarou. */
  async save(folder: string, body: Buffer, opts: { imageOnly?: boolean } = {}): Promise<{ key: string; mimeType: string }> {
    const kind = SIGNATURES.find((s) => s.test(body));
    if (!kind || (opts.imageOnly && !kind.mime.startsWith('image/'))) {
      throw new AppError('FILE_TYPE', opts.imageOnly ? 'Envie uma foto em JPG, PNG ou WebP.' : 'Envie uma foto (JPG, PNG, WebP) ou um PDF.', 415);
    }
    const key = `${folder}/${randomUUID()}.${kind.ext}`;
    if (this.s3) {
      await this.s3.send(new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: key, Body: body, ContentType: kind.mime }));
    } else {
      const file = this.localPath(key);
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, body, { mode: 0o600 });
    }
    return { key, mimeType: kind.mime };
  }

  async read(key: string): Promise<Buffer> {
    if (!this.s3) return readFile(this.localPath(key));
    const res = await this.s3.send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
    return Buffer.from(await res.Body!.transformToByteArray());
  }

  async remove(key: string) {
    if (this.s3) await this.s3.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
    else await unlink(this.localPath(key)).catch(() => undefined);
  }

  private localPath(key: string) {
    return path.resolve(env.STORAGE_DIR, key);
  }
}
