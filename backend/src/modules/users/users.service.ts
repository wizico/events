import { Injectable, Inject, Logger, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import * as bcrypt from 'bcrypt';
import { CreateUserDto } from './dto/create-user.dto';

@Injectable()
export class UsersService {
    private readonly logger = new Logger(UsersService.name);

    constructor(@Inject(PrismaService) private readonly prisma: PrismaService) { }

    /**
     * Create a new user. organizerId is set from the calling user's JWT.
     */
    async create(organizerId: string, dto: CreateUserDto) {
        const passwordHash = await bcrypt.hash(dto.password, 12);

        const user = await (this.prisma as any).user.create({
            data: {
                email: dto.email.toLowerCase(),
                passwordHash,
                displayName: dto.displayName || null,
                role: dto.role || 'scanner',
                organizerId: organizerId || null,
            },
            select: {
                id: true,
                email: true,
                displayName: true,
                role: true,
                organizerId: true,
                isActive: true,
                createdAt: true,
            },
        });

        this.logger.log(`User created: ${user.email} (role: ${user.role}) by organizer ${organizerId}`);
        return user;
    }

    /**
     * List users. Admin sees all; organizer sees their org's users.
     */
    async findAll(organizerId: string, role?: string) {
        const where: any = { isActive: true };

        // Admin sees all, organizer sees only their org's users
        if (role !== 'admin' && organizerId) {
            where.organizerId = organizerId;
        }

        return (this.prisma as any).user.findMany({
            where,
            select: {
                id: true,
                email: true,
                displayName: true,
                role: true,
                organizerId: true,
                isActive: true,
                lastLoginAt: true,
                createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
        });
    }

    /**
     * Soft-deactivate a user (set isActive: false).
     */
    async deactivate(id: string, organizerId: string, role?: string) {
        const user = await (this.prisma as any).user.findUnique({ where: { id } });

        if (!user) {
            throw new NotFoundException('User not found');
        }

        // Organizer can only deactivate users in their org
        if (role !== 'admin' && user.organizerId !== organizerId) {
            throw new ForbiddenException('Cannot deactivate user from another organization');
        }

        await (this.prisma as any).user.update({
            where: { id },
            data: { isActive: false },
        });

        this.logger.log(`User deactivated: ${user.email} (id: ${id})`);

        return { success: true };
    }
}
