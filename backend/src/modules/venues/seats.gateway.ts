import {
    WebSocketGateway,
    WebSocketServer,
    SubscribeMessage,
    MessageBody,
    ConnectedSocket,
    WsException,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';

/** UUID v4 pattern for basic WS input validation */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface RoomPayload {
    venueId: string;
    eventId: string;
}

@WebSocketGateway({ namespace: '/seats-live' })
export class SeatsGateway {
    private readonly logger = new Logger(SeatsGateway.name);

    @WebSocketServer()
    server: Server;

    @SubscribeMessage('join_room')
    handleJoinRoom(
        @ConnectedSocket() client: Socket,
        @MessageBody() data: RoomPayload,
    ) {
        this.validateRoomPayload(data);
        const room = `venue:${data.venueId}:event:${data.eventId}`;
        client.join(room);
        this.logger.debug(`Client ${client.id} joined room ${room}`);
        client.emit('joined', { room });
    }

    @SubscribeMessage('leave_room')
    handleLeaveRoom(
        @ConnectedSocket() client: Socket,
        @MessageBody() data: RoomPayload,
    ) {
        this.validateRoomPayload(data);
        const room = `venue:${data.venueId}:event:${data.eventId}`;
        client.leave(room);
        this.logger.debug(`Client ${client.id} left room ${room}`);
    }

    /**
     * Emit an event to all clients in a venue:event room.
     */
    emitToRoom(
        venueId: string,
        eventId: string,
        event: string,
        data: unknown,
    ) {
        const room = `venue:${venueId}:event:${eventId}`;
        this.server?.to(room).emit(event, data);
    }

    /**
     * Validate incoming WS payload to prevent room injection.
     */
    private validateRoomPayload(data: RoomPayload): void {
        if (
            !data ||
            typeof data.venueId !== 'string' ||
            typeof data.eventId !== 'string' ||
            !UUID_RE.test(data.venueId) ||
            !UUID_RE.test(data.eventId)
        ) {
            throw new WsException('Invalid payload: venueId and eventId must be valid UUIDs');
        }
    }
}
