import { redirect } from 'next/navigation';

/** /my → redirect to /my/tickets */
export default function MyPage() {
    redirect('/my/tickets');
}
