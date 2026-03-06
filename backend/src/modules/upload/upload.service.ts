import {
    Injectable,
    Inject,
    Logger,
    BadRequestException,
    OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
    S3Client,
    PutObjectCommand,
    HeadBucketCommand,
    CreateBucketCommand,
} from '@aws-sdk/client-s3';
import sharp from 'sharp';
import { randomUUID } from 'crypto';

export interface UploadResult {
    url: string;
    thumbnailUrl: string;
    ogImageUrl: string;
}

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

interface ImageVariant {
    suffix: string;
    width: number;
    height: number;
}

const VARIANTS: ImageVariant[] = [
    { suffix: 'card', width: 400, height: 300 },
    { suffix: 'thumb', width: 100, height: 100 },
    { suffix: 'og', width: 1200, height: 630 },
];

@Injectable()
export class UploadService implements OnModuleInit {
    private readonly logger = new Logger(UploadService.name);
    private readonly s3: S3Client;
    private readonly bucket: string;
    private readonly publicUrl: string;

    constructor(@Inject(ConfigService) private readonly config: ConfigService) {
        this.bucket = this.config.get<string>('S3_BUCKET', 'ticketing-uploads');
        this.publicUrl = this.config.get<string>(
            'S3_PUBLIC_URL',
            'http://localhost:9002/ticketing-uploads',
        );

        this.s3 = new S3Client({
            endpoint: this.config.get<string>('S3_ENDPOINT', 'http://localhost:9002'),
            region: this.config.get<string>('S3_REGION', 'us-east-1'),
            credentials: {
                accessKeyId: this.config.get<string>('S3_ACCESS_KEY', 'minioadmin'),
                secretAccessKey: this.config.get<string>('S3_SECRET_KEY', 'minioadmin'),
            },
            forcePathStyle: true, // Required for MinIO
        });
    }

    async onModuleInit() {
        let needsPolicy = false;
        try {
            await this.s3.send(new HeadBucketCommand({ Bucket: this.bucket }));
            this.logger.log(`S3 bucket "${this.bucket}" exists`);
        } catch {
            this.logger.warn(`S3 bucket "${this.bucket}" not found, creating...`);
            try {
                await this.s3.send(new CreateBucketCommand({ Bucket: this.bucket }));
                this.logger.log(`S3 bucket "${this.bucket}" created`);
                needsPolicy = true;
            } catch (createErr) {
                this.logger.error(`Failed to create S3 bucket: ${createErr}`);
            }
        }

        // Always ensure public-read policy (MinIO ignores per-object ACL by default)
        try {
            const { PutBucketPolicyCommand } = await import('@aws-sdk/client-s3');
            const policy = JSON.stringify({
                Version: '2012-10-17',
                Statement: [{
                    Sid: 'PublicRead',
                    Effect: 'Allow',
                    Principal: '*',
                    Action: ['s3:GetObject'],
                    Resource: [`arn:aws:s3:::${this.bucket}/*`],
                }],
            });
            await this.s3.send(new PutBucketPolicyCommand({
                Bucket: this.bucket,
                Policy: policy,
            }));
            this.logger.log(`Public-read policy ensured on "${this.bucket}"`);
        } catch (policyErr) {
            this.logger.error(`Failed to set bucket policy: ${policyErr}`);
        }
    }

    /**
     * Upload an image file with automatic resize and webp conversion.
     * Generates 3 variants: card (400x300), thumbnail (100x100), og:image (1200x630).
     *
     * @param file - Multer file object
     * @param prefix - S3 key prefix (e.g. "events")
     * @returns UploadResult with URLs for all 3 variants
     */
    async uploadImage(
        file: Express.Multer.File,
        prefix = 'events',
    ): Promise<UploadResult> {
        // ── Validate ──────────────────────────────────────────
        if (!file) {
            throw new BadRequestException('No file provided');
        }

        if (file.size > MAX_FILE_SIZE) {
            throw new BadRequestException(
                `File too large. Max size: ${MAX_FILE_SIZE / 1024 / 1024}MB`,
            );
        }

        if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
            throw new BadRequestException(
                `Invalid file type "${file.mimetype}". Allowed: ${ALLOWED_MIME_TYPES.join(', ')}`,
            );
        }

        // ── Process & Upload ──────────────────────────────────
        const id = randomUUID();
        const results: Record<string, string> = {};

        for (const variant of VARIANTS) {
            const buffer = await sharp(file.buffer)
                .resize(variant.width, variant.height, {
                    fit: 'cover',
                    position: 'center',
                })
                .webp({ quality: 80 })
                .toBuffer();

            const key = `${prefix}/${id}-${variant.suffix}.webp`;

            await this.s3.send(
                new PutObjectCommand({
                    Bucket: this.bucket,
                    Key: key,
                    Body: buffer,
                    ContentType: 'image/webp',
                    ACL: 'public-read',
                }),
            );

            results[variant.suffix] = `${this.publicUrl}/${key}`;
        }

        this.logger.log(`Image uploaded: ${prefix}/${id} (3 variants)`);

        return {
            url: results['card'],
            thumbnailUrl: results['thumb'],
            ogImageUrl: results['og'],
        };
    }
}
