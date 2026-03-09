import { redirect } from 'next/navigation';

/**
 * /t/buyer/[token] — Short URL from buyer magic link email.
 * Redirects to /my/tickets?buyer_token=<token>
 * where the middleware will exchange it for a JWT session.
 */
export default async function BuyerTokenRedirectPage({
    params,
}: {
    params: Promise<{ token: string }>;
}) {
    const { token } = await params;
    redirect(`/my/tickets?buyer_token=${encodeURIComponent(token)}`);
}
