import { redirect } from 'next/navigation';

/**
 * /t/[token] — Short URL from email links.
 * Backend MailService generates links as: /t/<authToken>
 * This route redirects to /my/tickets?token=<authToken>
 * where the middleware will exchange it for a JWT session.
 */
export default async function TokenRedirectPage({
    params,
}: {
    params: Promise<{ token: string }>;
}) {
    const { token } = await params;
    redirect(`/my/tickets?token=${encodeURIComponent(token)}`);
}
