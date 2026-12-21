import { Clock, ExternalLink, TrendingUp, FileText } from 'lucide-react';
import { Divider } from '@/components/shared/Divider';
import Scroll from '@/components/Scroll';

export function NewsPage() {
    const newsArticles = [
        {
            id: 1,
            source: 'Financial Times',
            time: '15 min ago',
            title: 'Global Markets Rally as Tech Sector Surges',
            snippet: 'Major indexes saw significant gains this morning, driven by strong quarterly earnings from leading technology firms...',
            sentiment: 'bullish'
        },
        {
            id: 2,
            source: 'Bloomberg',
            time: '1 hour ago',
            title: 'Central Bank Signals Potential Rate Adjustments',
            snippet: 'In a recent press conference, officials hinted at a shift in monetary policy heading into the next fiscal quarter...',
            sentiment: 'neutral'
        },
        {
            id: 3,
            source: 'Reuters',
            time: '3 hours ago',
            title: 'Supply Chain Disruptions Impact Manufacturing',
            snippet: 'Ongoing logistical bottlenecks are causing delays in the automotive and electronics manufacturing sectors...',
            sentiment: 'bearish'
        },
    ];

    return (
        <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            {/* Header: Matches your Watchlist header */}
            <div className="animate-[transactionRowIn_420ms_cubic-bezier(0.22,1,0.36,1)_both]">
                <header className="flex h-24 w-full shrink-0 items-center justify-between px-5 sm:px-7">
                    <div className="flex min-w-0 items-center gap-4">
                        <div className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 shadow-[0_0_40px_-10px_rgba(20,184,166,0.4)]">
                            <FileText className="h-5 w-5 text-teal-400" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-xs font-medium uppercase tracking-[0.22em] text-zinc-600">Global trends</p>
                            <h1 className="truncate font-mono text-2xl font-semibold tracking-normal text-zinc-50 sm:text-3xl">News</h1>
                        </div>
                    </div>
                </header>
                <Divider />
            </div>

            {/* Content: Staggered animation applied to articles */}
            <Scroll className="min-h-0 flex-1 p-5 sm:p-7">
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                    {newsArticles.map((article, index) => (
                        <article
                            key={article.id}
                            className="flex flex-col rounded-2xl border border-zinc-800 bg-zinc-900/30 p-5 transition-all duration-200 hover:bg-zinc-900/50 animate-[transactionRowIn_420ms_cubic-bezier(0.22,1,0.36,1)_both]"
                            style={{ animationDelay: `${index * 75}ms` }}
                        >
                            {/* Card Header */}
                            <div className="mb-4 flex items-center justify-between text-xs text-zinc-500">
                                {/* The Stylized Source Tag */}
                                <span className="text-[15px] font-bold tracking-widest text-zinc-400 bg-zinc-800/50 border border-zinc-700/50 px-2 py-0.5 rounded shadow-sm">
                                    {article.source}
                                </span>

                                 {/* Time with subtle opacity */}
                                 <div className="flex items-center gap-1 opacity-70">
                                     <Clock className="h-3 w-3" />
                                     <span>{article.time}</span>
                                 </div>

                                 </div>

                            {/* Title & Snippet */}
                            <h2 className="mb-2 font-mono text-base font-semibold text-zinc-50 line-clamp-2">
                                {article.title}
                            </h2>
                            <p className="mb-6 flex-grow text-sm text-zinc-400 line-clamp-3">
                                {article.snippet}
                            </p>

                            {/* Footer */}
                            <div className="mt-auto flex items-center justify-between border-t border-zinc-800 pt-4">
                                <span className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-semibold ${
                                    article.sentiment === 'bullish' ? 'bg-emerald-500/10 text-emerald-500' :
                                        article.sentiment === 'bearish' ? 'bg-rose-500/10 text-rose-500' :
                                            'bg-zinc-800 text-zinc-400'
                                }`}>
                                    {article.sentiment === 'bullish' && <TrendingUp className="mr-1 h-3 w-3" />}
                                    {article.sentiment.charAt(0).toUpperCase() + article.sentiment.slice(1)}
                                </span>
                                <button className="flex items-center text-xs font-semibold text-zinc-300 transition-colors hover:text-white">
                                    Read Full <ExternalLink className="ml-1 h-3 w-3" />
                                </button>
                            </div>
                        </article>
                    ))}
                 </div>
             </Scroll>
         </section>
    );
}