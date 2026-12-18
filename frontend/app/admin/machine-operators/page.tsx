import { redirect } from 'next/navigation';

export default function LegacyTeamPage() {
  redirect('/admin/team-machines?tab=machines');
}
