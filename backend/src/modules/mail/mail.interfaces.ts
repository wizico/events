// ─── Mail Payload Interfaces ──────────────────────────────────

export interface TicketEmailPayload {
  to: string;
  eventTitle: string;
  eventDate: string;
  venue: string;
  ticketType: string;
  seat?: string;
  authToken: string;
  mintAddress: string;
}

export interface VerificationEmailPayload {
  to: string;
  displayName: string;
  token: string;
}

export interface EventReminderPayload {
  to: string;
  eventTitle: string;
  eventDate: string;
  eventTime: string;
  venue: string;
  walletUrl: string;
}

export interface EventChangedPayload {
  to: string;
  eventTitle: string;
  oldDate?: string;
  newDate?: string;
  oldVenue?: string;
  newVenue?: string;
  walletUrl?: string;
}

export interface EventCancelledPayload {
  to: string;
  eventTitle: string;
  eventDate: string;
  venue: string;
}

export interface RefundProcessedPayload {
  to: string;
  eventTitle: string;
  amount: string;
  currency: string;
  orderId: string;
}

export interface OrganizerWelcomePayload {
  to: string;
  displayName: string;
}

export interface SettlementPaidPayload {
  to: string;
  eventTitle: string;
  amount: string;
  currency: string;
  txRef?: string;
}

export interface BuyerLoginPayload {
  to: string;
  loginUrl: string;
}
