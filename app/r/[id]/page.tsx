import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { score } from '../../../lib/analyze.ts';
import { getReport } from '../../../lib/store.ts';
import { ReportView } from './report-view.tsx';

const load = cache(async (id: string) => (/^[\w-]{12}$/.test(id) ? getReport(id) : null));

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const report = await load((await params).id);
  if (!report) return { title: 'Report not found', robots: { index: false } };
  const { mentioned, counted } = score(report.answers);
  return {
    title: `${report.brand}: named in ${mentioned} of ${counted} AI answers`,
    description: `How often ChatGPT, Claude and Perplexity recommend ${report.brand}, and who they pick instead.`,
    robots: { index: false },
  };
}

export default async function ReportPage({ params }: Props) {
  const report = await load((await params).id);
  if (!report) notFound();
  return <ReportView report={report} />;
}
