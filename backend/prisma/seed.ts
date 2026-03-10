import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import * as bcrypt from 'bcrypt';
import { randomBytes, randomUUID, createCipheriv } from 'crypto';
import nacl from 'tweetnacl';
import bs58 from 'bs58';

const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL as string,
});
const prisma = new PrismaClient({ adapter });

// Derive gate pubkey from env (must match TicketsService signing key)
function getGatePubkey(): string {
    const gateKey = process.env.GATE_AUTHORITY_PRIVATE_KEY;
    if (gateKey) {
        const kp = nacl.sign.keyPair.fromSecretKey(bs58.decode(gateKey));
        return bs58.encode(kp.publicKey);
    }
    return fakeWallet();
}

// ─── Helpers ──────────────────────────────────────────────────

/** Generate a fake Solana-like base58 address (44 chars) */
function fakeWallet(): string {
    const chars = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
    return Array.from({ length: 44 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

/** Generate a fake mint address */
function fakeMint(): string {
    return fakeWallet();
}

/** Generate a fake tx signature (88 chars base58) */
function fakeTxSig(): string {
    const chars = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
    return Array.from({ length: 88 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

/** Создать дату: offset дней от сегодня */
function daysFromNow(days: number): Date {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d;
}

function hoursFromNow(hours: number): Date {
    return new Date(Date.now() + hours * 3600_000);
}

// ─── Main ─────────────────────────────────────────────────────

async function main() {
    const isForce = process.argv.includes('--force');

    console.log('🌱 Seeding database...\n');

    // ─── Idempotency guard ───────────────────────────────────
    const existingAdmin = await prisma.user.findUnique({
        where: { email: 'admin@ticketing.local' },
    });

    if (existingAdmin && !isForce) {
        console.log('✅ Seed data already exists. Skipping.');
        console.log('   Use "pnpm seed --force" to re-seed (will delete all data first).\n');
        return;
    }

    // ─── Cleanup (FK-safe order) ─────────────────────────────
    console.log('🧹 Cleaning existing data...');
    await prisma.scanLog.deleteMany();
    await prisma.listing.deleteMany();
    await prisma.resalePolicy.deleteMany();
    await prisma.payment.deleteMany();
    await prisma.orderItem.deleteMany();
    await prisma.order.deleteMany();
    await prisma.ticket.deleteMany();
    await prisma.custodialWallet.deleteMany();
    await prisma.ticketType.deleteMany();
    await prisma.eventSeat.deleteMany();
    await prisma.event.deleteMany();
    await prisma.nonce.deleteMany();
    await prisma.buyerLoginToken.deleteMany();
    await prisma.user.deleteMany();
    await prisma.organizer.deleteMany();
    console.log('  Done.\n');

    // ─── 1. Organizers ────────────────────────────────────────
    console.log('📋 Organizers...');

    const org1 = await prisma.organizer.upsert({
        where: { walletAddress: 'Org1SeedWa11etAddr3ss000000000000000000001' },
        update: {},
        create: {
            walletAddress: 'Org1SeedWa11etAddr3ss000000000000000000001',
            displayName: 'Almaty Events Co.',
            email: 'events@almaty.kz',
        },
    });

    const org2 = await prisma.organizer.upsert({
        where: { walletAddress: 'Org2SeedWa11etAddr3ss000000000000000000002' },
        update: {},
        create: {
            walletAddress: 'Org2SeedWa11etAddr3ss000000000000000000002',
            displayName: 'Astana Concert Hall',
            email: 'concerts@astana.kz',
        },
    });

    console.log(`  ✅ ${org1.displayName} (${org1.id})`);
    console.log(`  ✅ ${org2.displayName} (${org2.id})`);

    // ─── 2. Users ─────────────────────────────────────────────
    console.log('\n👤 Users...');

    const passwords = {
        admin: await bcrypt.hash('admin123', 12),
        organizer: await bcrypt.hash('org123', 12),
        scanner: await bcrypt.hash('scan123!', 12),
    };

    const admin = await prisma.user.upsert({
        where: { email: 'admin@ticketing.local' },
        update: {},
        create: {
            email: 'admin@ticketing.local',
            passwordHash: passwords.admin,
            displayName: 'Администратор',
            role: 'admin',
            emailVerified: true,
        },
    });

    const orgUser1 = await prisma.user.upsert({
        where: { email: 'org@ticketing.local' },
        update: {},
        create: {
            email: 'org@ticketing.local',
            passwordHash: passwords.organizer,
            displayName: 'Алмас Оспанов',
            role: 'organizer',
            emailVerified: true,
            organizerId: org1.id,
        },
    });

    const orgUser2 = await prisma.user.upsert({
        where: { email: 'org2@ticketing.local' },
        update: {},
        create: {
            email: 'org2@ticketing.local',
            passwordHash: passwords.organizer,
            displayName: 'Мария Ким',
            role: 'organizer',
            emailVerified: true,
            organizerId: org2.id,
        },
    });

    const scanner1 = await prisma.user.upsert({
        where: { email: 'scanner@ticketing.local' },
        update: {},
        create: {
            email: 'scanner@ticketing.local',
            passwordHash: passwords.scanner,
            displayName: 'Охранник Серик',
            role: 'scanner',
            emailVerified: true,
            organizerId: org1.id,
        },
    });

    const scanner2 = await prisma.user.upsert({
        where: { email: 'scanner2@ticketing.local' },
        update: {},
        create: {
            email: 'scanner2@ticketing.local',
            passwordHash: passwords.scanner,
            displayName: 'Охранник Данияр',
            role: 'scanner',
            emailVerified: true,
            organizerId: org1.id,
        },
    });

    console.log(`  ✅ admin: ${admin.email}`);
    console.log(`  ✅ organizer: ${orgUser1.email} → ${org1.displayName}`);
    console.log(`  ✅ organizer: ${orgUser2.email} → ${org2.displayName}`);
    console.log(`  ✅ scanner: ${scanner1.email} → ${org1.displayName}`);
    console.log(`  ✅ scanner: ${scanner2.email} → ${org1.displayName}`);

    // ─── 3. Events ────────────────────────────────────────────
    console.log('\n🎪 Events...');

    // Event 1: активный, через 7 дней
    const event1 = await prisma.event.create({
        data: {
            title: 'Almaty Tech Conference 2026',
            slug: 'almaty-tech-conference-2026-a1b2c3',
            description: 'Крупнейшая конференция по технологиям в Центральной Азии. Спикеры, воркшопы, нетворкинг.',
            venue: 'Дворец Республики, Алматы',
            category: 'conference',
            city: 'Алматы',
            address: 'пр. Достык, 56, Алматы',
            startAt: daysFromNow(7),
            endAt: daysFromNow(7),
            organizerId: org1.id,
            gatePubkey: getGatePubkey(),
            status: 'active',
            isFeatured: true,
            offlinePolicy: 'pessimistic',
            imageUrl: 'https://picsum.photos/seed/event1/800/400',
        },
    });

    // Event 2: активный, через 14 дней
    const event2 = await prisma.event.create({
        data: {
            title: 'Nauryz Open Air Festival',
            slug: 'nauryz-open-air-festival-d4e5f6',
            description: 'Музыкальный фестиваль под открытым небом с живой музыкой, фуд-кортами и развлечениями.',
            venue: 'Парк Первого Президента, Алматы',
            category: 'concert',
            city: 'Алматы',
            address: 'ул. Навои, 14, Алматы',
            startAt: daysFromNow(14),
            endAt: daysFromNow(15),
            organizerId: org1.id,
            gatePubkey: getGatePubkey(),
            status: 'active',
            isFeatured: true,
            offlinePolicy: 'optimistic',
            imageUrl: 'https://picsum.photos/seed/event2/800/400',
        },
    });

    // Event 3: черновик
    const event3 = await prisma.event.create({
        data: {
            title: 'Astana Jazz Weekend',
            slug: 'astana-jazz-weekend-g7h8i9',
            description: 'Два дня лучшего джаза на берегу Ишима.',
            venue: 'Jazz Club Astana',
            category: 'concert',
            city: 'Астана',
            address: 'ул. Кунаева, 12, Астана',
            startAt: daysFromNow(30),
            endAt: daysFromNow(31),
            organizerId: org2.id,
            status: 'draft',
            imageUrl: 'https://picsum.photos/seed/event3/800/400',
        },
    });

    // Event 4: завершённый (прошлый)
    const event4 = await prisma.event.create({
        data: {
            title: 'Blockchain Meetup Almaty #12',
            slug: 'blockchain-meetup-almaty-12-j0k1l2',
            description: 'Ежемесячный митап сообщества блокчейн-разработчиков.',
            venue: 'Tech Garden, Алматы',
            category: 'meetup',
            city: 'Алматы',
            address: 'ул. Манаса, 34А, Алматы',
            startAt: daysFromNow(-10),
            endAt: daysFromNow(-10),
            organizerId: org1.id,
            gatePubkey: getGatePubkey(),
            status: 'completed',
            imageUrl: 'https://picsum.photos/seed/event4/800/400',
        },
    });

    // Event 5: активный спортивный, через 21 день
    const event5 = await prisma.event.create({
        data: {
            title: 'FC Kairat vs Tobol — Суперкубок',
            slug: 'fc-kairat-vs-tobol-superkubok-m3n4o5',
            description: 'Главный футбольный матч сезона. Атмосфера, болельщики, голы.',
            venue: 'Центральный стадион, Алматы',
            category: 'sport',
            city: 'Алматы',
            address: 'ул. Сатпаева, 29/3, Алматы',
            startAt: daysFromNow(21),
            endAt: daysFromNow(21),
            organizerId: org1.id,
            gatePubkey: getGatePubkey(),
            status: 'active',
            isFeatured: false,
            imageUrl: 'https://picsum.photos/seed/event5/800/400',
        },
    });

    console.log(`  ✅ ${event1.title} [${event1.status}]`);
    console.log(`  ✅ ${event2.title} [${event2.status}]`);
    console.log(`  ✅ ${event3.title} [${event3.status}]`);
    console.log(`  ✅ ${event4.title} [${event4.status}]`);
    console.log(`  ✅ ${event5.title} [${event5.status}]`);

    // ─── 4. Ticket Types ──────────────────────────────────────
    console.log('\n🎟️  Ticket Types...');

    const ttVip = await prisma.ticketType.create({
        data: {
            eventId: event1.id,
            name: 'VIP',
            description: 'VIP-место с доступом к лаунж-зоне, обед и приоритетная рассадка',
            priceSol: 1.5,
            priceFiat: 50000,
            currency: 'KZT',
            maxSupply: 50,
            mintedCount: 12,
            maxEntries: 1,
            transferable: true,
        },
    });

    const ttStandard = await prisma.ticketType.create({
        data: {
            eventId: event1.id,
            name: 'Standard',
            description: 'Стандартный входной билет на все секции конференции',
            priceSol: 0.5,
            priceFiat: 15000,
            currency: 'KZT',
            maxSupply: 500,
            mintedCount: 187,
            maxEntries: 1,
            transferable: false,
        },
    });

    const ttFestival1day = await prisma.ticketType.create({
        data: {
            eventId: event2.id,
            name: '1 Day Pass',
            description: 'Однодневный пропуск на фестиваль',
            priceFiat: 8000,
            currency: 'KZT',
            maxSupply: 2000,
            mintedCount: 543,
            maxEntries: 1,
        },
    });

    const ttFestival2day = await prisma.ticketType.create({
        data: {
            eventId: event2.id,
            name: '2 Day Pass',
            description: 'Двухдневный пропуск с re-entry',
            priceFiat: 12000,
            currency: 'KZT',
            maxSupply: 1000,
            mintedCount: 210,
            maxEntries: 4,
            transferable: true,
        },
    });

    const ttMeetup = await prisma.ticketType.create({
        data: {
            eventId: event4.id,
            name: 'Free Entry',
            description: 'Бесплатный вход на митап',
            priceFiat: 0,
            currency: 'KZT',
            maxSupply: 100,
            mintedCount: 67,
            maxEntries: 1,
        },
    });

    console.log(`  ✅ ${ttVip.name} (${event1.title}) — ${ttVip.mintedCount}/${ttVip.maxSupply}`);
    console.log(`  ✅ ${ttStandard.name} (${event1.title}) — ${ttStandard.mintedCount}/${ttStandard.maxSupply}`);
    console.log(`  ✅ ${ttFestival1day.name} (${event2.title}) — ${ttFestival1day.mintedCount}/${ttFestival1day.maxSupply}`);
    console.log(`  ✅ ${ttFestival2day.name} (${event2.title}) — ${ttFestival2day.mintedCount}/${ttFestival2day.maxSupply}`);
    console.log(`  ✅ ${ttMeetup.name} (${event4.title}) — ${ttMeetup.mintedCount}/${ttMeetup.maxSupply}`);

    // ─── 5. Tickets ───────────────────────────────────────────
    console.log('\n🎫 Tickets...');

    const buyerWallets = Array.from({ length: 6 }, () => fakeWallet());

    // VIP tickets (3 шт)
    const tickets = [];
    for (let i = 0; i < 3; i++) {
        const t = await prisma.ticket.create({
            data: {
                eventId: event1.id,
                typeId: ttVip.id,
                mintAddress: fakeMint(),
                ownerWallet: buyerWallets[i],
                txSignature: fakeTxSig(),
                status: 'active',
                entryCount: 0,
            },
        });
        tickets.push(t);
    }

    // Standard tickets (4 шт, один использован)
    for (let i = 0; i < 4; i++) {
        const isUsed = i === 0;
        const t = await prisma.ticket.create({
            data: {
                eventId: event1.id,
                typeId: ttStandard.id,
                mintAddress: fakeMint(),
                ownerWallet: buyerWallets[i % buyerWallets.length],
                txSignature: fakeTxSig(),
                status: isUsed ? 'used' : 'active',
                usedAt: isUsed ? daysFromNow(-1) : null,
                entryCount: isUsed ? 1 : 0,
            },
        });
        tickets.push(t);
    }

    // Festival tickets (3 шт)
    for (let i = 0; i < 3; i++) {
        const t = await prisma.ticket.create({
            data: {
                eventId: event2.id,
                typeId: ttFestival1day.id,
                mintAddress: fakeMint(),
                ownerWallet: buyerWallets[i + 3],
                txSignature: fakeTxSig(),
                status: 'active',
            },
        });
        tickets.push(t);
    }

    // Meetup tickets (2 шт — completed event, used)
    for (let i = 0; i < 2; i++) {
        const t = await prisma.ticket.create({
            data: {
                eventId: event4.id,
                typeId: ttMeetup.id,
                mintAddress: fakeMint(),
                ownerWallet: buyerWallets[i],
                status: 'used',
                usedAt: daysFromNow(-10),
                entryCount: 1,
            },
        });
        tickets.push(t);
    }

    // Один отменённый билет
    const revokedTicket = await prisma.ticket.create({
        data: {
            eventId: event1.id,
            typeId: ttStandard.id,
            mintAddress: fakeMint(),
            ownerWallet: buyerWallets[5],
            txSignature: fakeTxSig(),
            status: 'revoked',
        },
    });
    tickets.push(revokedTicket);

    console.log(`  ✅ Created ${tickets.length} tickets (active, used, revoked)`);

    // ─── 6. Custodial Wallets ─────────────────────────────────
    console.log('\n🔐 Custodial Wallets...');

    const key = randomBytes(32);
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update('fake-private-key'), cipher.final()]);
    const authTag = cipher.getAuthTag();

    const cw1 = await prisma.custodialWallet.create({
        data: {
            buyerEmail: 'buyer1@gmail.com',
            walletAddress: fakeWallet(),
            encryptedKey: encrypted,
            iv: iv,
            authTag: authTag,
            authToken: randomBytes(64).toString('hex'),
            contactType: 'email',
        },
    });

    // Second custodial wallet
    const cipher2 = createCipheriv('aes-256-gcm', key, randomBytes(12));
    const encrypted2 = Buffer.concat([cipher2.update('fake-private-key-2'), cipher2.final()]);
    const authTag2 = cipher2.getAuthTag();

    const cw2 = await prisma.custodialWallet.create({
        data: {
            buyerEmail: 'buyer2@gmail.com',
            walletAddress: fakeWallet(),
            encryptedKey: encrypted2,
            iv: randomBytes(12),
            authTag: authTag2,
            authToken: randomBytes(64).toString('hex'),
            contactType: 'email',
        },
    });

    console.log(`  ✅ ${cw1.buyerEmail} → wallet ${cw1.walletAddress.slice(0, 12)}...`);
    console.log(`  ✅ ${cw2.buyerEmail} → wallet ${cw2.walletAddress.slice(0, 12)}...`);

    // ─── 7. Orders ────────────────────────────────────────────
    console.log('\n🧾 Orders...');

    // Completed fiat order
    const order1 = await prisma.order.create({
        data: {
            eventId: event1.id,
            ticketTypeId: ttVip.id,
            buyerEmail: 'vip.buyer@gmail.com',
            quantity: 1,
            seat: 'A-12',
            priceFiat: 50000,
            currency: 'KZT',
            paymentMethod: 'card',
            paymentStatus: 'paid',
            paidAt: daysFromNow(-5),
            mintStatus: 'minted',
            ticketId: tickets[0].id,
            status: 'completed',
        },
    });

    // Completed SOL order
    const order2 = await prisma.order.create({
        data: {
            eventId: event1.id,
            ticketTypeId: ttVip.id,
            buyerWallet: buyerWallets[1],
            buyerEmail: 'crypto.fan@proton.me',
            quantity: 1,
            priceSol: 1.5,
            priceFiat: 50000,
            currency: 'KZT',
            paymentMethod: 'sol',
            paymentStatus: 'paid',
            paidAt: daysFromNow(-4),
            mintStatus: 'minted',
            ticketId: tickets[1].id,
            status: 'completed',
        },
    });

    // Pending order (ожидает оплату)
    const order3 = await prisma.order.create({
        data: {
            eventId: event2.id,
            ticketTypeId: ttFestival1day.id,
            buyerEmail: 'pending.buyer@mail.ru',
            buyerPhone: '+77051112233',
            quantity: 2,
            priceFiat: 16000,
            currency: 'KZT',
            paymentMethod: 'card',
            paymentStatus: 'pending',
            mintStatus: 'pending',
            status: 'pending',
            expiresAt: hoursFromNow(2),
        },
    });

    // Expired order
    const order4 = await prisma.order.create({
        data: {
            eventId: event1.id,
            ticketTypeId: ttStandard.id,
            buyerEmail: 'expired.buyer@yahoo.com',
            quantity: 1,
            priceFiat: 15000,
            currency: 'KZT',
            paymentMethod: 'card',
            paymentStatus: 'pending',
            mintStatus: 'pending',
            status: 'expired',
            expiresAt: daysFromNow(-2),
        },
    });

    // Refunded order
    const order5 = await prisma.order.create({
        data: {
            eventId: event1.id,
            ticketTypeId: ttStandard.id,
            buyerEmail: 'refund@gmail.com',
            quantity: 1,
            priceFiat: 15000,
            currency: 'KZT',
            paymentMethod: 'card',
            paymentStatus: 'refunded',
            paidAt: daysFromNow(-7),
            mintStatus: 'pending',
            status: 'refunded',
        },
    });

    console.log(`  ✅ Order ${order1.id.slice(0, 8)}... [completed, card, VIP]`);
    console.log(`  ✅ Order ${order2.id.slice(0, 8)}... [completed, SOL, VIP]`);
    console.log(`  ✅ Order ${order3.id.slice(0, 8)}... [pending, card]`);
    console.log(`  ✅ Order ${order4.id.slice(0, 8)}... [expired]`);
    console.log(`  ✅ Order ${order5.id.slice(0, 8)}... [refunded]`);

    // ─── 8. Payments ──────────────────────────────────────────
    console.log('\n💳 Payments...');

    const pay1 = await prisma.payment.create({
        data: {
            orderId: order1.id,
            method: 'card',
            externalId: 'pay_kzt_' + randomBytes(8).toString('hex'),
            amount: 50000,
            currency: 'KZT',
            status: 'completed',
            rawResponse: { provider: 'kaspi', status: 'success', ref: 'KAS-123456' },
        },
    });

    const pay2 = await prisma.payment.create({
        data: {
            orderId: order2.id,
            method: 'sol',
            txSignature: fakeTxSig(),
            amountSol: 1.5,
            fromWallet: buyerWallets[1],
            toWallet: org1.walletAddress,
            status: 'completed',
        },
    });

    const pay3 = await prisma.payment.create({
        data: {
            orderId: order5.id,
            method: 'card',
            externalId: 'pay_refund_' + randomBytes(8).toString('hex'),
            amount: 15000,
            currency: 'KZT',
            status: 'refunded',
            rawResponse: { provider: 'kaspi', status: 'refunded', reason: 'customer_request' },
        },
    });

    console.log(`  ✅ Payment ${pay1.id.slice(0, 8)}... [card, completed, 50,000 KZT]`);
    console.log(`  ✅ Payment ${pay2.id.slice(0, 8)}... [SOL, completed, 1.5 SOL]`);
    console.log(`  ✅ Payment ${pay3.id.slice(0, 8)}... [card, refunded, 15,000 KZT]`);

    // ─── 9. Scan Logs ─────────────────────────────────────────
    console.log('\n📊 Scan Logs...');

    // Успешное сканирование
    await prisma.scanLog.create({
        data: {
            ticketId: tickets[6].id, // used meetup ticket
            eventId: event4.id,
            gateId: 'gate-main',
            scannerWallet: null,
            result: 'valid',
            reason: 'Ticket verified successfully',
            isOffline: false,
            scannedAt: daysFromNow(-10),
        },
    });

    // Повторное сканирование — отказ
    await prisma.scanLog.create({
        data: {
            ticketId: tickets[6].id,
            eventId: event4.id,
            gateId: 'gate-main',
            result: 'invalid',
            reason: 'Ticket already used',
            isOffline: false,
            scannedAt: daysFromNow(-10),
        },
    });

    // Оффлайн сканирование
    await prisma.scanLog.create({
        data: {
            ticketId: tickets[7].id,
            eventId: event4.id,
            gateId: 'gate-vip',
            result: 'valid',
            reason: 'Offline verification — optimistic',
            isOffline: true,
            scannedAt: daysFromNow(-10),
        },
    });

    // Невалидная подпись
    await prisma.scanLog.create({
        data: {
            ticketId: null,
            eventId: event4.id,
            gateId: 'gate-main',
            result: 'invalid',
            reason: 'Invalid QR signature',
            payloadRaw: { encoded: 'corrupted-qr-data' },
            ipAddress: '192.168.1.42',
            isOffline: false,
            scannedAt: daysFromNow(-10),
        },
    });

    // Сканирование revoked билета
    await prisma.scanLog.create({
        data: {
            ticketId: revokedTicket.id,
            eventId: event1.id,
            gateId: 'gate-main',
            result: 'invalid',
            reason: 'Ticket revoked',
            isOffline: false,
        },
    });

    console.log(`  ✅ Created 5 scan logs (valid, invalid, offline, bad signature, revoked)`);

    // ─── 10. Resale Policies ──────────────────────────────────
    console.log('\n🏷️  Resale Policies...');

    const rp1 = await prisma.resalePolicy.create({
        data: {
            eventId: event1.id,
            resaleEnabled: true,
            royaltyPercent: 10.0,
            maxPriceMul: 2.0,
            minPriceMul: 0.5,
            platformFeePct: 2.5,
        },
    });

    const rp2 = await prisma.resalePolicy.create({
        data: {
            eventId: event2.id,
            resaleEnabled: false, // перепродажа запрещена
            royaltyPercent: 0,
            maxPriceMul: 1.0,
            minPriceMul: 1.0,
            platformFeePct: 0,
        },
    });

    console.log(`  ✅ ${event1.title}: resale ON (royalty 10%, max 2x)`);
    console.log(`  ✅ ${event2.title}: resale OFF`);

    // ─── 11. Listings (secondary market) ──────────────────────
    console.log('\n🛒 Listings...');

    // Активный листинг VIP билета
    const listing1 = await prisma.listing.create({
        data: {
            ticketId: tickets[2].id, // VIP ticket
            sellerWallet: buyerWallets[2],
            priceSol: 2.0,
            priceFiat: 70000,
            currency: 'KZT',
            status: 'active',
            expiresAt: daysFromNow(5),
        },
    });

    // Проданный листинг
    const listing2 = await prisma.listing.create({
        data: {
            ticketId: tickets[0].id,
            sellerWallet: buyerWallets[0],
            priceFiat: 55000,
            currency: 'KZT',
            status: 'sold',
            buyerWallet: fakeWallet(),
            buyerEmail: 'secondary.buyer@gmail.com',
            soldAt: daysFromNow(-3),
        },
    });

    console.log(`  ✅ Listing ${listing1.id.slice(0, 8)}... [active, VIP, 70,000 KZT]`);
    console.log(`  ✅ Listing ${listing2.id.slice(0, 8)}... [sold, 55,000 KZT]`);

    // ─── Summary ──────────────────────────────────────────────
    console.log('\n' + '═'.repeat(50));
    console.log('🌱 Seed complete!\n');
    console.log('  Credentials:');
    console.log('  ┌──────────────────────────────┬───────────┬──────────┐');
    console.log('  │ Email                        │ Password  │ Role     │');
    console.log('  ├──────────────────────────────┼───────────┼──────────┤');
    console.log('  │ admin@ticketing.local         │ admin123  │ admin    │');
    console.log('  │ org@ticketing.local            │ org123    │ organizer│');
    console.log('  │ org2@ticketing.local           │ org123    │ organizer│');
    console.log('  │ scanner@ticketing.local        │ scan123!  │ scanner  │');
    console.log('  │ scanner2@ticketing.local       │ scan123!  │ scanner  │');
    console.log('  └──────────────────────────────┴───────────┴──────────┘');
}

main()
    .catch((e) => {
        console.error('❌ Seed failed:', e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
